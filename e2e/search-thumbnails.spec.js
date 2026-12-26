/* Compact result rows can show only reviewed imagery whose license permits
 * this uncredited slot. Unknown locations and credited Commons photos keep
 * their glyph; the full hero can display a verified scene with attribution. */
import { test, expect, installMocks, json, GEOCODE_LABEL } from "./mocks.js";
import { reviewedPhotoFor } from "../src/js/data/reviewed-photos.js";
import { LOCATIONS } from "../src/js/data/locations.js";
import { verifiedCommons } from "./photo-policy-fixtures.js";
const PICTURE = "img:not(.flag):not(.flag-img)";
const photo = (id) => reviewedPhotoFor(LOCATIONS.find((l) => l.id === id));
async function openApp(page, lang = "en", overrides = {}) {
  await page.addInitScript((code) => localStorage.setItem("ws_lang", code), lang);
  await installMocks(page, overrides);
  await page.goto("/");
  await expect(page.locator("#heroCityName")).not.toBeEmpty();
}
async function typeQuery(page, query) {
  if (!(await page.locator("#searchInput").isVisible()))
    await page.locator("#mobileSearchBtn").click();
  await page.locator("#searchInput").fill(query);
}
const rowThumb = (page, text) =>
  page.locator("#searchResults .search-item", { hasText: text }).first().locator(".si-visual");
function recordMetadata(page) {
  const calls = [];
  page.on("request", (r) => {
    if (/\/api\/(pexels|places|mapillary)|commons\.wikimedia\.org\/w\/api/.test(r.url()))
      calls.push(r.url());
  });
  return calls;
}
test("a curated state shows its pinned thumbnail rather than a provider query", async ({
  page,
}) => {
  const calls = recordMetadata(page);
  await openApp(page);
  await typeQuery(page, "California");
  const thumb = rowThumb(page, "California");
  await expect(thumb).toHaveClass(/has-photo/);
  await expect(thumb.locator(PICTURE)).toHaveAttribute("src", photo("california").src);
  expect(calls).toEqual([]);
});
test("a licensed Commons country image keeps its flag in an uncredited thumbnail", async ({
  page,
}) => {
  await openApp(page);
  await typeQuery(page, "France");
  const thumb = rowThumb(page, "France");
  await expect(thumb).toHaveAttribute("data-photo-confidence", "none");
  await expect(thumb.locator(PICTURE)).toHaveCount(0);
  await expect(thumb.locator("img.flag, img.flag-img")).toBeVisible();
});
test("even a geoverified unknown city's scene stays out of an uncredited compact row", async ({
  page,
}) => {
  const calls = [];
  await openApp(page, "en", { wikimediaProxy: verifiedCommons({}, calls) });
  await typeQuery(page, GEOCODE_LABEL);
  const thumb = rowThumb(page, GEOCODE_LABEL);
  await expect(thumb).toHaveAttribute("data-photo-confidence", "none");
  await expect(thumb.locator(PICTURE)).toHaveCount(0);
  expect(calls).toEqual([]);
});
test("a reviewed namesake is never borrowed for Paris, Texas", async ({ page }) => {
  await openApp(page);
  await typeQuery(page, "Paris");
  const thumb = page
    .locator("#searchResults .search-item", { hasText: "Texas" })
    .first()
    .locator(".si-visual");
  await expect(thumb).toHaveAttribute("data-photo-confidence", "exact");
  await expect(thumb.locator(PICTURE)).toHaveAttribute("src", photo("paristx").src);
  expect(photo("paristx").src).not.toBe(photo("paris").src);
});
test("typing rapidly never makes photo metadata queries and shows only settled reviewed rows", async ({
  page,
}) => {
  const calls = recordMetadata(page);
  await openApp(page);
  const input = page.locator("#searchInput");
  await input.pressSequentially("California", { delay: 30 });
  const thumb = rowThumb(page, "California");
  await expect(thumb).toHaveClass(/has-photo/);
  await expect(thumb.locator(PICTURE)).toHaveAttribute("src", photo("california").src);
  expect(calls).toEqual([]);
});
test("re-searching a reviewed destination costs zero metadata requests", async ({ page }) => {
  const calls = recordMetadata(page);
  await openApp(page);
  await typeQuery(page, "California");
  await expect(rowThumb(page, "California")).toHaveClass(/has-photo/);
  await page.locator("#searchInput").fill("");
  await typeQuery(page, "California");
  await expect(rowThumb(page, "California")).toHaveClass(/has-photo/);
  expect(calls).toEqual([]);
});
test("clearing before debounce cancels the queued image request", async ({ page }) => {
  await openApp(page);
  const photos = [];
  page.on("request", (r) => {
    if (r.url().includes("1591382")) photos.push(r.url());
  });
  await typeQuery(page, "California");
  await expect(rowThumb(page, "California")).toBeVisible();
  await page.locator("#searchInput").fill("");
  await page.waitForTimeout(500);
  expect(photos).toEqual([]);
  await expect(page.locator("#searchInput")).toHaveValue("");
  await expect(page.locator("#searchResults .search-item", { hasText: "California" })).toHaveCount(
    0,
  );
});
test("unavailable stock proxy is never used for unknown search rows", async ({ page }) => {
  const errors = [],
    calls = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await openApp(page, "en", {
    photoProxy: (route) => {
      calls.push(route.request().url());
      return route.fulfill(json({ photo: null }, 503));
    },
  });
  await typeQuery(page, GEOCODE_LABEL);
  await expect(rowThumb(page, GEOCODE_LABEL)).toHaveAttribute("data-photo-confidence", "none");
  expect(calls).toEqual([]);
  expect(errors).toEqual([]);
});
test("failed reviewed image bytes fall back cleanly without a broken row", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("ws_lang", "en"));
  await installMocks(page);
  await page.route(/(?:\/photos\/1591382\/|\/assets\/reviewed-photos\/pexels-1591382-)/, (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.goto("/");
  await expect(page.locator("#heroCityName")).not.toBeEmpty();
  await typeQuery(page, "California");
  const thumb = rowThumb(page, "California");
  await expect(thumb).toHaveAttribute("data-photo-confidence", "none");
  await expect(thumb.locator(PICTURE)).toHaveCount(0);
  expect(errors).toEqual([]);
});
for (const lang of ["fr", "en", "es", "vi"]) {
  test(`Lourdes reviewed thumbnail still appears in ${lang}`, async ({ page }) => {
    const calls = recordMetadata(page);
    await openApp(page, lang);
    await typeQuery(page, "Lourdes");
    const thumb = rowThumb(page, "Lourdes");
    await expect(thumb).toHaveClass(/has-photo/);
    await expect(thumb.locator(PICTURE)).toHaveAttribute("src", photo("lourdes").src);
    expect(calls).toEqual([]);
  });
}
for (const width of [320, 375, 390, 768, 1024, 1440]) {
  test(`${width}px: reviewed thumbnail retains a 36px slot, no overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openApp(page);
    await typeQuery(page, "California");
    const thumb = rowThumb(page, "California");
    await expect(thumb).toHaveClass(/has-photo/);
    // Search results can repaint while a geocoder completes. Measure the
    // stable, visible slot rather than dereferencing a detached transient node.
    await expect
      .poll(async () => {
        const box = await thumb.boundingBox();
        return Boolean(
          box && box.width >= 32 && box.width <= 40 && box.height >= 32 && box.height <= 40,
        );
      })
      .toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
}
