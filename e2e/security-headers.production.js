import { test, expect, installMocks } from "./mocks.js";

async function collectViolations(page) {
  await page.addInitScript(() => {
    window.securityViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.securityViolations.push({
        directive: event.effectiveDirective,
        blocked: event.blockedURI,
      });
    });
  });
}

test("production policy permits the dashboard, forecasts, dynamic styles and WebGL map", async ({
  page,
}) => {
  await collectViolations(page);
  await installMocks(page);
  const response = await page.goto("/");
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain("script-src 'self'");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).not.toContain("'unsafe-eval'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("geolocation=(self)");
  expect(headers["permissions-policy"]).toContain("camera=()");
  await expect(page.locator("#forecastRow .forecast-card")).toHaveCount(7);
  await expect(page.locator("#heroCityName")).not.toBeEmpty();
  await page.route("**/assets/flags/absent-csp-fixture.svg", (route) =>
    route.fulfill({ status: 404, body: "not found" }),
  );
  await page.evaluate(() => {
    const flag = document.createElement("img");
    flag.id = "missing-flag-fixture";
    flag.setAttribute("data-flag-fallback", "");
    flag.src = "/assets/flags/absent-csp-fixture.svg";
    document.body.append(flag);
  });
  await expect(page.locator("#missing-flag-fixture")).toHaveCount(0);
  await page.locator('.side-item[data-view="map"]').click();
  await expect(page.locator("#worldMap canvas.maplibregl-canvas")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".map-layer-switcher")).toBeVisible();
  expect(await page.evaluate(() => window.securityViolations)).toEqual([]);
});

test("production CSP blocks inline code, an unapproved network destination, and embedded frames", async ({
  page,
}) => {
  await collectViolations(page);
  await installMocks(page);
  let attemptedFetch = false;
  await page.route("https://blocked.invalid/**", (route) => {
    attemptedFetch = true;
    return route.abort();
  });
  await page.goto("/");
  await expect(page.locator("#forecastRow .forecast-card")).toHaveCount(7);
  const result = await page.evaluate(async () => {
    const injected = document.createElement("script");
    injected.textContent = "window.injectedInlineScriptExecuted = true";
    document.body.append(injected);
    const frame = document.createElement("iframe");
    frame.src = location.origin + "/index.html";
    document.body.append(frame);
    let rejected = false;
    try {
      await fetch("https://blocked.invalid/private");
    } catch {
      rejected = true;
    }
    return { scriptExecuted: window.injectedInlineScriptExecuted === true, rejected };
  });
  expect(result).toEqual({ scriptExecuted: false, rejected: true });
  expect(attemptedFetch).toBe(false);
  await expect
    .poll(() => page.evaluate(() => window.securityViolations.map(({ directive }) => directive)))
    .toEqual(expect.arrayContaining(["script-src-elem", "connect-src", "frame-src"]));
});
