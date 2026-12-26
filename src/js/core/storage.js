/* Safe localStorage helpers — every read is guarded so a corrupted or
   tampered value (partial write, extension interference, manual edit) can
   never crash app startup. All the app's storage keys are named here. */

export const KEYS = {
  lang: "ws_lang",
  mode: "ws_mode",
  unitTemp: "ws_unit_t",
  unitWind: "ws_unit_w",
  /* Pressure/precipitation/visibility each get their own setting — unlike
     distance and precipitation's old behavior, these never followed the
     temperature unit and start from their own metric default. */
  unitPressure: "ws_unit_p",
  unitPrecip: "ws_unit_pr",
  unitVisibility: "ws_unit_v",
  legacyUnits: "ws_units", // old combined key, read-only, never written by current code
  theme: "ws_theme",
  clockFormat: "ws_clock_fmt",
  clockSeconds: "ws_clock_sec",
  /* Weather animations (rain/wind on the map, snow/storm/ocean on the hero):
     stored only as an explicit "0"; absent means the default, on. */
  animations: "ws_anim",
  favorites: "ws_favs",
  /* Persisted official-alert notifications for favorites (phase 1 — in-app
     only). Stores normalized records, never raw provider payloads or map
     geometry. See features/favorites-notifications.js. */
  favNotifications: "ws_fav_notifs",
  lastLocation: "ws_lastLoc",
  geo: "ws_geo", // legacy device fix: cleared on startup, never written with coordinates
  /* Recent searches are opt-IN: the flag key is absent for a new visitor,
     which reads as "off" everywhere (see features/recent-locations.js). */
  recents: "ws_recents",
  recentsOptIn: "ws_recents_on",
  /* Which saved places the visitor has picked for side-by-side comparison —
     ids only, resolved back to locations from favorites (see
     features/comparison.js), so no place data is duplicated here. */
  comparison: "ws_compare",
};

export function getStr(key, fallback = null) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

export function setStr(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode, quota) — the app still works, just doesn't persist */
  }
}

export function getJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function setJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable — ignore, nothing else can be done client-side */
  }
}

export function clearAll() {
  try {
    localStorage.clear();
  } catch {
    /* ignore */
  }
}
