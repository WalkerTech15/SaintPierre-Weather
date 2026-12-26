import { test, expect, installMocks, json, GEOCODE_LABEL } from "./mocks.js";
import { LOCATIONS } from "../src/js/data/locations.js";
import { reviewedPhotoFor } from "../src/js/data/reviewed-photos.js";

const slot = (page) => page.locator("#heroLandmark .loc-photo");
const credit = (page) => page.locator("#heroInner .loc-credit");

// All reviewed photos now use real same-origin WebP bytes. Weather, search
// and provider APIs remain mocked, so this test works offline from providers.
test("every curated destination displays its individually reviewed image", async ({ page }) => {
  test.setTimeout(180000);
  await installMocks(page);
  const externalImages = [];
  page.on("request", (req) => {
    if (
      req.resourceType() === "image" &&
      /pexels\.com|unsplash\.com|wikimedia\.org|googleusercontent\.com|mapillary\.com/.test(
        new URL(req.url()).hostname,
      )
    ) {
      externalImages.push(req.url());
    }
  });
  await page.goto("/");
  await expect(page.locator("#heroCityName")).not.toBeEmpty();
  for (const loc of LOCATIONS) {
    await test.step(loc.id, async () => {
      // The exact same selection and render entry point invoked by search,
      // cards, favorites and the map — no injected image/DOM data.
      await page.evaluate(async (id) => {
        const { LOCATIONS } = await import("/js/data/locations.js");
        const { selectLocation } = await import("/js/features/location.js");
        await selectLocation(LOCATIONS.find((entry) => entry.id === id));
      }, loc.id);
      const photo = reviewedPhotoFor(loc);
      const tier =
        loc.kind === "country"
          ? "country"
          : ["state", "province"].includes(loc.kind)
            ? "regional"
            : "exact";
      await expect(slot(page)).toHaveClass(/has-photo/, { timeout: 12000 });
      await expect(slot(page).locator("img.loc-photo-img")).toHaveAttribute("src", photo.src);
      await expect(credit(page)).toHaveAttribute("href", photo.link);
      await expect(credit(page)).toHaveAttribute("data-provenance", tier);
      expect(
        await slot(page)
          .locator("img.loc-photo-img")
          .evaluate((img) => img.complete && img.naturalWidth > 0),
      ).toBe(true);
      console.log("REVIEWED", loc.id, tier, photo.link);
    });
  }
  expect(externalImages).toEqual([]);
});

test("unsourced photo guesses do not appear in the hero", async ({ page }) => {
  const calls = [];
  await installMocks(page, {
    photoProxy: (route) => {
      calls.push("stock");
      return route.fulfill(json({ photo: null }));
    },
    placesProxy: (route) => {
      calls.push("entity");
      return route.fulfill(json({ places: [] }));
    },
    mapillaryProxy: (route) => {
      calls.push("street");
      return route.fulfill(json({ images: [] }));
    },
  });
  await page.goto("/");
  await expect(page.locator("#heroCityName")).not.toBeEmpty();
  await page.locator("#searchInput").fill(GEOCODE_LABEL);
  await expect(page.locator("#searchResults [role=option]").first()).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("#heroCityName")).toContainText(GEOCODE_LABEL);
  await expect(slot(page)).toHaveAttribute("data-photo-confidence", "none");
  await expect(credit(page)).toHaveCount(0);
  expect(calls).toEqual([]);
});

for (const viewport of [
  { width: 390, height: 844, expected: 480 },
  { width: 1440, height: 900, expected: 960 },
]) {
  test(`responsive photo loads the appropriate local width at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await installMocks(page);
    const requested = [];
    page.on("request", (req) => {
      if (req.url().includes("/assets/reviewed-photos/pexels-532826-")) requested.push(req.url());
    });
    await page.goto("/");
    await expect(page.locator("#heroCityName")).toContainText("Paris");
    await expect(slot(page)).toHaveClass(/has-photo/);
    const img = slot(page).locator("img.loc-photo-img");
    await expect(img).toHaveAttribute("fetchpriority", "high");
    await expect
      .poll(() => img.evaluate((el) => new URL(el.currentSrc).pathname))
      .toContain(`-${viewport.expected}.webp`);
    expect(requested.some((url) => url.includes(`-${viewport.expected}.webp`))).toBe(true);
    expect(requested.filter((url) => url.includes(`-${viewport.expected}.webp`))).toHaveLength(1);
    expect(requested.some((url) => url.includes("-1200.webp"))).toBe(false);
    if (viewport.expected === 480)
      expect(requested.some((url) => url.includes("-960.webp"))).toBe(false);
  });
}
