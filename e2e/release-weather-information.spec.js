import { test, expect, installMocks } from "./mocks.js";

async function openDetailed(page, kind) {
  await installMocks(page, { weatherKind: kind });
  await page.addInitScript(() => {
    localStorage.setItem("ws_lang", "en");
    localStorage.setItem("ws_mode", "detailed");
  });
  await page.goto("/");
  await expect(page.locator("#heroCityName")).not.toBeEmpty();
  await expect(page.locator("#insightsGrid")).toBeVisible();
}

test("daily UV peak 3 displays protection guidance, not low-index reassurance", async ({
  page,
}) => {
  await openDetailed(page, "uvModerate");
  const uv = page.locator("#insightsGrid .insight-card").first();
  await expect(uv).toContainText("3 or higher");
  await expect(uv).toContainText("Daily UV peak");
  await expect(uv).toContainText("use sunscreen");
  await expect(uv.locator(".insight-value b")).toHaveText("3");
});

test("missing UV data is not rendered as zero or low", async ({ page }) => {
  await openDetailed(page, "uvMissing");
  const uv = page.locator("#insightsGrid .insight-card").first();
  await expect(uv).toContainText("UV forecast unavailable");
  await expect(uv.locator(".insight-value b")).toHaveText("—");
});

test("a country selection identifies the actual point on home and forecast", async ({ app }) => {
  await app.locator('.explore-card[data-loc="japan"] .explore-open').click();
  await expect(app.locator("#heroCityName")).toContainText("Japon");
  await expect(app.locator("#heroInner")).toContainText("Tokyo (pas toute la zone)");
  await expect(app.locator("#forecastSub")).toContainText("Tokyo (pas toute la zone)");
  await app.locator('.side-item[data-view="forecast"]').click();
  await expect(app.locator("#forecastViewSub")).toContainText("Tokyo (pas toute la zone)");
});

test("demo fallback does not offer forecast-based safety advice", async ({ page }) => {
  await installMocks(page, { weatherStatus: 503 });
  await page.addInitScript(() => {
    localStorage.setItem("ws_lang", "en");
    localStorage.setItem("ws_mode", "detailed");
  });
  await page.goto("/");
  await expect(page.locator("#heroLive")).toContainText("Demo data");
  await expect(page.locator("#advisoryRegion")).toBeHidden();
  await expect(page.locator("#insightsGrid")).toContainText("not a real forecast");
  await expect(page.locator("#insightsGrid .insight-card")).toHaveCount(0);
});

test("revoked geolocation does not restore a saved device fix or request its weather", async ({
  page,
}) => {
  await installMocks(page);
  await page.addInitScript(() => {
    const fix = {
      lat: 12.34567,
      lon: 23.45678,
      acc: 10,
      at: Date.now(),
      id: "geo-me-12.34567,23.45678",
      name: { en: "Saved device fix", fr: "Position enregistrée" },
      kind: "city",
    };
    localStorage.setItem("ws_geo", JSON.stringify(fix));
    localStorage.setItem("ws_lastLoc", JSON.stringify(fix));
    navigator.permissions.query = async () => ({ state: "denied" });
  });
  const requests = [];
  page.on("request", (req) => requests.push(req.url()));
  await page.goto("/");
  await expect(page.locator("#heroCityName")).not.toBeEmpty();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ws_geo"))))
    .toBeNull();
  await expect(page.locator("#heroCityName")).not.toContainText("Position enregistrée");
  expect(requests.some((url) => url.includes("12.34567") || url.includes("23.45678"))).toBe(false);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("ws_lastLoc"))?.id),
  ).not.toContain("geo-me-");
});

test("failed popular-place and device forecasts are not shown as real weather", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 43.2333, longitude: 0.0782, accuracy: 10 });
  await installMocks(page, { weatherStatus: 503 });
  await page.addInitScript(() => localStorage.setItem("ws_lang", "en"));
  await page.goto("/");
  await expect(page.locator("#sidePosWx")).toContainText("Weather unavailable");
  await page.locator('.side-item[data-view="map"]').click();
  await expect(page.locator("#mapPopular")).toContainText("Weather unavailable");
  const places = page.locator("#mapPopular .map-popular-place");
  await expect(places).toHaveCount(5);
  for (const place of await places.all()) {
    await expect(place).toHaveAttribute("aria-label", /Weather unavailable/);
    await expect(place).not.toContainText(/\d+\s*°/);
  }
});

test("granted geolocation refreshes device position without persisting exact coordinates", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 43.233315, longitude: 0.078215, accuracy: 10 });
  await installMocks(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      "ws_geo",
      JSON.stringify({ lat: 12.34567, lon: 23.45678, at: Date.now() }),
    );
  });
  await page.goto("/");
  await expect(page.locator("#sidePosWx b")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ws_geo"))))
    .toBeNull();
  await page.locator("#sidePosBtn").click();
  await expect(page.locator("#heroCityName")).not.toBeEmpty();
  const saved = await page.evaluate(() => JSON.stringify(Object.values(localStorage)));
  expect(saved).not.toContain("43.233315");
  expect(saved).not.toContain("0.078215");
  expect(saved).not.toContain("12.34567");
});
