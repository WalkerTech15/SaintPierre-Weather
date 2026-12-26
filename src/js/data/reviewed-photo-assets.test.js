/* Image delivery guardrails: decoded dimensions, source identity/license
   provenance, no hidden upscaling or unexplained file changes. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const root = new URL("../../../public/assets/reviewed-photos/", import.meta.url);
const loadJson = (name) => JSON.parse(readFileSync(new URL(name, root), "utf8"));
const commons = loadJson("responsive-manifest.json");
const providers = loadJson("provider-responsive-manifest.json");
const images = Object.entries({ ...commons, ...providers });

// The encoder writes lossy VP8 WebP; support VP8X's declared canvas size as
// well so future optimization can retain the same invariant.
function dimensions(file) {
  expect(file.toString("ascii", 0, 4)).toBe("RIFF");
  expect(file.toString("ascii", 8, 12)).toBe("WEBP");
  const kind = file.toString("ascii", 12, 16);
  if (kind === "VP8X") {
    return [1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)];
  }
  expect(kind).toBe("VP8 ");
  expect(file.subarray(23, 26).toString("hex")).toBe("9d012a");
  return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff];
}

describe("reviewed responsive image inventory", () => {
  it("preserves all 34 reviewed identities and separate image-license records", () => {
    expect(Object.keys(commons)).toHaveLength(12);
    expect(Object.keys(providers)).toHaveLength(22);
    expect(Object.values(providers).filter((row) => row.provider === "Pexels")).toHaveLength(21);
    expect(providers.lourdes.provider).toBe("Unsplash");
    expect(images).toHaveLength(34);
    expect(new Set(images.map(([, row]) => row.source)).size).toBe(34);
    for (const [name, row] of images) {
      expect(row.artist, name).toBeTruthy();
      expect(row.source, name).toMatch(/^https:\/\//);
      expect(row.license, name).toBeTruthy();
      expect(row.licenseUrl, name).toMatch(/^https:\/\//);
    }
    for (const name of ["RESPONSIVE-LICENSES.md", "PEXELS-LICENSES.md", "UNSPLASH-LICENSES.md"]) {
      expect(readFileSync(new URL(name, root), "utf8")).toContain("WebP");
    }
  });

  it("ships 135 intact variants with truthful dimensions, no upscaling or duplicate file names", () => {
    const seen = new Set();
    for (const [name, row] of images) {
      expect(row.variants.map((v) => v.width)).toEqual([
        ...new Set([160, 480, 960, 1200].map((width) => Math.min(row.sourceWidth, width))),
      ]);
      for (const variant of row.variants) {
        expect(variant.file).toBe(`${name}-${variant.width}.webp`);
        expect(seen.has(variant.file)).toBe(false);
        seen.add(variant.file);
        const file = readFileSync(new URL(variant.file, root));
        expect(file.length).toBe(variant.bytes);
        expect(createHash("sha256").update(file).digest("hex")).toBe(variant.sha256);
        expect(dimensions(file)).toEqual([variant.width, variant.height]);
        // Python rounds exact half pixels to even; either closest integer preserves the aspect ratio.
        expect(
          Math.abs(variant.height - (row.sourceHeight * variant.width) / row.sourceWidth),
        ).toBeLessThanOrEqual(0.5);
        expect(variant.width).toBeLessThanOrEqual(row.sourceWidth);
        expect(variant.psnrDb).toBeGreaterThan(30);
      }
    }
    expect(seen.size).toBe(135);
  });

  it("bounds the aggregate mobile payload to less than one third of the reviewed source images", () => {
    const sourceBytes = images.reduce((sum, [, row]) => sum + row.sourceBytes, 0);
    const mobileBytes = images.reduce(
      (sum, [, row]) => sum + row.variants.find((v) => v.width === 480).bytes,
      0,
    );
    const thumbnailBytes = images.reduce((sum, [, row]) => sum + row.variants[0].bytes, 0);
    expect(thumbnailBytes).toBeLessThan(mobileBytes / 3);
    expect(mobileBytes).toBeLessThan(sourceBytes / 3);
    for (const [, row] of images) {
      expect(row.variants[0].bytes).toBeLessThan(16000);
      expect(row.variants.find((v) => v.width === 480).bytes).toBeLessThan(80000);
    }
  });
});
