import { describe, expect, it } from "vitest";
import { LOCATIONS } from "./locations.js";
import { reviewedPhotoFor } from "./reviewed-photos.js";
import { photoProvenance } from "../ui/photo-provenance.js";
import { fetchDisplayPhoto, rankVerifiedNearby } from "../services/photo-api.js";

describe("reviewed destination photography", () => {
  it("uses 34 distinct same-origin photographs with responsive WebP variants", () => {
    const photos = LOCATIONS.map(reviewedPhotoFor);
    expect(new Set(photos.map((photo) => photo.src)).size).toBe(34);
    for (const photo of photos) {
      expect(photo.src).toMatch(/^\/assets\/reviewed-photos\/.*\.webp$/);
      expect(photo.variants[0].width).toBe(160);
      expect(
        photo.variants.every((variant) => variant.src.startsWith("/assets/reviewed-photos/")),
      ).toBe(true);
    }
  });

  it.each(LOCATIONS.map((loc) => [loc.id, loc]))(
    "has a reviewed, attributed image for %s",
    async (_id, loc) => {
      const photo = reviewedPhotoFor(loc);
      expect(photo?.reviewed).toBe(true);
      expect(photo.src).toMatch(/^\/assets\/reviewed-photos\/.*\.webp$/);
      expect(photo.photographer).toBeTruthy();
      expect(photo.link).toMatch(/^https:\/\//);
      const display = await fetchDisplayPhoto(loc);
      expect(display.src).toBe(photo.src);
      expect(photoProvenance(display)).toBe(
        loc.kind === "country"
          ? "country"
          : ["state", "province"].includes(loc.kind)
            ? "regional"
            : "exact",
      );
      if (loc.kind !== "city") expect(display.approximateOf).toBeTruthy();
    },
  );

  it("distinguishes Paris, France, Paris, Texas and Paris, Ontario", () => {
    const images = ["paris", "paristx", "parison"].map((id) =>
      reviewedPhotoFor(LOCATIONS.find((loc) => loc.id === id)),
    );
    expect(new Set(images.map((photo) => photo.src)).size).toBe(3);
    const paris = LOCATIONS.find((loc) => loc.id === "paris");
    expect(reviewedPhotoFor({ ...paris, cc: "CA" })).toBeNull();
    expect(reviewedPhotoFor({ ...paris, name: { en: "Le Marais" } })).toBeNull();
    expect(reviewedPhotoFor({ ...paris, lat: 0, lon: 0 })).toBeNull();
  });

  it("never trusts photo fields from a geocoder or imported favorites", async () => {
    const country = {
      kind: "country",
      cc: "IS",
      id: "fake",
      name: { en: "Iceland" },
      lat: 64.9,
      lon: -19,
      landmark: { img: "https://example.test/false.jpg", pexelsId: 532826 },
    };
    expect(reviewedPhotoFor(country)).toBeNull();
    expect(await fetchDisplayPhoto(country)).toBeNull();
  });
});

describe("unreviewed nearby photographs", () => {
  const loc = {
    kind: "city",
    cc: "FR",
    name: { en: "Tarbes" },
    country: { en: "France" },
    lat: 43.233,
    lon: 0.079,
  };
  const scene = {
    src: "https://upload.wikimedia.org/mock.jpg",
    link: "https://commons.wikimedia.org/wiki/File:Tarbes_Cathedral.jpg",
    source: "wikimedia",
    title: "Tarbes Cathedral.jpg",
    alt: "Cathedral in Tarbes, France",
    photographer: "Example author",
    license: "CC BY 4.0",
    lat: 43.232,
    lon: 0.079,
    width: 900,
    height: 600,
    mime: "image/jpeg",
  };

  it("discloses a corroborated named scene as nearby, never exact", () => {
    expect(rankVerifiedNearby(loc, [scene])).toMatchObject({
      provenance: "nearby",
      subjectName: "Tarbes Cathedral",
    });
  });
  it.each([
    { title: "Portrait of a person in Tarbes.jpg", alt: "Portrait in Tarbes, France" },
    { title: "Tarbes portrait.jpg", alt: "Cathedral in Tarbes" },
    { title: "France landscape.jpg", alt: "French countryside" },
    { lat: null, lon: null },
    { lat: 48.8566, lon: 2.3522 },
    { title: "Tarbes.jpg", alt: "Tarbes" },
    { license: "" },
    { source: "google" },
  ])("rejects uncertain or conflicting evidence %j", (overrides) => {
    expect(rankVerifiedNearby(loc, [{ ...scene, ...overrides }])).toBeNull();
  });
});
