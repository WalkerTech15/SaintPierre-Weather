import { test, expect, installMocks } from "./mocks.js";

test("detailed dashboard shares aligned edges and readable data across desktop widths", async ({
  page,
}) => {
  await installMocks(page);
  await page.addInitScript(() => {
    localStorage.setItem("ws_mode", "detailed");
    localStorage.setItem("ws_theme", "dark");
  });
  await page.goto("/");
  await expect(page.locator(".mg-row-value").first()).toBeVisible();

  for (const width of [320, 360, 390, 768, 900, 1081, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => {
      const hero = document.querySelector(".hero").getBoundingClientRect();
      const metric = document.querySelector(".metrics").getBoundingClientRect();
      const clipped = [...document.querySelectorAll(".mg-head,.mg-primary,.mg-row,.mg-status")]
        .filter((node) => node.scrollWidth > node.clientWidth + 1)
        .map((node) => node.textContent);
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        clipped,
        topDelta: Math.abs(hero.top - metric.top),
        bottomDelta: Math.abs(hero.bottom - metric.bottom),
      };
    });
    expect(dimensions.overflow, `page overflow at ${width}`).toBeLessThanOrEqual(1);
    expect(dimensions.clipped, `clipped metrics at ${width}`).toEqual([]);
    if (width >= 1081) {
      expect(dimensions.topDelta).toBeLessThanOrEqual(1);
      expect(dimensions.bottomDelta).toBeLessThanOrEqual(1);
    }
  }

  const inks = await page.locator(".mg-row-value").evaluateAll((nodes) =>
    nodes.map((node) => {
      const rgb = (color) =>
        color
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map(Number);
      const lum = (color) =>
        rgb(color)
          .map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      const ink = lum(getComputedStyle(node).color);
      const surface = lum(getComputedStyle(node.closest(".metric-group")).backgroundColor);
      return (Math.max(ink, surface) + 0.05) / (Math.min(ink, surface) + 0.05);
    }),
  );
  for (const value of inks) expect(value).toBeGreaterThanOrEqual(4.5);
});

test("reduced motion cannot leave weather cards hidden by stagger delays", async ({ page }) => {
  await installMocks(page);
  await page.addInitScript(() => localStorage.setItem("ws_mode", "detailed"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".metric-group")).toHaveCount(8);
  const states = await page.locator(".metric-group,.forecast-card").evaluateAll((nodes) =>
    nodes
      .filter((node) => node.getClientRects().length)
      .map((node) => {
        const style = getComputedStyle(node);
        return {
          opacity: style.opacity,
          delay: style.animationDelay,
          duration: parseFloat(style.animationDuration),
        };
      }),
  );
  expect(states.length).toBeGreaterThanOrEqual(15);
  for (const state of states) {
    expect(state.opacity).toBe("1");
    expect(state.delay).toBe("0s");
    expect(state.duration).toBeLessThan(0.01);
  }
});

test("sidebar retains individually colored icon tiles and rounded selection across themes", async ({
  page,
}) => {
  await installMocks(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const tiles = page.locator(".side-item .side-ico");
  await expect(tiles).toHaveCount(6);
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => {
      document.body.dataset.theme = value;
    }, theme);
    for (const view of ["home", "favorites"]) {
      await page.locator(`.side-item[data-view="${view}"]`).click();
      await expect(page.locator(`.side-item[data-view="${view}"]`)).toHaveAttribute(
        "aria-current",
        "page",
      );
      const styles = await tiles.evaluateAll((nodes) =>
        nodes.map((node) => {
          const style = getComputedStyle(node);
          return {
            color: style.color,
            background: style.backgroundColor,
            width: node.getBoundingClientRect().width,
            radius: parseFloat(style.borderRadius),
          };
        }),
      );
      expect(new Set(styles.map((style) => style.color)).size).toBe(6);
      expect(new Set(styles.map((style) => style.background)).size).toBe(6);
      for (const style of styles) {
        expect(style.background).not.toBe("rgba(0, 0, 0, 0)");
        expect(style.width).toBeGreaterThanOrEqual(34);
        expect(style.radius).toBeGreaterThanOrEqual(10);
      }
      const active = page.locator(".side-item.is-active");
      await expect(active).toHaveCSS("border-radius", "14px");
      await expect(active).toHaveCSS("box-shadow", "none");
    }
  }
  await page.setViewportSize({ width: 375, height: 480 });
  await page.locator("#burgerBtn").click();
  await page.locator('.side-item[data-view="settings"]').scrollIntoViewIfNeeded();
  await expect(page.locator('.side-item[data-view="settings"]')).toBeInViewport();
});
