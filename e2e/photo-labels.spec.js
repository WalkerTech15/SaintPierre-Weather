/* Each supported display tier, actual reviewed identity, attribution and
 * responsive credit geometry. Dynamic provider guesses are never exact. */
import { test, expect, GEOCODE_LABEL, json, googlePlacesPayload } from "./mocks.js";
import { LOCATIONS } from "../src/js/data/locations.js";
import { reviewedPhotoFor } from "../src/js/data/reviewed-photos.js";
import {
  openHome,
  choose,
  expectNearby,
  expectFallback,
  verifiedCommons,
  slot,
  credit,
  SCENE,
} from "./photo-policy-fixtures.js";
const reviewed = (id) => reviewedPhotoFor(LOCATIONS.find((l) => l.id === id));
async function switchEnglish(page) {
  await page.locator("#langBtn").click();
  await page.locator('#langMenu button[data-lang="en"]').click();
}
test.describe("Exact place photo", () => {
  test("a reviewed city's pinned photo and attribution survive language switching", async ({
    page,
  }) => {
    await openHome(page);
    await choose(page, "Tokyo");
    const photo = reviewed("tokyo");
    await expect(slot(page)).toHaveAttribute("data-photo-confidence", "exact");
    await expect(slot(page).locator("img.loc-photo-img")).toHaveAttribute("src", photo.src);
    await expect(credit(page)).toContainText("Photo exacte du lieu");
    await expect(credit(page)).toHaveAttribute("href", photo.link);
    await expect(credit(page)).toHaveAttribute("aria-label", new RegExp(photo.photographer));
    await switchEnglish(page);
    await expect(credit(page)).toContainText("Exact place photo");
    await expect(credit(page)).toHaveAttribute("href", photo.link);
  });
  test("even an attributed Google entity image cannot become exact", async ({ page }) => {
    const calls = [];
    await openHome(
      page,
      {
        placesProxy: (route) => {
          calls.push(route.request().url());
          return route.fulfill(json(googlePlacesPayload(new URL(route.request().url()))));
        },
      },
      "en",
    );
    await choose(page);
    await expectFallback(page);
    expect(calls).toEqual([]);
  });
});
test("nearby scene names its real subject in both languages", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  await expect(credit(page)).toHaveAttribute(
    "aria-label",
    /À proximité : Reykjavik cityscape.*Photo de A Commons Contributor/,
  );
  await switchEnglish(page);
  await expect(credit(page)).toHaveAttribute(
    "aria-label",
    /Nearby: Reykjavik cityscape.*Photo by A Commons Contributor/,
  );
});
test.describe("Regional photo", () => {
  test("Texas shows its reviewed landmark, not an exact image of the whole state", async ({
    page,
  }) => {
    await openHome(page);
    await choose(page, "Texas");
    const photo = reviewed("texas");
    await expect(slot(page)).toHaveAttribute("data-photo-confidence", "regional");
    await expect(credit(page)).toHaveAttribute("data-provenance", "regional");
    await expect(credit(page)).toHaveAttribute("aria-label", /Fort Alamo/);
    await expect(credit(page)).toHaveAttribute("href", photo.link);
    await switchEnglish(page);
    await expect(credit(page)).toHaveAttribute("aria-label", /The Alamo/);
  });
  test("a curated city remains exact", async ({ page }) => {
    await openHome(page);
    await choose(page, "Sydney");
    await expect(slot(page)).toHaveAttribute("data-photo-confidence", "exact");
    await expect(credit(page)).toHaveAttribute("href", reviewed("sydney").link);
  });
});
test("a country displays its reviewed scenery with a country label, never exact", async ({
  page,
}) => {
  await openHome(page);
  await choose(page, "France");
  await expect(slot(page)).toHaveAttribute("data-photo-confidence", "regional");
  await expect(credit(page)).toHaveAttribute("data-provenance", "country");
  await expect(credit(page)).toContainText("Photo du pays");
  await expect(credit(page)).toHaveAttribute("href", reviewed("france").link);
});
test.describe("long contribution credit is accessible and compact on every viewport", () => {
  const LONG_NAME = "Alexandria Montgomery-Featherstonehaugh Johnson";
  for (const width of [320, 375, 390, 768, 1024, 1440]) {
    test(`${width}px: long attribution is not truncated for assistive technology`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await openHome(page, { wikimediaProxy: verifiedCommons({ photographer: LONG_NAME }) });
      await choose(page, GEOCODE_LABEL);
      await expectNearby(page);
      await expect(credit(page)).toHaveAttribute("aria-label", new RegExp(LONG_NAME));
      await expect(credit(page)).toContainText("Wikimedia Commons");
      await expect(credit(page)).toHaveAttribute(
        "aria-label",
        new RegExp(SCENE.license.replace(".", "\\.")),
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
      const hero = await page.locator("#heroCard").boundingBox();
      const box = await credit(page).boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(hero.x - 0.5);
      expect(box.x + box.width).toBeLessThanOrEqual(hero.x + hero.width + 0.5);
      expect(box.y + box.height).toBeLessThanOrEqual(hero.y + hero.height + 0.5);
      expect(await credit(page).evaluate((el) => el.scrollWidth > el.clientWidth + 1)).toBe(false);
    });
  }
});
