import {
  test,
  expect,
  json,
  GEOCODE_LABEL,
  photoProxyPayload,
  googlePlacesPayload,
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
} from "./photo-policy-fixtures.js";

test.describe("strict confidence and truthful disclosure", () => {
  for (const [lang, text] of [
    ["fr", "Photo à proximité"],
    ["en", "Nearby photo"],
  ]) {
    test(`verified scene, label and accessible attribution in ${lang}`, async ({ page }) => {
      await openHome(page, { wikimediaProxy: verifiedCommons() }, lang);
      await choose(page);
      await expectNearby(page);
      await expect(credit(page)).toContainText(text);
      await expect(credit(page)).toHaveAttribute("aria-label", new RegExp(SCENE.photographer));
      await expect(credit(page)).toHaveAttribute("aria-label", /CC BY-SA 4\.0/);
      await expect(credit(page)).toHaveAttribute("href", /^https:\/\/commons\.wikimedia\.org\//);
      await expect(credit(page)).toHaveAttribute("rel", "noopener noreferrer");
    });
  }
  test("the verified label follows a language switch", async ({ page }) => {
    await openHome(page, { wikimediaProxy: verifiedCommons() });
    await choose(page);
    await expect(credit(page)).toContainText("Photo à proximité");
    await page.locator("#langBtn").click();
    await page.locator('#langMenu button[data-lang="en"]').click();
    await expect(credit(page)).toContainText("Nearby photo");
    await expectNearby(page);
  });
  test("exact — a pinned curated image, not a Google entity result", async ({ page }) => {
    await openHome(page);
    await choose(page, "Tokyo");
    await expect(slot(page)).toHaveAttribute("data-photo-confidence", "exact");
    await expect(credit(page)).toHaveAttribute("data-provenance", "exact");
    await expect(slot(page).locator("img.loc-photo-img")).toHaveAttribute("src", /12245414/);
  });
  test("nearby — both name and near coordinates are required", async ({ page }) => {
    await openHome(page, { wikimediaProxy: verifiedCommons() });
    await choose(page);
    await expectNearby(page);
  });
  test("none — stock and entity matches are not trusted or called", async ({ page }) => {
    const calls = [];
    await openHome(page, {
      photoProxy: (route) => {
        calls.push("stock");
        return route.fulfill(json(photoProxyPayload(GEOCODE_LABEL)));
      },
      placesProxy: (route) => {
        calls.push("entity");
        return route.fulfill(json(googlePlacesPayload(new URL(route.request().url()))));
      },
    });
    await choose(page);
    await expectFallback(page);
    expect(calls).toEqual([]);
  });
  test("Wikimedia failure (429) ends at the fallback, not a broken page", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await openHome(page, { wikimediaProxy: (route) => route.fulfill({ status: 429, body: "{}" }) });
    await choose(page);
    await expectFallback(page);
    await expect(page.locator(".hero-temp")).toHaveText(/\d/);
    expect(errors).toEqual([]);
  });
});
test.describe("the verified label fits every layout", () => {
  for (const width of [320, 390, 768, 1440]) {
    test(`${width}px: no overflow, credit stays on the photo, no shift`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(() => {
        window.__cls = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries())
            if (!entry.hadRecentInput) window.__cls += entry.value;
        }).observe({ type: "layout-shift", buffered: true });
      });
      await openHome(page, { wikimediaProxy: verifiedCommons() });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        window.__cls = 0;
      });
      await choose(page);
      await expectNearby(page);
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
      expect(box.height).toBeLessThan(24);
      expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.02);
    });
  }
});
