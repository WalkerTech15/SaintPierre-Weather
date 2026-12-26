/* Location selection + the render fan-out that follows it: fetch (or demo-
   fallback) the weather for the chosen place, then repaint every view that
   shows weather data. This is the app's central orchestration point. */
import { state } from "../core/state.js";
import { t } from "../core/i18n.js";
import { setJSON, KEYS } from "../core/storage.js";
import { emit } from "../core/app-bus.js";
import { isDeviceLocation, recordRecent } from "./recent-locations.js";
import { fetchForecast } from "../weather/weather-provider.js";
import { demoWeather } from "../weather/weather-demo.js";
import { bumpPhotoToken, prefetchLocPhoto } from "../services/photo-api.js";
import { showToast } from "../ui/notifications.js";
import {
  renderHeroSkeleton,
  renderHero,
  renderMetrics,
  renderGroupedMetrics,
  renderForecast,
  renderChartTabs,
  renderChart,
  renderInsights,
  renderHomeHourly,
} from "../ui/render-home.js";
import { renderAdvisory, clearAdvisory } from "../ui/render-advisory.js";
import { renderWeatherNotice, clearWeatherNotice } from "../ui/render-weather-notice.js";
import { syncAmbient, clearAmbient } from "../ui/render-ambient.js";
import { renderHourly, renderForecastPage } from "../ui/render-forecast.js";
import { renderMap } from "./map.js";
import { renderMapInfo, renderRecentLocations, resetMapSheet } from "../ui/render-map.js";
import { renderSidePos } from "./geolocation.js";

let lastErrToast = 0;

/* Selections can overlap: a map click while a previous click's weather is
   still in flight, or two search results picked in quick succession. Only the
   most recent one is allowed to write weather or repaint, so a slow earlier
   response can never land on top of a faster later choice — the map would
   otherwise end up showing one place's name over another place's numbers. */
let selectionToken = 0;
/* A coordinate lookup starts before it can call selectLocation. Observe this
   version to detect any newer committed selection while reverse geocoding. */
export const locationSelectionVersion = () => selectionToken;
/* Cancels the previous selection's weather request when a newer one starts,
   so a quick run of clicks downloads one forecast, not one per click. */
let selectionController = null;

/* Device fixes have their own entry point: only manually chosen places
   may be remembered automatically. Keep an explicit persistence boundary
   rather than relying solely on the coordinate-derived ID. */
export function selectLocation(loc) {
  const result = selectLocationInMemory(loc);
  if (!isDeviceLocation(loc)) setJSON(KEYS.lastLocation, loc);
  return result;
}

export function selectDeviceLocation(loc) {
  return selectLocationInMemory(loc);
}

async function selectLocationInMemory(loc) {
  const token = ++selectionToken;
  const isStale = () => token !== selectionToken;

  /* Synchronous and first: state.loc changes on the next line, and nothing
     must be able to observe that new location — via a pan, a view switch, or
     any other bus event — while still carrying share consent granted for
     whatever was selected before. fetchForecast() below can take a while, and
     location:selected does not fire until it resolves, so a revoke that
     waited for that event would leave a window where a stale `true` consent
     could publish a location the user never chose to share. Emitting here,
     ahead of the only await in this function, closes that window: nothing
     else runs between this line and the state.loc write just below it. */
  emit("location:selecting", loc);

  state.loc = loc;
  bumpPhotoToken(); /* invalidate any in-flight photo swap from the previous place */
  resetMapSheet(); /* a genuinely new selection re-peeks at "half", not wherever the last one was left */
  recordRecent(loc); /* no-op unless the user opted in — see recent-locations.js */
  renderHeroSkeleton();
  /* the previous city's hazards must not hang over the one now loading */
  clearAdvisory();
  clearWeatherNotice(); /* the previous place's "demo weather" notice must not hang over this one */
  clearAmbient(); /* …and neither may its snow, storm or waves */
  /* Starts the hero photo's own network lookup NOW, in parallel with the
     weather fetch below, rather than leaving it to wait behind it — the photo
     only ever needed `loc`, never `wx`. See prefetchLocPhoto's own comment
     (services/photo-api.js) for the measured LCP impact. */
  prefetchLocPhoto(loc);

  /* This selection's request is started BEFORE the previous one is
     cancelled: re-selecting a place whose forecast is still loading (a retry,
     a double click) then joins that request instead of restarting it. */
  const controller = new AbortController();
  const request = fetchForecast(loc, { signal: controller.signal });
  selectionController?.abort();
  selectionController = controller;

  let wx;
  let isDemo = false;
  try {
    wx = await request;
  } catch {
    /* superseded (and cancelled): the newer selection owns the screen, so
       no demo fallback and no error toast for this one */
    if (isStale()) return;
    wx = demoWeather(loc);
    isDemo = true;
  }
  if (isStale()) return;
  if (selectionController === controller) selectionController = null;

  state.wx = wx;
  state.isDemo = isDemo;
  if (isDemo && Date.now() - lastErrToast > 60000) {
    /* offline: warn once a minute, not on every navigation */
    showToast(t("loadError"));
    lastErrToast = Date.now();
  }

  renderAllWeather();
  emit("location:selected", loc);
  /* air quality resolves separately — update the forecast page when it lands */
  if (wx._aqi)
    wx._aqi.then((aqi) => {
      if (state.wx === wx && aqi != null) {
        wx.current.aqi = aqi;
        renderForecastPage();
      }
    });
}

export function renderAllWeather() {
  if (!state.wx) return;
  renderHero();
  syncAmbient(); /* only ever from THIS place's own weather */
  renderWeatherNotice();
  renderAdvisory();
  renderMetrics();
  renderGroupedMetrics();
  renderForecast();
  renderChartTabs();
  renderChart();
  renderInsights();
  renderHourly();
  renderHomeHourly();
  renderForecastPage();
  renderMap();
  renderMapInfo();
  renderRecentLocations();
  renderSidePos();
}
