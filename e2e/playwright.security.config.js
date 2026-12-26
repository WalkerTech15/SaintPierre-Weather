import { defineConfig, devices } from "@playwright/test";

// A production bundle under the exact versioned Vercel response headers.
// No configured production credentials are available to these fixtures.
export default defineConfig({
  testDir: ".",
  testMatch: /security-headers\.production\.js$/,
  timeout: 60_000,
  workers: 1,
  use: {
    ...devices["Desktop Chrome"],
    channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined,
    baseURL: "http://localhost:5176",
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    serviceWorkers: "block",
  },
  webServer: {
    command: "npm run build && npm run preview -- --port 5176 --strictPort",
    url: "http://localhost:5176",
    reuseExistingServer: false,
    timeout: 90_000,
    env: {
      VITE_MAPTILER_KEY: "e2e-placeholder-key",
      PEXELS_API_KEY: "",
      GOOGLE_PLACES_API_KEY: "",
      MAPILLARY_ACCESS_TOKEN: "",
      XWEATHER_CLIENT_ID: "",
      XWEATHER_CLIENT_SECRET: "",
      OPENWEATHER_API_KEY: "",
    },
  },
});
