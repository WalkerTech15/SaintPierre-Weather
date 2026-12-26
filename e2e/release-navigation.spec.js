import { test, expect } from "./mocks.js";

const explore = (app, id) => app.locator(`.explore-card[data-loc="${id}"] .explore-open`);
const search = (app) => app.locator("#searchInput");
const pick = (app, name) => app.locator("#searchResults [role=option]").filter({ hasText: name });

test("committed search follows Explore and a language switch, not stale place text", async ({
  app,
}) => {
  await search(app).fill("Tokyo");
  await pick(app, /Tokyo/).first().click();
  await expect(search(app)).toHaveValue(/Tokyo/);
  await explore(app, "japan").click();
  await expect(search(app)).toHaveValue(/^Japon(?:,|$)/);
  await expect(app.locator("#searchPanel")).toBeHidden();
  await app.locator("#langBtn").click();
  await app.locator('#langMenu [data-lang="en"]').click();
  await expect(search(app)).toHaveValue(/^Japan(?:,|$)/);
  await expect(app.locator("#searchPanel")).toBeHidden();
  await expect(app.locator("#heroCityName")).toContainText("Japan");
});

test("a delayed coordinate selection does not replace an actively typed search query", async ({
  app,
}) => {
  // Start the real async coordinate pipeline with a controlled reverse lookup,
  // then type before it resolves, as can happen while restoring a shared URL.
  await app.evaluate(async () => {
    const { selectCoordinate } = await import("/js/features/map-click.js");
    window.releaseCoordinateTask = selectCoordinate(48.86, 2.35, {
      lookup: () =>
        new Promise((resolve) => {
          window.releaseCoordinateLookup = resolve;
        }),
    });
  });
  await expect
    .poll(() => app.evaluate(() => typeof window.releaseCoordinateLookup))
    .toBe("function");
  await search(app).fill("Tokyo");
  await expect(pick(app, /Tokyo/).first()).toBeVisible();
  await app.evaluate(async () => {
    window.releaseCoordinateLookup(null);
    await window.releaseCoordinateTask;
  });
  await expect(search(app)).toHaveValue("Tokyo");
  await expect(pick(app, /Tokyo/).first()).toBeVisible();
  await pick(app, /Tokyo/).first().click();
  await expect(app.locator("#heroCityName")).toContainText("Tokyo");
});

test("a delayed coordinate cannot override a newer committed search selection", async ({ app }) => {
  await app.evaluate(async () => {
    const { selectCoordinate } = await import("/js/features/map-click.js");
    window.releaseCoordinateTask = selectCoordinate(48.86, 2.35, {
      lookup: () =>
        new Promise((resolve) => {
          window.releaseCoordinateLookup = resolve;
        }),
    });
  });
  await expect
    .poll(() => app.evaluate(() => typeof window.releaseCoordinateLookup))
    .toBe("function");
  await search(app).fill("Tokyo");
  await pick(app, /Tokyo/).first().click();
  await expect(app.locator("#heroCityName")).toContainText("Tokyo");
  const stale = await app.evaluate(async () => {
    window.releaseCoordinateLookup(null);
    return await window.releaseCoordinateTask;
  });
  expect(stale).toBeNull();
  await expect(app.locator("#heroCityName")).toContainText("Tokyo");
  await expect(search(app)).toHaveValue(/^Tokyo/);
  const saved = await app.evaluate(() => JSON.parse(localStorage.getItem("ws_lastLoc")));
  expect(saved.id).toBe("tokyo");
});

test("Explore opens the full hero below the sticky navigation", async ({ app }) => {
  await explore(app, "tokyo").scrollIntoViewIfNeeded();
  await explore(app, "tokyo").click();
  await expect(app.locator("#heroCityName")).toContainText("Tokyo");
  await expect
    .poll(async () =>
      app.evaluate(() => {
        const hero = document.querySelector("#heroInner").getBoundingClientRect();
        const nav = document.querySelector(".topnav").getBoundingClientRect();
        return Math.floor(hero.top - nav.bottom);
      }),
    )
    .toBeGreaterThanOrEqual(0);
  await expect.poll(() => app.evaluate(() => scrollY)).toBe(0);
});

test("removing a saved non-current place updates and prunes the comparison immediately", async ({
  app,
}) => {
  await explore(app, "paris").click();
  await expect(app.locator("#heroCityName")).toContainText("Paris");
  await app.locator("#heroFavBtn").click();
  await explore(app, "tokyo").click();
  await expect(app.locator("#heroCityName")).toContainText("Tokyo");
  await app.locator("#heroFavBtn").click();
  await app.locator('.side-item[data-view="favorites"]').click();
  await app.locator('[data-compare-id="paris"]').click();
  await app.locator('[data-compare-id="tokyo"]').click();
  await expect(app.locator(".compare-table")).toBeVisible();
  await app.locator('#favGrid [data-remove="paris"]').click();
  await app.locator("#confirmDialogConfirm").click();
  await expect(app.locator('[data-compare-id="paris"]')).toHaveCount(0);
  await expect(app.locator(".compare-table")).toHaveCount(0);
  await expect
    .poll(() => app.evaluate(() => JSON.parse(localStorage.getItem("ws_compare"))))
    .toEqual(["tokyo"]);
});

test("chart tabs retain keyboard focus and support arrow selection", async ({ app }) => {
  await app.locator('#modeToggle [data-mode="detailed"]').click();
  const temp = app.locator('#chartTabs [data-tab="temp"]');
  const humidity = app.locator('#chartTabs [data-tab="humidity"]');
  await temp.focus();
  await temp.press("ArrowRight");
  await expect(humidity).toBeFocused();
  await expect(humidity).toHaveAttribute("aria-selected", "true");
  await humidity.press("Space");
  await expect(humidity).toBeFocused();
  await humidity.press("Home");
  await expect(temp).toBeFocused();
  await expect(temp).toHaveAttribute("aria-selected", "true");
  await expect(app.locator('#chartTabs [tabindex="0"]')).toHaveCount(1);
});
