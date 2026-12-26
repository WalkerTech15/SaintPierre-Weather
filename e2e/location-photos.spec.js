/* Location imagery: only pinned or independently corroborated local scenes
 * may appear. These are rendered UI tests, not provider-ranking unit tests. */
import {
  test,
  expect,
  installMocks,
  json,
  photoProxyPayload,
  GEOCODE_LABEL,
  CLICK_OCEAN,
  wikimediaPhotoPage,
  WIKIMEDIA_THUMB_URL,
} from "./mocks.js";
import {
  openHome,
  choose,
  expectFallback,
  expectNearby,
  verifiedCommons,
  slot,
  credit,
  SCENE,
  empty,
} from "./photo-policy-fixtures.js";
import { reviewedPhotoFor } from "../src/js/data/reviewed-photos.js";
import { LOCATIONS } from "../src/js/data/locations.js";

for (const caption of ["A cup of coffee", "Aerial view of Reykjavik, Iceland"]) {
  test(`unverified stock caption '${caption}' is not queried or displayed`, async ({ page }) => {
    const requests = [];
    await openHome(page, {
      photoProxy: (route) => {
        requests.push(route.request().url());
        return route.fulfill(json(photoProxyPayload(caption)));
      },
    });
    await choose(page);
    await expectFallback(page);
    expect(requests).toEqual([]);
  });
}
test("no dynamic Pexels requests or credentials leave the browser", async ({ page }) => {
  const calls = [];
  page.on("request", (r) => {
    if (/api\.pexels\.com|\/api\/pexels/.test(r.url())) calls.push(r.url());
  });
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  expect(calls).toEqual([]);
});
async function tapOcean(page) {
  await page.goto(`/#/map?c=${CLICK_OCEAN.lat},${CLICK_OCEAN.lon}&z=5`);
  await expect(page.locator("#worldMap canvas")).toBeVisible({ timeout: 20000 });
  await expect.poll(() => page.url()).toContain(`c=${CLICK_OCEAN.lat}%2C`);
  const map = page.locator("#worldMap");
  await map.scrollIntoViewIfNeeded();
  const box = await map.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator("#mapWeatherPanel .map-panel-location h2")).toContainText(
    /Atlantique|Atlantic/,
    { timeout: 20000 },
  );
}
for (const candidate of [
  null,
  {
    title: "Atlantic Ocean seascape",
    alt: "Atlantic Ocean waves",
    lat: CLICK_OCEAN.lat,
    lon: CLICK_OCEAN.lon,
  },
  { title: "Bondi Beach aerial" },
]) {
  test(`ocean keeps its water glyph; no dynamic photo lookup (${candidate?.title || "empty"})`, async ({
    page,
  }) => {
    test.setTimeout(90000);
    const oceanCalls = [];
    await installMocks(page, {
      wikimediaProxy: (route) => {
        const params = new URL(route.request().url()).searchParams;
        if (params.get("ggscoord")?.includes(String(CLICK_OCEAN.lat)))
          oceanCalls.push(params.get("ggscoord"));
        return route.fulfill(json(candidate ? wikimediaPhotoPage(candidate) : empty));
      },
    });
    await tapOcean(page);
    const panel = page.locator("#mapWeatherPanel .loc-photo");
    await expect(panel).toHaveAttribute("data-photo-confidence", "none");
    await expect(panel.locator("img.loc-photo-img")).toHaveCount(0);
    await expect(page.locator("#mapWeatherPanel .loc-credit")).toHaveCount(0);
    expect(oceanCalls).toEqual([]);
  });
}
test("Wikimedia corroborated nearby scene retains actual license and source", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  await expect(slot(page).locator("img.loc-photo-img")).toHaveAttribute("src", WIKIMEDIA_THUMB_URL);
  await expect(credit(page)).toHaveAttribute("aria-label", /CC BY-SA 4\.0/);
  await expect(credit(page)).toHaveAttribute("aria-label", new RegExp(SCENE.photographer));
});
test("only coordinate search is attempted; a failed check never falls back to text search", async ({
  page,
}) => {
  const calls = [];
  await openHome(page, {
    wikimediaProxy: (route) => {
      calls.push(new URL(route.request().url()).searchParams.get("generator"));
      return route.fulfill(json(empty));
    },
  });
  await choose(page);
  await expectFallback(page);
  expect(calls).toContain("geosearch");
  expect(calls).not.toContain("search");
});
for (const [name, over] of [
  [
    "wrong subject",
    { title: "Reykjavik portrait", alt: "Portrait of a painter in Reykjavik cityscape, Iceland" },
  ],
  ["unrecognised license", { license: "All rights reserved" }],
  ["missing coordinates", { lat: undefined, lon: undefined }],
  ["distant coordinates", { lat: 65.3 }],
  ["wrong place", { title: "Paris cityscape", alt: "Aerial view of Paris, France" }],
]) {
  test(`rejects ${name} even when returned by geosearch`, async ({ page }) => {
    await openHome(page, { wikimediaProxy: verifiedCommons(over) });
    await choose(page);
    await expectFallback(page);
  });
}
test("provider failure keeps the forecast and fallback working", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await openHome(page, {
    wikimediaProxy: (route) => route.fulfill({ status: 503, body: "unavailable" }),
  });
  await choose(page);
  await expectFallback(page);
  await expect(page.locator(".hero-temp")).toHaveText(/\d/);
  expect(errors).toEqual([]);
});
test("verified Wikimedia takes precedence over tempting Pexels and area guesses without requesting them", async ({
  page,
}) => {
  const stock = [];
  await openHome(page, {
    wikimediaProxy: verifiedCommons(),
    photoProxy: (route) => {
      stock.push(route.request().url());
      return route.fulfill(json(photoProxyPayload("Iceland cityscape")));
    },
  });
  await choose(page);
  await expectNearby(page);
  expect(stock).toEqual([]);
});
test("attribution is a safe HTTPS source link", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  await expect(credit(page)).toHaveAttribute("href", /^https:\/\/commons\.wikimedia\.org\//);
  await expect(credit(page)).toHaveAttribute("rel", "noopener noreferrer");
  await expect(credit(page)).toHaveAttribute("target", "_blank");
});
test("a delayed geosearch cannot paint the previous location over a reviewed destination", async ({
  page,
}) => {
  const delayed = verifiedCommons();
  let release, started;
  const waiting = new Promise((resolve) => {
    started = resolve;
  });
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await openHome(page, {
    wikimediaProxy: async (route) => {
      const params = new URL(route.request().url()).searchParams;
      if (params.get("ggscoord")?.includes("64.1355")) {
        started();
        await gate;
      }
      return delayed(route);
    },
  });
  await choose(page);
  await waiting;
  await choose(page, "Tokyo");
  release();
  const photo = reviewedPhotoFor(LOCATIONS.find((l) => l.id === "tokyo"));
  await expect(slot(page).locator("img.loc-photo-img")).toHaveAttribute("src", photo.src);
  await expect(credit(page)).toHaveAttribute("href", photo.link);
  await expect(slot(page)).toHaveAttribute("data-photo-confidence", "exact");
  await page.waitForTimeout(300);
  await expect(credit(page)).toHaveAttribute("href", photo.link);
});
test("verified image and credit fit the 390px viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page, GEOCODE_LABEL);
  await expectNearby(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  const c = await credit(page).boundingBox(),
    h = await page.locator("#heroCard").boundingBox();
  expect(c.x).toBeGreaterThanOrEqual(h.x - 0.5);
  expect(c.x + c.width).toBeLessThanOrEqual(h.x + h.width + 0.5);
});
