import {
  test,
  expect,
  json,
  mapillaryPayload,
  GEOCODE_LABEL,
  CLICK_OCEAN,
  installMocks,
} from "./mocks.js";
import {
  openHome,
  choose,
  verifiedCommons,
  expectNearby,
  expectFallback,
  slot,
  credit,
  SCENE,
} from "./photo-policy-fixtures.js";
import { LOCATIONS } from "../src/js/data/locations.js";
import { reviewedPhotoFor } from "../src/js/data/reviewed-photos.js";

test("exact, nearby and regional are distinct, visible disclosures", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page, "Tokyo");
  await expect(credit(page)).toHaveAttribute("data-provenance", "exact");
  await choose(page);
  await expectNearby(page);
  await choose(page, "Texas");
  await expect(credit(page)).toHaveAttribute("data-provenance", "regional");
  const photo = reviewedPhotoFor(LOCATIONS.find((l) => l.id === "texas"));
  await expect(credit(page)).toHaveAttribute("href", photo.link);
});
test("nearby disclosure names the actual scene", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  await expect(credit(page)).toHaveAttribute("aria-label", /À proximité : Reykjavik cityscape/);
});
test("nearby disclaimer is translated", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expect(credit(page)).toContainText("Photo à proximité");
  await page.locator("#langBtn").click();
  await page.locator('#langMenu button[data-lang="en"]').click();
  await expect(credit(page)).toHaveAttribute("aria-label", /Nearby: Reykjavik cityscape/);
});
test("a local scene is not the city exactly in either language", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() }, "en");
  await choose(page);
  await expectNearby(page);
  await expect(credit(page)).toHaveAttribute("aria-label", /not a photo of the place itself/);
  await page.locator("#langBtn").click();
  await page.locator('#langMenu button[data-lang="fr"]').click();
  await expect(credit(page)).toHaveAttribute("aria-label", /et non le lieu lui-même/);
});
test("a valid nearby candidate retains the contributor and license", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  await expect(credit(page)).toHaveAttribute("aria-label", new RegExp(SCENE.photographer));
  await expect(credit(page)).toHaveAttribute("aria-label", /CC BY-SA 4\.0/);
});
test("nearby attribution links back to the exact Wikimedia file", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  await expect(credit(page)).toHaveAttribute(
    "href",
    /commons\.wikimedia\.org\/wiki\/File:Reykjavik/,
  );
  await expect(credit(page)).toHaveAttribute("rel", "noopener noreferrer");
});
test("a reviewed scene has meaningful alt text", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  await expect(slot(page).locator("img.loc-photo-img")).toHaveAttribute("alt", SCENE.alt);
});
test("a missing or invalid creator/redistribution license leaves no image", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons({ license: "All rights reserved" }) });
  await choose(page);
  await expectFallback(page);
});
for (const [label, over] of [
  ["valid contributor, coordinates and license", {}],
  ["missing contributor", { creator: "" }],
  ["distant coordinates", { lat: 0, lon: 0 }],
  ["missing location", { lat: null, lon: null }],
]) {
  test(`Mapillary's unreviewed ${label} is neither requested nor credited`, async ({ page }) => {
    const calls = [];
    await openHome(page, {
      mapillaryProxy: (route) => {
        calls.push(route.request().url());
        return route.fulfill(json(mapillaryPayload(new URL(route.request().url()), over)));
      },
    });
    await choose(page);
    await expectFallback(page);
    expect(calls).toEqual([]);
  });
}
test("no Mapillary token, browser request or credential header is emitted", async ({ page }) => {
  const requests = [];
  page.on("request", (r) => requests.push({ url: r.url(), headers: r.headers() }));
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page);
  await expectNearby(page);
  const providerRequests = requests.filter((r) => {
    const u = new URL(r.url);
    return (
      u.pathname.startsWith("/api/mapillary") ||
      /(^|\.)mapillary\.com$|^graph\.facebook\.com$/.test(u.hostname)
    );
  });
  expect(providerRequests).toEqual([]);
  for (const r of requests) expect(r.url).not.toMatch(/MLY(%7C|\|)/i);
});
test("Wikimedia scene displaces an unreviewed Mapillary answer without calling it", async ({
  page,
}) => {
  const calls = [];
  await openHome(page, {
    wikimediaProxy: verifiedCommons(),
    mapillaryProxy: (route) => {
      calls.push(route.request().url());
      return route.fulfill(json({ images: [] }));
    },
  });
  await choose(page);
  await expectNearby(page);
  expect(calls).toEqual([]);
});
test("a dead Mapillary endpoint does not block the forecast", async ({ page }) => {
  const calls = [];
  await openHome(page, {
    mapillaryProxy: (route) => {
      calls.push(route.request().url());
      return route.abort();
    },
  });
  await choose(page);
  await expectFallback(page);
  await expect(page.locator(".hero-temp")).toHaveText(/\d/);
  expect(calls).toEqual([]);
});
test("ocean selection never requests street photography", async ({ page }) => {
  test.setTimeout(90000);
  const calls = [];
  await installMocks(page, {
    mapillaryProxy: (route) => {
      calls.push(route.request().url());
      return route.fulfill(json({ images: [] }));
    },
  });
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
  expect(calls).toEqual([]);
});
test("nearby disclosure stays legible at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page, { wikimediaProxy: verifiedCommons() });
  await choose(page, GEOCODE_LABEL);
  await expectNearby(page);
  const c = await credit(page).boundingBox(),
    h = await page.locator("#heroCard").boundingBox();
  expect(c.x).toBeGreaterThanOrEqual(h.x - 0.5);
  expect(c.x + c.width).toBeLessThanOrEqual(h.x + h.width + 0.5);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});
test("a distant coordinate scene is refused rather than disguised as nearby", async ({ page }) => {
  await openHome(page, { wikimediaProxy: verifiedCommons({ lat: 64.4 }) });
  await choose(page);
  await expectFallback(page);
});
test.describe("provenance legibility", () => {
  test("the credit clears WCAG AA against a white photo", async ({ page }) => {
    await openHome(page, { wikimediaProxy: verifiedCommons() });
    await choose(page);
    await expectNearby(page);
    const measured = await credit(page).evaluate((el) => {
      const cs = getComputedStyle(el);
      const parse = (s) => {
        const n = s.match(/[\d.]+/g).map(Number);
        return { rgb: n.slice(0, 3), a: n.length > 3 ? n[3] : 1 };
      };
      const lin = (c) => {
        c /= 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      };
      const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      const text = parse(cs.color);
      const scrim = parse(cs.backgroundColor);
      const op = Number(cs.opacity);
      const PHOTO = [255, 255, 255]; // worst case
      // text over scrim inside the element's own layer, then layer over photo
      const layerA = text.a + scrim.a * (1 - text.a);
      const layer = text.rgb.map(
        (c, i) => (c * text.a + scrim.rgb[i] * scrim.a * (1 - text.a)) / layerA,
      );
      const effA = layerA * op;
      const textPx = layer.map((c, i) => c * effA + PHOTO[i] * (1 - effA));
      const bgA = scrim.a * op;
      const bgPx = scrim.rgb.map((c, i) => c * bgA + PHOTO[i] * (1 - bgA));
      const [hi, lo] = [L(textPx), L(bgPx)].sort((m, n) => n - m);
      return { ratio: (hi + 0.05) / (lo + 0.05), fontSize: parseFloat(cs.fontSize) };
    });

    /* 4.5:1 is the AA threshold for text this small. */
    expect(measured.ratio).toBeGreaterThanOrEqual(4.5);
    /* If the type ever grows past the large-text threshold this test should be
       revisited rather than silently relaxed. */
    expect(measured.fontSize).toBeLessThan(18);
  });
});
