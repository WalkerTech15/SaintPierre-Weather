/* The strict UI no longer treats an entity photo as proof of what its pixels
 * depict. Low-level Places proxy/attribution contracts remain in unit tests.
 * These browser tests establish that no unreviewed Google photo or key is
 * requested, and that accepted Wikimedia/pinned imagery keeps the useful
 * attribution, accessibility, priority, layout and stale-result guarantees. */
import {
  test,
  expect,
  installMocks,
  json,
  googlePlacesPayload,
  GOOGLE_PHOTO_URL,
  CLICK_OCEAN,
} from "./mocks.js";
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
import { LOCATIONS } from "../src/js/data/locations.js";
import { reviewedPhotoFor } from "../src/js/data/reviewed-photos.js";

function recorder(over = {}, status = 200) {
  const calls = [];
  return {
    calls,
    placesProxy: (route) => {
      calls.push(route.request().url());
      const url = new URL(route.request().url());
      if (status !== 200) return route.fulfill({ status, body: "{}" });
      return route.fulfill(
        json(
          url.searchParams.has("photo")
            ? { photo: { src: GOOGLE_PHOTO_URL, width: 1280 } }
            : googlePlacesPayload(url, over),
        ),
      );
    },
  };
}
test("browser never contacts Google or its private-key proxy for an unreviewed entity", async ({
  page,
}) => {
  const r = recorder(),
    requests = [];
  page.on("request", (req) => requests.push(req.url()));
  await openHome(page, { placesProxy: r.placesProxy, wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  expect(r.calls).toEqual([]);
  expect(
    requests.filter((u) => /googleapis\.com|googleusercontent\.com|\/api\/places/.test(u)),
  ).toEqual([]);
});
test("no request URL contains a Google-shaped key or a private photo API key", async ({ page }) => {
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  expect(requests.length).toBeGreaterThan(0);
  for (const u of requests) {
    expect(u).not.toMatch(/AIza[0-9A-Za-z_-]{35}/);
    if (new URL(u).hostname !== "api.maptiler.com") expect(u).not.toMatch(/[?&]key=/);
  }
});
for (const [name, over] of [
  ["correctly named entity", {}],
  ["well-named business", { types: ["restaurant", "establishment"] }],
  ["distant entity", { lat: 0, lon: 0 }],
  ["no attribution", { photo: { ref: "places/mock/photos/ref", attributions: [] } }],
  ["wrong type", { types: ["country", "political"] }],
  ["missing coordinates", { lat: null, lon: null }],
]) {
  test(`unverified Places ${name} never enters the image slot`, async ({ page }) => {
    const r = recorder(over);
    await openHome(page, { placesProxy: r.placesProxy });
    await choose(page);
    await expectFallback(page);
    expect(r.calls).toEqual([]);
  });
}
for (const [lang, prefix] of [
  ["fr", "Photo de"],
  ["en", "Photo by"],
]) {
  test(`accepted photo retains licensed contributor and localized accessible credit (${lang})`, async ({
    page,
  }) => {
    const r = recorder();
    await openHome(page, { placesProxy: r.placesProxy, wikimediaProxy: verifiedCommons() }, lang);
    await choose(page);
    await expectNearby(page);
    await expect(credit(page)).toHaveAttribute(
      "aria-label",
      new RegExp(`${prefix} ${SCENE.photographer}`),
    );
    await expect(credit(page)).toHaveAttribute("aria-label", /CC BY-SA 4\.0/);
    await expect(credit(page)).toHaveAttribute("href", /^https:\/\/commons\.wikimedia\.org\//);
    await expect(credit(page)).toHaveAttribute("rel", "noopener noreferrer");
    expect(r.calls).toEqual([]);
  });
}
test("accepted image has meaningful alt and a single rendition has no fabricated srcset", async ({
  page,
}) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  const img = slot(page).locator("img.loc-photo-img");
  await expect(img).toHaveAttribute("alt", SCENE.alt);
  expect(await img.getAttribute("srcset")).toBeNull();
});
test("hero accepted image loads with high priority and without sideways scrolling", async ({
  page,
}) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  await expect(slot(page).locator("img.loc-photo-img")).toHaveAttribute("fetchpriority", "high");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});
for (const [name, width, height] of [
  ["tablet", 820, 1180],
  ["mobile", 375, 800],
]) {
  test(`accepted credit stays visible within ${name} viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openHome(page, { wikimediaProxy: verifiedCommons() });
    await choose(page);
    await expectNearby(page);
    const c = await credit(page).boundingBox();
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.x + c.width).toBeLessThanOrEqual(width + 0.5);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
}
test("a corroborated Wikimedia scene, not Google, wins when both could answer", async ({
  page,
}) => {
  const r = recorder();
  await openHome(page, { placesProxy: r.placesProxy, wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  expect(r.calls).toEqual([]);
});
for (const status of [429, 503, 502, 403]) {
  test(`disabled provider HTTP ${status} would never be requested or disrupt the accepted scene`, async ({
    page,
  }) => {
    const r = recorder({}, status);
    await openHome(page, { placesProxy: r.placesProxy, wikimediaProxy: verifiedCommons() });
    await choose(page);
    await expectNearby(page);
    expect(r.calls).toEqual([]);
  });
}
test("hung or malformed Places cannot block a forecast", async ({ page }) => {
  const calls = [];
  await openHome(page, {
    placesProxy: (route) => {
      calls.push(route.request().url());
      return route.fulfill({ status: 200, body: "{not json" });
    },
  });
  await choose(page);
  await expectFallback(page);
  await expect(page.locator(".hero-temp")).toHaveText(/\d/);
  expect(calls).toEqual([]);
});
test("rapid navigation retains only the final reviewed image and its credit", async ({ page }) => {
  const r = recorder();
  await openHome(page, { placesProxy: r.placesProxy, wikimediaProxy: verifiedCommons() });
  for (const name of ["Tokyo", "Sydney", "Paris"]) await choose(page, name);
  const photo = reviewedPhotoFor(LOCATIONS.find((l) => l.id === "paris"));
  await expect(slot(page).locator("img.loc-photo-img")).toHaveAttribute("src", photo.src);
  await expect(credit(page)).toHaveAttribute("href", photo.link);
  expect(r.calls).toEqual([]);
});
test("a map ocean click does not query Places", async ({ page }) => {
  test.setTimeout(90000);
  const r = recorder();
  await installMocks(page, { placesProxy: r.placesProxy });
  await page.goto(`/#/map?c=${CLICK_OCEAN.lat},${CLICK_OCEAN.lon}&z=5`);
  await expect(page.locator("#worldMap canvas")).toBeVisible({ timeout: 20000 });
  // Wait for the map itself to report the restored camera, then bring its center onscreen.
  await expect.poll(() => page.url(), { timeout: 20000 }).toContain(`c=${CLICK_OCEAN.lat}%2C`);
  const map = page.locator("#worldMap");
  await map.scrollIntoViewIfNeeded();
  const box = await map.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator("#mapWeatherPanel .map-panel-location h2")).toContainText(
    /Atlantique|Atlantic/,
    { timeout: 20000 },
  );
  await expect(page.locator("#mapWeatherPanel .loc-photo")).toHaveAttribute(
    "data-photo-confidence",
    "none",
  );
  expect(r.calls).toEqual([]);
});
