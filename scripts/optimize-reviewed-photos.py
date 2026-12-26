"""Build the independently sourced local reviewed-photo variants (Pillow/WebP).
Usage: python scripts/optimize-reviewed-photos.py SOURCE_DIR OUTPUT_DIR

Source filenames are intentionally explicit; italy-new/spain-new select the
reviewed scenic replacements, never their retired alternative. Outputs never
upscale, keep the full frame, apply EXIF orientation, and normalize any embedded
color profile to sRGB. No network calls, metadata/GPS, crop, or image synthesis.
The license and creator remain in the site's accompanying attribution record.
"""
import argparse
import hashlib
import html
import io
import json
import math
import re
from pathlib import Path

from PIL import Image, ImageChops, ImageCms, ImageOps, ImageStat

NAMES = (
    "france", "vietnam", "japan", "paristx", "parison", "usa", "canada",
    "germany", "uk", "australia", "italy", "spain",
)
WIDTHS = (160, 480, 960, 1200)
SOURCES = (
    "wikimedia-metadata.json", "wikimedia-countries.json",
    "wikimedia-countries-additional.json", "wikimedia-countries-refined.json",
)


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def clean_artist(value):
    return html.unescape(re.sub(r"<[^>]*>", "", value)).strip()


def source_records(source_dir):
    records = {}
    for filename in SOURCES:
        for record in json.loads((source_dir / filename).read_text(encoding="utf-8-sig")):
            license_url = record.get("licenseUrl") or {
                "Public domain": "https://creativecommons.org/publicdomain/mark/1.0/",
                "CC0": "https://creativecommons.org/publicdomain/zero/1.0/",
            }.get(record["license"])
            if not license_url:
                raise ValueError(f"Missing license URL for {record['id']}")
            records[record["id"]] = {
                "title": record["title"],
                "artist": clean_artist(record["artist"]),
                "source": record["link"],
                "license": record["license"],
                "licenseUrl": license_url.replace("http://creativecommons.org/", "https://creativecommons.org/"),
            }
    return records


def srgb(source):
    with Image.open(source) as opened:
        rgb = ImageOps.exif_transpose(opened).convert("RGB")
        profile = opened.info.get("icc_profile")
    if profile:
        rgb = ImageCms.profileToProfile(
            rgb, ImageCms.ImageCmsProfile(io.BytesIO(profile)),
            ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")),
            outputMode="RGB",
        )
    return rgb


def psnr(reference, decoded):
    stat = ImageStat.Stat(ImageChops.difference(reference, decoded))
    mse = sum(value * value for value in stat.rms) / 3
    return round(10 * math.log10((255 * 255) / mse), 2) if mse else None


def encode_variants(name, source, output_dir, widths=WIDTHS):
    image = srgb(source)
    width, height = image.size
    variants = []
    # Limit the portrait source to its native width rather than stretching.
    for target in sorted(set(min(width, value) for value in widths)):
        target_height = round(height * target / width)
        reference = image.resize((target, target_height), Image.Resampling.LANCZOS)
        output = output_dir / f"{name}-{target}.webp"
        quality = 85 if target <= 160 else 80 if target <= 960 else 82
        while True:
            reference.save(output, "WEBP", quality=quality, method=6)
            with Image.open(output) as decoded:
                decoded.load()
                assert decoded.format == "WEBP" and decoded.size == reference.size
                assert not decoded.info.get("exif"), "metadata must not escape"
                metric = psnr(reference, decoded.convert("RGB"))
            if target > 160 or metric is None or metric >= 30 or quality >= 95:
                break
            quality += 5
        variants.append({
            "file": output.name,
            "width": target,
            "height": target_height,
            "bytes": output.stat().st_size,
            "quality": quality,
            "psnrDb": metric,
            "sha256": sha256(output),
        })
    return width, height, variants


def optimize_providers(source_dir, output_dir):
    """Process only successful, identity-checked reviewed provider downloads."""
    records = {}
    for entry in json.loads((source_dir / "pexels-metadata.json").read_text(encoding="utf-8-sig")):
        photo_id = str(entry["id"])
        if not photo_id.isdigit():
            raise ValueError("Invalid reviewed Pexels photo ID")
        photo = entry["photo"]
        records[f"pexels-{photo_id}"] = {
            "title": photo["alt"],
            "artist": photo["photographer"],
            "source": photo["link"],
            "license": "Pexels License",
            "licenseUrl": "https://www.pexels.com/license/",
            "provider": "Pexels",
        }
    records["lourdes"] = {
        "title": "Sanctuary of Our Lady of Lourdes",
        "artist": "Nick Castelli",
        "source": "https://unsplash.com/fr/photos/un-grand-batiment-surmonte-dun-clocher-mnctB7nxJiQ",
        "license": "Unsplash License",
        "licenseUrl": "https://unsplash.com/license",
        "provider": "Unsplash",
    }
    source_folder = source_dir / "reviewed-full-sources"
    results = json.loads((source_folder / "download-results.json").read_text(encoding="utf-8-sig"))
    manifest = {}
    for result in results:
        name = result["name"]
        if not result["ok"]:
            continue  # Failure retains the existing remote reviewed photograph.
        identity = records[name]
        expected_url = (
            f"https://images.pexels.com/photos/{name.removeprefix('pexels-')}/pexels-photo-{name.removeprefix('pexels-')}.jpeg?"
            if name.startswith("pexels-") else
            "https://images.unsplash.com/photo-1641070496002-8077aefba51c?"
        )
        if not result["url"].startswith(expected_url):
            raise ValueError("Unexpected source identity")
        source = source_folder / f"{name}.jpg"
        width, height, variants = encode_variants(name, source, output_dir)
        manifest[name] = {
            **identity,
            "downloadedFrom": result["url"],
            "adaptation": "EXIF orientation, sRGB normalization when necessary, downsampling and lossy WebP encoding; no crop",
            "sourceWidth": width,
            "sourceHeight": height,
            "sourceBytes": source.stat().st_size,
            "sourceSha256": sha256(source),
            "variants": variants,
        }
        print(name, f"{width}x{height}", source.stat().st_size,
              "; ".join(f"{v['width']}w {v['bytes']} B {v['psnrDb']} dB" for v in variants), flush=True)
    (output_dir / "provider-responsive-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    for provider, license_url in (
        ("Pexels", "https://www.pexels.com/license/"),
        ("Unsplash", "https://unsplash.com/license"),
    ):
        lines = [
            f"# {provider} responsive photo credits",
            "",
            f"These photographs are used as scenic illustrations in a weather website under the [official {provider} License](<{license_url}>). They are not relicensed as software, public-domain, or Creative Commons assets. They are not a stock-photo or wallpaper download collection and are not sold as standalone photos.",
            "",
            "All originals are identified, visually reviewed photographs. The variants preserve the full image and use downsampling and lossy WebP compression; the per-file SHA-256 and dimensions are listed in the adjacent provider-responsive-manifest.json.",
            "",
        ]
        for name, row in manifest.items():
            if row["provider"] != provider:
                continue
            filenames = ", ".join(f"`{v['file']}`" for v in row["variants"])
            lines.append(f"- {filenames}: **{row['artist']}**, [original photo](<{row['source']}>).")
        (output_dir / f"{provider.upper()}-LICENSES.md").write_text(
            "\n".join(lines) + "\n", encoding="utf-8"
        )

def optimize_thumbnails(source_dir, output_dir):
    """Add 160w variants without rewriting any existing rendition or credit."""
    for filename, provider in (
        ("responsive-manifest.json", False),
        ("provider-responsive-manifest.json", True),
    ):
        manifest_path = output_dir / filename
        manifest = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
        for name, row in manifest.items():
            source = (
                source_dir / "reviewed-full-sources" / f"{name}.jpg"
                if provider else source_dir / row["sourceFile"]
            )
            if sha256(source) != row["sourceSha256"]:
                raise ValueError(f"{name}: source no longer matches the original verified bytes")
            for variant in row["variants"]:
                if sha256(output_dir / variant["file"]) != variant["sha256"]:
                    raise ValueError(f"{name}: existing variant was changed")
            previous = next((variant for variant in row["variants"] if variant["width"] == 160), None)
            if previous and previous["quality"] >= 85 and previous["psnrDb"] >= 30:
                continue
            width, height, variants = encode_variants(name, source, output_dir, widths=(160,))
            assert (width, height) == (row["sourceWidth"], row["sourceHeight"])
            row["variants"] = variants + [variant for variant in row["variants"] if variant["width"] != 160]
            if previous:
                print(name, f"{variants[0]['bytes']} B {variants[0]['psnrDb']} dB", flush=True)
                continue
            doc_name = (
                f"{row['provider'].upper()}-LICENSES.md" if provider else "RESPONSIVE-LICENSES.md"
            )
            doc_path = output_dir / doc_name
            doc = doc_path.read_text(encoding="utf-8-sig")
            token = f"`{name}-480.webp`"
            assert doc.count(token) == 1, f"{name}: expected unique source attribution"
            doc_path.write_text(doc.replace(token, f"`{name}-160.webp`, {token}"), encoding="utf-8")
            print(name, f"{variants[0]['bytes']} B {variants[0]['psnrDb']} dB", flush=True)
        manifest_path.write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_dir", type=Path)
    parser.add_argument("output_dir", type=Path)
    parser.add_argument("--providers", action="store_true", help="Convert verified Pexels and Unsplash source downloads")
    parser.add_argument("--thumbnails-only", action="store_true", help="Add 160w tier without rewriting the existing verified variants")
    args = parser.parse_args()
    args.output_dir.mkdir(parents=True, exist_ok=True)
    if args.thumbnails_only:
        optimize_thumbnails(args.source_dir, args.output_dir)
        return
    if args.providers:
        optimize_providers(args.source_dir, args.output_dir)
        return
    records = source_records(args.source_dir)
    manifest = {}
    for name in NAMES:
        source_name = f"{name}-new" if name in {"italy", "spain"} else name
        source = args.source_dir / f"{source_name}.jpg"
        width, height, variants = encode_variants(name, source, args.output_dir)
        manifest[name] = {
            **records[name],
            "adaptation": "EXIF orientation, sRGB normalization when necessary, downsampling and lossy WebP encoding; no crop",
            "sourceFile": source.name,
            "sourceWidth": width,
            "sourceHeight": height,
            "sourceBytes": source.stat().st_size,
            "sourceSha256": sha256(source),
            "variants": variants,
        }
        print(name, f"{width}x{height}", source.stat().st_size,
              "; ".join(f"{v['width']}w {v['bytes']} B {v['psnrDb']} dB" for v in variants))

    (args.output_dir / "responsive-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    lines = [
        "# Responsive photo licenses",
        "",
        "These files are image adaptations, separately licensed from the software.",
        "They preserve the original framing and subject; each was downsampled and re-encoded as WebP, with EXIF orientation and sRGB color normalization as needed. EXIF/GPS metadata was omitted. The original source and creator are credited below. Each variant keeps the license of its source (including share-alike where applicable).",
        "",
        "The adjacent `responsive-manifest.json` records dimensions, source and output SHA-256, size and encode-quality checks.",
        "",
    ]
    for name, row in manifest.items():
        filenames = ", ".join(f"`{v['file']}`" for v in row["variants"])
        # Angle-bracket URLs preserve punctuation in the Commons file names.
        lines.append(
            f"- {filenames}: **{row['artist']}**, [{row['title']}](<{row['source']}>), "
            f"[{row['license']}](<{row['licenseUrl']}>)."
        )
    (args.output_dir / "RESPONSIVE-LICENSES.md").write_text(
        "\n".join(lines) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
