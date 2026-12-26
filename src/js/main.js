/* App bootstrap. ES module scripts run after the DOM is parsed, so unlike
   the previous classic-script version this needs no DOMContentLoaded wrapper. */
import { state } from "./core/state.js";
import { $, $$ } from "./core/dom.js";
import { t, applyStaticI18n } from "./core/i18n.js";
import { getJSON, setJSON, clearAll, KEYS } from "./core/storage.js";
import { injectIconDefs, weatherIcon, MAP_LAYER_ICONS } from "./data/icons.js";
import { flagHtml, bindFlagFallback } from "./data/flags.js";
import { LOCATIONS, DEFAULT_LOCATION_ID } from "./data/locations.js";
import { bindSearchEvents, closeMobileSearch, focusSearch } from "./features/search.js";
import { isSamePlace } from "./features/search-ranking.js";
import {
  setMode,
  setUnitTemp,
  setUnitWind,
  setUnitPressure,
  setUnitPrecip,
  setUnitVisibility,
  setTheme,
  setLang,
  setClockFormat,
  setClockSeconds,
  applyTheme,
  syncThemeNav,
  syncLangBtnLabel,
  updateSettingsUI,
  closeThemeMenu,
} from "./features/settings.js";
import { locateMe, initGeo } from "./features/geolocation.js";
import {
  resizeMaps,
  bindMapLayerControls,
  bindMapAnimation,
  bindAirQuality,
  bindHumidity,
  bindAlerts,
  bindLightning,
  bindClouds,
  bindCountryFilters,
  updateMapLayerFades,
} from "./features/map.js";
import { selectLocation } from "./features/location.js";
import { bindMapClickSelection } from "./features/map-click.js";
import { bindMapExpand, exitMapExpanded } from "./features/map-expand.js";
import { SHEET_BREAKPOINT } from "./features/map-sheet.js";
import {
  initUrlSync,
  restoreInitialUrlState,
  urlHasSelection,
  shareMapView,
} from "./features/map-url-sync.js";
import { isDeviceLocation, loadRecents, setRecentsEnabled } from "./features/recent-locations.js";
import { loadComparison as loadComparisonIds } from "./features/comparison.js";
import {
  switchView,
  toggleSidebar,
  closeSidebar,
  bindSidebarA11y,
  positionThumb,
  bindSegToggle,
  syncSegToggle,
} from "./ui/navigation.js";
import {
  renderExplore,
  renderChart,
  renderHero,
  updateHeroClock,
  updateHeroLiveStatus,
} from "./ui/render-home.js";
import {
  registerServiceWorker,
  bindOfflineStatus,
  clearOfflineCaches,
} from "./services/offline.js";
import { renderFavorites } from "./ui/render-favorites.js";
import { renderNotifications } from "./ui/render-notifications.js";
import {
  loadFavoritesAlerts,
  markNotificationRead,
  clearAllNotifications,
  markAllNotificationsRead,
  bindFavoritesNotificationsRefresh,
  notifications as favNotifications,
} from "./features/favorites-notifications.js";
import { renderDataSources } from "./ui/render-sources.js";
import { bindWeatherNotice } from "./ui/render-weather-notice.js";
import { bindAmbient } from "./ui/render-ambient.js";
import { renderForecastPage } from "./ui/render-forecast.js";
import {
  loadPopular,
  renderRecentLocations,
  clearRecentSearches,
  collapseMapSheet,
  loadNearbyIfMapVisible,
} from "./ui/render-map.js";
import { on } from "./core/app-bus.js";
import { bindForecastCarousel } from "./ui/render-forecast.js";
import { showToast } from "./ui/notifications.js";
import { confirmAction } from "./ui/confirm-dialog.js";

/* weather icon gradients live in one hidden <svg> injected once, so every
   icon instance can reference them by id instead of duplicating <defs> */
bindFlagFallback();
injectIconDefs();

document.body.dataset.mode = state.mode;
document.documentElement.lang = state.lang;

/* ── Search ── */
bindSearchEvents();

/* ── Language menu — one place owns hidden/aria-expanded/focus so click
   selection, outside-click, and Escape can never disagree on the state. */
function closeLanguageMenu({ focusTrigger = false } = {}) {
  const menu = $("#langMenu");
  if (menu.hidden) return;
  menu.hidden = true;
  $("#langBtn").setAttribute("aria-expanded", "false");
  if (focusTrigger) $("#langBtn").focus();
}

/* ── Overlays: click-outside and Escape close whichever is open ── */
document.addEventListener("click", (e) => {
  /* Search triggers sit outside #searchWrap — exclude them so the same click
     that opens/focuses search is not also read as "outside" and closed.
     Read from the event's path, not e.target: a control inside the list
     ("More results", "Try again") re-renders the list from its own click
     handler, so by the time the click reaches here its target has been
     replaced and is no longer inside #searchWrap — yet it was. The path is
     fixed when the event is dispatched. */
  const insideSearch = e
    .composedPath()
    .some((node) => node.matches?.("#searchWrap, #mobileSearchBtn, #favAddBtn"));
  if (!insideSearch) closeMobileSearch();
  if (!e.target.closest(".lang-wrap")) closeLanguageMenu();
  if (!e.target.closest(".theme-wrap")) closeThemeMenu();
  if (!e.target.closest(".notif-wrap")) closeNotifPanel();
});
document.addEventListener("keydown", (e) => {
  /* Ctrl/Cmd+K: the command-menu shortcut. Works from anywhere, including
     while typing in the field itself (where "/" is just a character), and
     selects what is there so the next keystroke replaces it. Alt is excluded
     so it never shadows an AltGr layout's own K. */
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
    e.preventDefault();
    focusSearch();
    $("#searchInput").select();
  } else if (e.key === "/" && !/input|textarea/i.test(document.activeElement.tagName)) {
    e.preventDefault();
    focusSearch();
  } else if (e.key === "Escape") {
    /* close whichever overlay is open; leave the event untouched for the map */
    if ($("#sidebar").classList.contains("is-open")) {
      closeSidebar();
      $("#burgerBtn").focus();
    }
    closeLanguageMenu({ focusTrigger: true });
    if (!$("#themeMenu").hidden) {
      closeThemeMenu();
      $("#themeBtn").focus();
    }
    closeNotifPanel({ focusTrigger: true });
    closeMobileSearch({ focusTrigger: true });
    /* mobile bottom sheet (map detail panel): collapse rather than fully
       hide it — hiding it entirely is the close button's own, confirmed
       action. A no-op outside mobile widths and when nothing is open. */
    const sheetCollapsed = collapseMapSheet();
    /* Expanded map mode is the outermost thing Escape can leave, so it goes
       last and only if nothing nearer took the key. The sheet counts as
       "nearer" only where it is actually a sheet: above 820px the controller
       still exists and still reports a non-collapsed state, so gating on its
       return value alone would swallow Escape on desktop, where the panel
       looks nothing like a sheet and the user plainly meant the map. */
    const sheetTookEscape = sheetCollapsed && window.matchMedia(SHEET_BREAKPOINT).matches;
    if (!sheetTookEscape) exitMapExpanded({ focus: true });
  }
});

$("#langBtn").addEventListener("click", () => {
  const menu = $("#langMenu");
  if (menu.hidden) {
    menu.hidden = false;
    $("#langBtn").setAttribute("aria-expanded", "true");
  } else {
    closeLanguageMenu();
  }
});
$$("#langMenu button").forEach((b) =>
  b.addEventListener("click", () => {
    setLang(b.dataset.lang);
    closeLanguageMenu({ focusTrigger: true });
  }),
);

/* ── Notifications panel — same open/close contract as the language menu.
   Opening it always tries a fresh check (loadFavoritesAlerts no-ops if the
   list was fetched within the last few minutes, so this never floods the
   provider just because the visitor opens and closes the panel). ── */
function closeNotifPanel({ focusTrigger = false } = {}) {
  const panel = $("#notifPanel");
  if (panel.hidden) return;
  panel.hidden = true;
  $("#notifBtn").setAttribute("aria-expanded", "false");
  if (focusTrigger) $("#notifBtn").focus();
}
$("#notifBtn").addEventListener("click", () => {
  const panel = $("#notifPanel");
  if (panel.hidden) {
    panel.hidden = false;
    $("#notifBtn").setAttribute("aria-expanded", "true");
    loadFavoritesAlerts();
  } else {
    closeNotifPanel();
  }
});
$("#notifPanelBody").addEventListener("click", (e) => {
  const openBtn = e.target.closest("[data-notif-open]");
  if (!openBtn) return;
  const key = openBtn.dataset.notifOpen;
  const notif = favNotifications.find((n) => n.key === key);
  markNotificationRead(key);
  closeNotifPanel();
  const loc = notif && state.favorites.find((f) => f.id === notif.locId);
  if (loc) {
    selectLocation(loc);
    switchView("home");
  }
});
$("#notifMarkRead").addEventListener("click", () => {
  markAllNotificationsRead();
});
$("#notifClearAll").addEventListener("click", async () => {
  const accepted = await confirmAction({
    title: t("notifTitle"),
    message: t("notifClearAll") + "?",
    confirmLabel: t("notifClearAll"),
    cancelLabel: t("cancelAction"),
    trigger: $("#notifClearAll"),
    danger: false,
  });
  if (!accepted) return;
  clearAllNotifications();
});

/* ── Theme menu — same open/close contract as the language menu, plus roving
   ArrowUp/ArrowDown since these are role="menuitemradio" items (tabindex=-1,
   only reachable via arrow keys once the menu is open, per the ARIA menu
   pattern) ── */
$("#themeBtn").addEventListener("click", () => {
  const menu = $("#themeMenu");
  const opening = menu.hidden;
  menu.hidden = !menu.hidden;
  $("#themeBtn").setAttribute("aria-expanded", String(opening));
  if (opening) {
    (
      menu.querySelector('[aria-checked="true"]') || menu.querySelector("[role=menuitemradio]")
    ).focus();
  }
});
$$("#themeMenu [role=menuitemradio]").forEach((b) =>
  b.addEventListener("click", () => {
    setTheme(b.dataset.theme);
    closeThemeMenu();
    $("#themeBtn").focus();
  }),
);
$("#themeMenu").addEventListener("keydown", (e) => {
  const items = $$("#themeMenu [role=menuitemradio]");
  const i = items.indexOf(document.activeElement);
  if (e.key === "ArrowDown") {
    e.preventDefault();
    items[(i + 1) % items.length].focus();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    items[(i - 1 + items.length) % items.length].focus();
  }
});

/* ── Toggles ── */
bindSegToggle($("#modeToggle"), "mode", setMode);
bindSegToggle($("#modeToggleSide"), "mode", setMode);

/* ── Settings page controls ── */
$$("#chipTemp button").forEach((b) => b.addEventListener("click", () => setUnitTemp(b.dataset.ut)));
$$("#chipWind button").forEach((b) => b.addEventListener("click", () => setUnitWind(b.dataset.uw)));
$$("#chipPressure button").forEach((b) =>
  b.addEventListener("click", () => setUnitPressure(b.dataset.up)),
);
$$("#chipPrecip button").forEach((b) =>
  b.addEventListener("click", () => setUnitPrecip(b.dataset.upr)),
);
$$("#chipVisibility button").forEach((b) =>
  b.addEventListener("click", () => setUnitVisibility(b.dataset.uv)),
);
$$("#langTiles .set-tile").forEach((b) =>
  b.addEventListener("click", () => setLang(b.dataset.lang)),
);
$$("#modeTiles .set-tile").forEach((b) =>
  b.addEventListener("click", () => setMode(b.dataset.mode)),
);
$$("#themeTiles .set-tile").forEach((b) =>
  b.addEventListener("click", () => setTheme(b.dataset.theme)),
);
$$("#chipClockFormat button").forEach((b) =>
  b.addEventListener("click", () => setClockFormat(b.dataset.cf)),
);
$("#clockSecondsSwitch")?.addEventListener("click", () => {
  setClockSeconds(!state.clockSeconds);
  showToast(t("prefSaved"));
});
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (state.theme === "system") applyTheme();
});
$$(".priv-tile").forEach((b) =>
  b.addEventListener("click", () => handlePrivacyAction(b.dataset.priv, b)),
);
/* Recent searches are opt-in: flipping the switch off stops new recordings
   immediately, and never touches what is already stored — clearing is its own
   deliberate, confirmable action next to it. */
$(".switch[data-recents]")?.addEventListener("click", () => {
  setRecentsEnabled(!state.saveRecents);
  updateSettingsUI();
  renderRecentLocations();
  showToast(t("prefSaved"));
});

/* ── Sidebar + views ── */
$$(".side-item").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));
$$(".footer-col button[data-view]").forEach((b) =>
  b.addEventListener("click", () => switchView(b.dataset.view)),
);
$$(".resource-link[data-view]").forEach((b) =>
  b.addEventListener("click", () => switchView(b.dataset.view)),
);
$("#logoLink").addEventListener("click", (e) => {
  e.preventDefault();
  switchView("home");
});
$("#burgerBtn").addEventListener("click", toggleSidebar);
$("#sidebarScrim").addEventListener("click", () => closeSidebar());
bindSidebarA11y();

/* ── Explore nav ── */
$("#exploreLeft").addEventListener("click", () =>
  $("#exploreCarousel").scrollBy({ left: -480, behavior: "smooth" }),
);
$("#exploreRight").addEventListener("click", () =>
  $("#exploreCarousel").scrollBy({ left: 480, behavior: "smooth" }),
);

/* ── Favorites page: grid/list toggle (the "add" button is wired in features/search.js) ── */
$$("[data-favview]").forEach((btn) =>
  btn.addEventListener("click", () => {
    state.favView = btn.dataset.favview;
    $$("[data-favview]").forEach((b) =>
      b.setAttribute("aria-checked", b === btn ? "true" : "false"),
    );
    renderFavorites();
  }),
);

/* ── Forecast page: carousel + hourly strip arrows ── */
$("#fcPrev").addEventListener("click", () =>
  $("#forecastRow2").scrollBy({ left: -400, behavior: "smooth" }),
);
$("#fcNext").addEventListener("click", () =>
  $("#forecastRow2").scrollBy({ left: 400, behavior: "smooth" }),
);
$("#hsPrev").addEventListener("click", () =>
  $("#hourlyStrip").scrollBy({ left: -320, behavior: "smooth" }),
);
$("#hsNext").addEventListener("click", () =>
  $("#hourlyStrip").scrollBy({ left: 320, behavior: "smooth" }),
);
bindForecastCarousel();

/* ── Map page: quick-jump chips (MapLibre uses [lng, lat]) ── */
bindCountryFilters();
bindMapLayerControls();
/* click anywhere on the map → reverse geocode → weather → panel */
bindMapClickSelection();
bindMapExpand();
bindWeatherNotice();
bindAmbient();
bindMapAnimation();
bindAirQuality();
bindHumidity();
bindAlerts();
bindLightning();
bindClouds();
$("#mapShareBtn")?.addEventListener("click", () => shareMapView());
/* the location detail panel's own Share button (ui/render-map.js) can't call
   shareMapView() directly — features/map-url-sync.js is deliberately imported
   only here (see that file's header) to keep the module graph acyclic, so it
   announces on the bus instead. */
on("map:share-requested", () => shareMapView());
/* Same reason: the notice and the empty Favorites state live in ui/ modules that
   features/location.js and features/search.js import, so they ask on the bus
   instead of importing those modules back. */
on("weather:retry", () => {
  if (state.loc) selectLocation(state.loc);
});
on("search:requested", () => focusSearch());
/* Nearby places are only looked up while the Map view is open — see
   loadNearbyIfMapVisible() in ui/render-map.js. */
on("view:changed", (view) => {
  if (view === "map") loadNearbyIfMapVisible();
});
/* features/favorites-notifications.js announces this way rather than
   importing render-favorites.js/render-notifications.js directly — same
   reasoning as the two subscriptions above. */
on("favorites:notifications-changed", () => {
  renderNotifications();
  renderFavorites();
});

/* ── Resize: realign toggle thumbs, resize maps, redraw charts ── */
let resizeTimer = null;
window.addEventListener(
  "resize",
  () => {
    $$(".seg-toggle").forEach(positionThumb);
    /* crossing the 820px breakpoint changes whether the layer row can even
       scroll — the switcher's own scroll listener never fires on its own */
    updateMapLayerFades();
    /* charts are drawn at their container's size — redraw after resizing */
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      /* the map must re-measure its container after responsive layout changes */
      resizeMaps();
      if (!state.wx) return;
      renderChart();
      renderForecastPage();
    }, 200);
  },
  { passive: true },
);

/* ── Initial state ── */
$$("[data-flag]").forEach((el) => {
  el.innerHTML = flagHtml(el.dataset.flag, "", state.lang);
});
$$("[data-wicon]").forEach((el) => {
  el.innerHTML = weatherIcon(el.dataset.wicon, 1);
});
$$("[data-layer-icon]").forEach((el) => {
  el.innerHTML = MAP_LAYER_ICONS[el.dataset.layerIcon] || "";
});
applyTheme();
syncThemeNav();
/* the About page's provider list is drawn from data/attributions.js; its blurbs
   are translated by the call just below */
renderDataSources();
applyStaticI18n();
syncSegToggle($("#modeToggle"), "mode", state.mode);
syncSegToggle($("#modeToggleSide"), "mode", state.mode);
updateSettingsUI();
$("#langCode").textContent = state.lang.toUpperCase();
$$("#langMenu button").forEach((b) =>
  b.setAttribute("aria-checked", b.dataset.lang === state.lang ? "true" : "false"),
);
syncLangBtnLabel(); /* applyStaticI18n() above set the static fallback; name the actual language */
renderExplore();
renderFavorites();
renderNotifications();

/* Re-resolve stored locations against the current dataset (old saves may lack new fields) */
const freshen = (loc) =>
  loc && (LOCATIONS.find((l) => l.id === loc.id || isSamePlace(l, loc)) || loc);
state.favorites = state.favorites.map(freshen);
/* One batched check at boot, then features/favorites-notifications.js's own
   poll (bound below) keeps it current while the tab stays open. */
loadFavoritesAlerts();
bindFavoritesNotificationsRefresh();
/* re-sanitized on read, so an older or hand-edited store can never
   reintroduce a shape the current privacy rules would refuse to write */
state.recents = loadRecents();
renderRecentLocations();

/* Same discipline as recents: re-sanitized on read, so an older or
   hand-edited store can never reintroduce a shape the current rules refuse.
   The table itself is rendered lazily when the Favorites view opens. */
state.comparison = loadComparisonIds();

const savedLocation = getJSON(KEYS.lastLocation, null);
// Migrate old saved device fixes out of the automatic home-location restore.
if (isDeviceLocation(savedLocation)) setJSON(KEYS.lastLocation, null);
const startLoc = isDeviceLocation(savedLocation) ? null : freshen(savedLocation);
const fallbackLoc = startLoc || LOCATIONS.find((l) => l.id === DEFAULT_LOCATION_ID);

/* URL first: a shared or bookmarked link names the place to open, so loading
   the previous session's location as well would fetch weather for somewhere
   the visitor is not being shown. Without a selection in the URL this is just
   the ordinary startup path. */
initUrlSync();
if (urlHasSelection()) {
  restoreInitialUrlState().then(() => {
    if (!state.loc) selectLocation(fallbackLoc); /* the URL coordinate failed to resolve */
  });
} else {
  selectLocation(fallbackLoc);
  restoreInitialUrlState();
}

$("#geoRetryBtn").addEventListener("click", () => locateMe());
initGeo();
loadPopular();

/* Offline support. Registration is a no-op outside a production build (see
   services/offline.js) — the status pill below is wired unconditionally,
   because losing connectivity must be visible whether or not a worker is
   caching anything. */
registerServiceWorker();
bindOfflineStatus((offline) => {
  updateHeroLiveStatus();
  if (!offline) loadFavoritesAlerts();
});
updateHeroLiveStatus();

/* Refresh "updated x min ago" line periodically */
setInterval(() => {
  if (state.wx && state.view === "home") renderHero();
}, 60000);

/* Keep the hero clock ticking (needed for the optional seconds display;
   harmless single-text-node overhead the rest of the time) without waiting
   on the minute-granularity refresh above. */
setInterval(() => {
  if (state.wx && state.view === "home") updateHeroClock();
}, 1000);

async function handlePrivacyAction(action, trigger) {
  if (action === "location") showToast(t("locMsg"));
  else if (action === "recents") await clearRecentSearches(trigger);
  else if (action === "privacy") switchView("privacy");
  else if (action === "cache") {
    const accepted = await confirmAction({
      title: t("priv3T"),
      message: t("resetConfirm"),
      confirmLabel: t("resetAction"),
      cancelLabel: t("cancelAction"),
      trigger,
      danger: true,
    });
    if (!accepted) return;
    clearAll();
    /* stored preferences are only half of it — the service worker holds
       cached shell/weather/photo responses too, and "reset" must mean both */
    clearOfflineCaches();
    showToast(t("cacheCleared"));
    setTimeout(() => location.reload(), 900);
  } else if (action === "export") {
    const data = {
      exportedAt: new Date().toISOString(),
      settings: {
        lang: state.lang,
        mode: state.mode,
        unitTemp: state.unitTemp,
        unitWind: state.unitWind,
        theme: state.theme,
      },
      favorites: state.favorites,
      lastLocation: state.loc,
      /* the export mirrors what is actually stored: an opted-out visitor has
         no recent searches, and the export says so rather than omitting it */
      recentSearches: state.saveRecents ? state.recents : [],
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    a.download = "weathersphere-data.json";
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(t("dataExported"));
  }
}
