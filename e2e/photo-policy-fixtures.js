/* Strict display fixtures. A fixed real-world location is corroborated by
 * name AND its own coordinates; never "manufacture" proximity from query
 * coordinates. The image bytes are mocked by installMocks, not the policy. */
import { expect, installMocks, json, GEOCODE_LABEL, wikimediaPhotoPage } from "./mocks.js";

export const SCENE = {
  title: "Reykjavik cityscape",
  alt: "Aerial view of Reykjavik cityscape, Iceland",
  photographer: "A Commons Contributor",
  license: "CC BY-SA 4.0",
  lat: 64.1355,
  lon: -21.8954,
};
export const slot = (page) => page.locator("#heroLandmark .loc-photo");
export const credit = (page) => page.locator("#heroInner .loc-credit");
export const empty = { query: { pages: [] } };
export function verifiedCommons(over = {}, calls = []) {
  return (route) => {
    const params = new URL(route.request().url()).searchParams;
    calls.push({ generator: params.get("generator"), coord: params.get("ggscoord") });
    if (params.get("generator") !== "geosearch") return route.fulfill(json(empty));
    const [lat, lon] = (params.get("ggscoord") || "").split("|").map(Number);
    if (Math.abs(lat - SCENE.lat) > 0.02 || Math.abs(lon - SCENE.lon) > 0.02)
      return route.fulfill(json(empty));
    return route.fulfill(json(wikimediaPhotoPage({ ...SCENE, ...over })));
  };
}
export async function openHome(page, overrides = {}, lang = "fr") {
  await page.addInitScript((code) => localStorage.setItem("ws_lang", code), lang);
  await installMocks(page, overrides);
  await page.goto("/");
  await expect(page.locator("#heroCityName")).not.toBeEmpty();
}
export async function choose(page, label = GEOCODE_LABEL) {
  if (!(await page.locator("#searchInput").isVisible()))
    await page.locator("#mobileSearchBtn").click();
  await page.locator("#searchInput").fill(label);
  await expect(page.locator("#searchResults .search-item").first()).toBeVisible();
  await page.locator("#searchResults .search-item").first().click();
  await expect(page.locator("#heroCityName")).toContainText(label);
}
export async function expectFallback(page) {
  await expect(slot(page)).toHaveAttribute("data-photo-confidence", "none");
  await expect(slot(page).locator("img.loc-photo-img")).toHaveCount(0);
  await expect(slot(page).locator(".loc-photo-fallback")).toBeVisible();
  await expect(credit(page)).toHaveCount(0);
}
export async function expectNearby(page) {
  await expect(slot(page)).toHaveAttribute("data-photo-confidence", "nearby");
  await expect(slot(page).locator("img.loc-photo-img")).toBeVisible();
  await expect(credit(page)).toHaveAttribute("data-provenance", "nearby");
  await expect(credit(page)).toHaveAttribute("data-provider", "wikimedia");
}
