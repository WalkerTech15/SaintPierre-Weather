/* Loading-cost guarantees: what the browser is allowed to fetch, and when.
 *
 * These are the counterpart to the correctness specs — nothing here asserts
 * how anything LOOKS, only that expensive work is deferred until it is
 * actually needed and that deferring it never costs a fallback, an
 * attribution, or a stale-request guard.
 *
 * Two costs are covered:
 *   1. the MapTiler SDK (~1.2 MB JS + ~101 KB CSS), which must stay out of
 *      first paint — its stylesheet in particular now travels with the SDK
 *      chunk instead of the render-blocking bundle it used to sit in;
 *   2. secondary location photos (Explore, Favorites), which must not
 *      compete with the hero for bandwidth while they are off-screen.
 *
 * The dev server serves unbundled modules, so "the SDK chunk" is matched by
 * module path rather than by built filename — true in both dev and build. */
import { test, expect, installMocks, GEOCODE_LABEL } from "./mocks.js";
import { LOCATIONS, EXPLORE_IDS } from "../src/js/data/locations.js";
import { reviewedPhotoFor } from "../src/js/data/reviewed-photos.js";
const photo = (id) => reviewedPhotoFor(LOCATIONS.find((loc) => loc.id === id));
const paths = (id) =>
  [
    photo(id).src,
    ...Object.values(photo(id).sizes || {}),
    ...(photo(id).variants || []).map((v) => v.src),
  ].map((src) => new URL(src, "https://local.test").pathname);
const photoRequest = (url, id) => paths(id).includes(new URL(url).pathname);

/* Vite pre-bundles the dependency as ".vite/deps/@maptiler_sdk.js" in dev and
   emits "maptiler-sdk-<hash>.js" in a build — match either, and never the
   stylesheet, which is tracked separately. */
const SDK_JS = /@maptiler_sdk\.js|maptiler-sdk-[A-Za-z0-9]+\.js/;
const SDK_CSS = /maptiler-sdk[^/]*\.css/;

/* Every request the page makes, so a test can assert an absence as well as a
   presence. Registered before goto() so nothing is missed. */
function trackRequests(page) {
  const urls = [];
  page.on("request", (r) => urls.push(r.url()));
  return {
    urls,
    sdkJs: () => urls.filter((u) => SDK_JS.test(u) && !SDK_CSS.test(u)),
    sdkCss: () => urls.filter((u) => SDK_CSS.test(u)),
    photos: (id) => urls.filter((u) => photoRequest(u, id)),
  };
}

test.describe("MapTiler is loaded only when a map is actually needed", () => {
  /* The Home mini-map sits far below the fold, so it is created only once it
     is scrolled near: a visitor who never gets that far never downloads the
     SDK, its stylesheet, or any style/tile request. */
  test("the Home mini-map loads MapTiler only once it is approached, then renders", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installMocks(page);
    const seen = trackRequests(page);
    await page.goto("/");
    await expect(page.locator("#heroCityName")).not.toBeEmpty();
    /* long enough for the old idle-time kickoff to have fired many times */
    await page.waitForTimeout(3000);
    expect(seen.sdkJs()).toHaveLength(0);
    expect(seen.sdkCss()).toHaveLength(0);
    expect(seen.urls.filter((u) => /api\.maptiler\.com/.test(u))).toEqual([]);
    /* meanwhile the preview keeps its reserved box and loading state */
    await expect(page.locator("#homeMap")).toHaveClass(/is-loading/);
    const reserved = await page.locator("#homeMap").boundingBox();
    expect(reserved.height).toBeGreaterThan(200);

    await page.locator("#homeMap").scrollIntoViewIfNeeded();
    await expect(page.locator("#homeMap canvas")).toBeVisible({ timeout: 20000 });
    expect(seen.sdkJs().length).toBeGreaterThan(0);
    /* the stylesheet travels with the SDK chunk, not with the page */
    expect(seen.sdkCss().length).toBeGreaterThan(0);
    await expect(page.locator("#homeMap .maplibregl-marker")).toBeVisible();
  });

  test("the other views never load MapTiler at all", async ({ page }) => {
    await installMocks(page);
    const seen = trackRequests(page);
    await page.goto("/#/forecast");
    await expect(page.locator("#forecastRow2 > *").first()).toBeVisible({ timeout: 20000 });
    for (const view of ["favorites", "settings", "about", "forecast"]) {
      await page.locator(`.side-item[data-view="${view}"]`).click();
      await expect(page.locator(`#view-${view}`)).toBeVisible();
      /* scroll each one fully: nothing further down may pull a map in */
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(800);
    }
    expect(seen.sdkJs()).toEqual([]);
    expect(seen.sdkCss()).toEqual([]);
    expect(seen.urls.filter((u) => /api\.maptiler\.com/.test(u))).toEqual([]);
  });

  test("opening the Map page loads the SDK immediately, without waiting to scroll", async ({
    page,
  }) => {
    await installMocks(page);
    await page.goto("/#/map");
    /* an explicit visit is never deferred — the map is the point of the page */
    await expect(page.locator("#worldMap canvas")).toBeVisible({ timeout: 20000 });
  });
});

test.describe("image loading priority and laziness", () => {
  test("the hero photo loads immediately and keeps its attribution", async ({ page }) => {
    await installMocks(page);
    await page.goto("/");
    await expect(page.locator("#heroCityName")).not.toBeEmpty();

    /* the hero is the LCP candidate: never deferred behind visibility */
    await expect(page.locator("#heroLandmark .loc-photo")).toBeVisible();
    const img = page.locator("#heroLandmark img.loc-photo-img");
    await expect(img).toHaveAttribute("fetchpriority", "high");
    await expect(img).toHaveAttribute("src", photo("paris").src);
    await expect(page.locator("#heroInner .loc-credit")).toHaveAttribute(
      "href",
      photo("paris").link,
    );
  });

  test("off-screen Explore photos are not requested until they are approached", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installMocks(page);
    const seen = trackRequests(page);
    await page.goto("/");
    await expect(page.locator("#heroLandmark .loc-photo")).toHaveClass(/has-photo/);
    await page.waitForTimeout(1000);
    const first = EXPLORE_IDS[0];
    const last = EXPLORE_IDS.at(-1);
    expect(seen.photos(first)).toHaveLength(0);
    expect(seen.photos(last)).toHaveLength(0);
    await page.locator("#exploreCarousel").scrollIntoViewIfNeeded();
    await expect(page.locator(`.explore-card[data-loc="${first}"] .loc-photo`)).toHaveClass(
      /has-photo/,
    );
    expect(seen.photos(first).length).toBeGreaterThan(0);
    expect(seen.photos(last)).toHaveLength(0);
    await page.locator(`.explore-card[data-loc="${last}"]`).scrollIntoViewIfNeeded();
    await expect(page.locator(`.explore-card[data-loc="${last}"] .loc-photo`)).toHaveClass(
      /has-photo/,
    );
    expect(seen.photos(last).length).toBeGreaterThan(0);
  });

  test("a deferred photo still renders, with credit, once scrolled to", async ({ page }) => {
    await installMocks(page);
    await page.goto("/");
    await expect(page.locator("#heroCityName")).not.toBeEmpty();

    const card = page.locator(".explore-card").first();
    await expect(card).toBeAttached();
    await card.scrollIntoViewIfNeeded();
    /* the fallback gradient is always present, so the card is never blank
       while its photo is still deferred */
    await expect(card.locator(".loc-photo")).toBeVisible();
    await expect(card.locator(".loc-photo")).toHaveClass(/has-photo/);
    await expect(card.locator(".loc-credit")).toHaveAttribute("href", photo(EXPLORE_IDS[0]).link);
  });
});

test.describe("responsive image sizing", () => {
  test("the map detail panel requests a thumbnail-sized candidate, not a hero-sized one", async ({
    page,
  }) => {
    await installMocks(page);
    await page.goto(`/#/map`);
    await expect(page.locator("#worldMap canvas")).toBeVisible({ timeout: 20000 });

    const img = page.locator("#mapWeatherPanel img.loc-photo-img");
    await expect(img).toBeVisible();
    /* the panel is at most 350px wide — a 720px `sizes` made the browser
       pick Pexels' 1880w candidate for a 132px-tall box */
    if (photo("paris").sizes || photo("paris").variants) {
      await expect(img).toHaveAttribute("sizes", "(max-width: 820px) 100vw, 350px");
    } else {
      await expect(img).toHaveAttribute("src", photo("paris").src);
    }
  });
});

test.describe("no layout shift from deferred work", () => {
  test("photo containers reserve their space before the image arrives", async ({ page }) => {
    test.setTimeout(60_000);
    await installMocks(page);
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await page.route(
      (url) => photoRequest(url, "paris"),
      async (route) => {
        await Promise.race([gate, new Promise((resolve) => setTimeout(resolve, 35_000))]);
        await route.fallback();
      },
    );
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.locator("#heroCityName")).not.toBeEmpty({ timeout: 25_000 });
    // Weather and metadata can independently change the hero height. Hold the
    // image until those updates have completed, then compare only its arrival.
    await expect(page.locator(".hero-temp")).toHaveText(/\d/, { timeout: 25_000 });
    await expect(page.locator("#forecastRow > *").first()).toBeVisible({ timeout: 25_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );

    /* The decorative landmark intentionally expands from its compact glyph
       to a full-bleed absolute backdrop. Check the actual layout boxes and
       forecast position, which must not move when the image arrives. */
    const box = page.locator("#heroLandmark .loc-photo");
    const geometry = async () => {
      const hero = await page.locator(".hero").boundingBox();
      const forecast = await page.locator("#forecastRow").boundingBox();
      return [hero, forecast].map((rect) => Object.values(rect).map(Math.round));
    };
    const before = await geometry();
    await expect(box).not.toHaveClass(/has-photo/, { timeout: 15_000 });
    release();
    await expect(box).toHaveClass(/has-photo/, { timeout: 15_000 });
    expect(await geometry()).toEqual(before);
    const hero = await page.locator(".hero").boundingBox();
    const image = await box.locator("img").boundingBox();
    expect(Math.round(image.width)).toBe(Math.round(hero.width));
    expect(Math.round(image.height)).toBe(Math.round(hero.height));
  });

  test("cumulative layout shift on Home stays within budget", async ({ page }) => {
    await installMocks(page);
    await page.addInitScript(() => {
      window.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          if (!entry.hadRecentInput) window.__cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/");
    await expect(page.locator("#heroCityName")).not.toBeEmpty();
    await page.waitForTimeout(3000);

    /* Core Web Vitals calls ≤0.1 "good". Measured ~0.058 here, unchanged by
       the deferral work (the remaining shift is pre-existing and unrelated
       to images or the map). */
    const cls = await page.evaluate(() => window.__cls);
    expect(cls).toBeLessThan(0.1);
  });

  /* The metrics, hourly strip and 7-day row start empty and fill when the
     first forecast lands. With instant mocks that happens before first
     paint, so the forecast is held back here — the real-network ordering,
     where on a tablet filling them used to shift the page by 0.14–0.19. */
  for (const viewport of [
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    test(`Home does not jump when the first forecast arrives late (${viewport.width}px)`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await installMocks(page);
      await page.route("**://api.open-meteo.com/**", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        await route.fallback();
      });
      await page.addInitScript(() => {
        window.__cls = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries())
            if (!entry.hadRecentInput) window.__cls += entry.value;
        }).observe({ type: "layout-shift", buffered: true });
      });
      await page.goto("/");
      /* painted, still waiting for the forecast */
      await expect(page.locator("#forecastRow")).toBeEmpty();
      /* Exclude first-paint CSS/language settling: this assertion is about a
         late forecast response, so start from the stable empty-state layout. */
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                window.__cls = 0;
                resolve();
              }),
            ),
          ),
      );
      await expect(page.locator("#forecastRow")).toBeEmpty();
      await expect(page.locator(".hero-temp")).toHaveText(/\d/, { timeout: 15000 });
      await page.waitForTimeout(1000);
      expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.02);
    });
  }
});

test.describe("deferral never costs a fallback", () => {
  test("a pinned photo request failure still leaves the gradient fallback and no credit", async ({
    page,
  }) => {
    await installMocks(page);
    await page.route(
      (url) => photoRequest(url, "paris"),
      (route) => route.fulfill({ status: 503, body: "" }),
    );
    await page.goto("/");
    await expect(page.locator("#heroCityName")).not.toBeEmpty();
    await expect(page.locator("#heroLandmark .loc-photo")).toHaveAttribute(
      "data-photo-confidence",
      "none",
    );

    await expect(page.locator("#heroLandmark .loc-photo")).toBeVisible();
    await expect(page.locator("#heroLandmark .loc-photo.has-photo")).toHaveCount(0);
    await expect(page.locator("#heroInner .loc-credit")).toHaveCount(0);
  });

  test("rapid location changes never leave the previous location's photo", async ({ page }) => {
    await installMocks(page);
    await page.goto("/");
    await expect(page.locator("#heroCityName")).not.toBeEmpty();

    await page.locator("#searchInput").fill(GEOCODE_LABEL);
    await page.locator("#searchResults .search-item").first().click();
    await expect(page.locator("#heroCityName")).toContainText(GEOCODE_LABEL);

    await page.locator("#searchInput").fill("Paris");
    await page.locator("#searchResults .search-item").first().click();
    await expect(page.locator("#heroCityName")).toContainText("Paris");
    await page.waitForTimeout(1200);

    /* the hero must not still be showing the place we navigated away from */
    await expect(page.locator("#heroLandmark img")).toHaveAttribute("src", photo("paris").src);
    await expect(page.locator("#heroInner .loc-credit")).toHaveAttribute(
      "href",
      photo("paris").link,
    );
  });
});
