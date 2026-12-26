/* Broad unreviewed open water is not an exact place image. The ocean remains
 * on its water glyph; no coastal frame or orbital overview is fetched. */
import { test, expect, installMocks, json, wikimediaPhotoPage, CLICK_OCEAN } from "./mocks.js";
import { choose, slot, credit } from "./photo-policy-fixtures.js";
test.describe.configure({ mode: "default", timeout: 90000 });
async function tapOcean(page) {
  await page.goto(`/#/map?c=${CLICK_OCEAN.lat},${CLICK_OCEAN.lon}&z=5`);
  await expect(page.locator("#worldMap canvas")).toBeVisible({ timeout: 20000 });
  await expect.poll(() => page.url(), { timeout: 20000 }).toContain(`c=${CLICK_OCEAN.lat}%2C`);
  const map = page.locator("#worldMap");
  await map.scrollIntoViewIfNeeded();
  const box = await map.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator("#mapWeatherPanel .map-panel-location h2")).toContainText(
    /Atlantique|Atlantic/,
    { timeout: 20000 },
  );
}
const orbital = {
  title: "ISS053-E-398529 - View of Earth",
  alt: "View of Earth taken during ISS Expedition 53.",
  photographer: "NASA Johnson Space Center",
  license: "Public domain",
};
const coastal = [
  { title: "Bondi Beach Aerial", alt: "Bondi Beach Aerial" },
  { title: "Carguero rumbo a Melbourne", alt: "Cargo ship" },
];
async function setup(page, lang, candidates) {
  await page.addInitScript((code) => localStorage.setItem("ws_lang", code), lang);
  const oceanCalls = [];
  await installMocks(page, {
    wikimediaProxy: (route) => {
      const params = new URL(route.request().url()).searchParams;
      if (
        params.get("ggscoord")?.includes(String(CLICK_OCEAN.lat)) ||
        params.get("gsrsearch")?.includes("Atlantic")
      )
        oceanCalls.push(route.request().url());
      return route.fulfill(
        json({ query: { pages: candidates.flatMap((c) => wikimediaPhotoPage(c).query.pages) } }),
      );
    },
  });
  await tapOcean(page);
  const panel = page.locator("#mapWeatherPanel .loc-photo");
  await expect(panel).toHaveAttribute("data-photo-confidence", "none");
  await expect(panel.locator("img.loc-photo-img")).toHaveCount(0);
  await expect(page.locator("#mapWeatherPanel .loc-credit")).toHaveCount(0);
  expect(oceanCalls).toEqual([]);
}
test("a coastal beach or ship cannot stand for an ocean", async ({ page }) =>
  setup(page, "fr", coastal));
test("even an attributed orbital image is not requested for the ocean (French)", async ({ page }) =>
  setup(page, "fr", [...coastal, orbital]));
test("even an attributed orbital image is not requested for the ocean (English)", async ({
  page,
}) => setup(page, "en", [orbital]));
test("moving from the ocean to a reviewed city restores only the city's image credit", async ({
  page,
}) => {
  await setup(page, "fr", [orbital]);
  await page.goto("/");
  await expect(page.locator("#heroCityName")).not.toBeEmpty();
  await choose(page, "Tokyo");
  await expect(slot(page)).toHaveAttribute("data-photo-confidence", "exact");
  await expect(credit(page)).toHaveAttribute("data-provenance", "exact");
  await expect(credit(page)).not.toContainText("NASA");
});
