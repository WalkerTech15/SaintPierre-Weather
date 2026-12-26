/* "My location" sidebar widget (real browser geolocation).
   States: idle (never asked) → locating → success | denied | unavailable.
   Permission is only requested on an explicit user action, except when the
   Permissions API says it was already granted. Last fix cached 30 min. */
import { state } from "../core/state.js";
import { $ } from "../core/dom.js";
import { t } from "../core/i18n.js";
import { getJSON, setJSON, KEYS } from "../core/storage.js";
import { GEO_FIX_TTL_MS } from "../core/config.js";
import { coordLocation } from "../core/coord-location.js";
import { fmtTemp, tempUnit } from "../core/units.js";
import { weatherIcon } from "../data/icons.js";
import { wmo, wxDesc } from "../data/weather-codes.js";
import { fetchForecast } from "../weather/weather-provider.js";
import { reverseGeocode } from "../services/geocoding-api.js";
import { showUserLocation } from "./map.js";
import { locName, locRegion, locCountry } from "../core/location.js";
import { selectLocation } from "./location.js";
import { switchView } from "../ui/navigation.js";

export let geoState = { status: "idle", loc: null, wx: null };
let locateRequestId = 0;

/* The "geo-me-<lat>,<lon>" id prefix is load-bearing in two places: favorites
   match by id alone (so a second fix must not overwrite the first), and
   features/recent-locations.js refuses to store anything carrying it, which is
   what keeps device-position history out of the recent-searches list. */
function geoLocFrom(lat, lon, info) {
  return coordLocation(lat, lon, info, { idPrefix: "geo-me" });
}

export async function applyGeoSuccess(lat, lon, info, opts = {}) {
  const { persist = false, acc = null, recenter = false } = opts;
  const loc = geoLocFrom(lat, lon, info);
  geoState = { status: "success", loc, wx: null };
  renderSidePos();
  if (persist) setJSON(KEYS.geo, { lat, lon, acc, ...info, at: Date.now() });
  if (acc != null) showUserLocation(lat, lon, acc); /* Google-style blue dot + accuracy ring */
  if (recenter) {
    await selectLocation(loc); /* move map, marker/popup, weather, hero — no pin blink */
    geoState.wx = state.isDemo
      ? null
      : state.wx; /* never present sample readings as local weather */
    geoState.wxUnavailable = state.isDemo;
  } else {
    try {
      geoState.wx = await fetchForecast(loc);
    } catch {
      geoState.wxUnavailable = true;
    }
  }
  renderSidePos();
}

/* recenter=true (explicit tap): move the map to the fix. recenter=false
   (silent restore of a granted/cached fix on load): only fill the card + dot. */
function positionOptions(precise) {
  return precise
    ? { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    : { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 };
}

export function locateMe(recenter = true) {
  if (geoState.status === "locating") return;
  if (!("geolocation" in navigator)) {
    geoState = { status: "unsupported", loc: null, wx: null };
    renderSidePos();
    return;
  }
  const requestId = ++locateRequestId;
  geoState = { status: "locating", loc: null, wx: null };
  renderSidePos();
  const requestPosition = (precise) =>
    new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, positionOptions(precise)),
    );

  const finish = async (pos) => {
    if (requestId !== locateRequestId) return;
    const { latitude: lat, longitude: lon, accuracy } = pos.coords;
    let info = {};
    try {
      info = await reverseGeocode(lat, lon);
    } catch {
      /* coords shown instead */
    }
    if (requestId === locateRequestId)
      await applyGeoSuccess(lat, lon, info, { persist: true, acc: accuracy, recenter });
  };

  requestPosition(true)
    .catch((err) => {
      /* A precise GPS fix can fail indoors. Retry once with a cached/network
         position, but never retry an explicit permission denial. */
      if (err.code === 1) throw err;
      return requestPosition(false);
    })
    .then(finish)
    .catch((err) => {
      if (requestId !== locateRequestId) return;
      /* 1 = denied, 2 = position unavailable, 3 = timeout */
      const status = err.code === 1 ? "denied" : err.code === 3 ? "timeout" : "unavailable";
      geoState = { status, loc: null, wx: null };
      renderSidePos();
    });
}

export async function initGeo() {
  // Check current permission before using a previously cached position.
  // Revoking permission must not silently trigger new requests for that fix.
  let perm = "prompt";
  try {
    perm = (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    /* Permissions API unavailable — treat as "prompt" */
  }
  const c = getJSON(KEYS.geo, null);
  const age = Date.now() - c?.at;
  if (
    perm === "granted" &&
    c &&
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lon) &&
    Math.abs(c.lat) <= 90 &&
    Math.abs(c.lon) <= 180 &&
    age >= 0 &&
    age < GEO_FIX_TTL_MS
  ) {
    applyGeoSuccess(c.lat, c.lon, c, { acc: c.acc });
    return;
  }
  if (c) setJSON(KEYS.geo, null);
  if (perm === "granted") locateMe(false); /* already allowed — refresh card, don't hijack view */
  else if (perm === "denied") {
    geoState.status = "denied";
    renderSidePos();
  } else renderSidePos(); /* idle: wait for an explicit tap */
}

export function renderSidePos() {
  const box = $("#sidePosBox");
  if (!box) return;
  box.hidden = false;
  const body = $("#sidePosBtn"),
    nameEl = $("#sidePosName"),
    wxEl = $("#sidePosWx");
  const retry = $("#geoRetryBtn");
  retry.disabled = geoState.status === "locating";
  const s = geoState.status;
  box.classList.remove("is-collapsed", "is-expanded");
  if (s === "success" && geoState.loc) {
    const loc = geoState.loc;
    nameEl.textContent = [locName(loc), locRegion(loc), locCountry(loc)].filter(Boolean).join(", ");
    wxEl.innerHTML = geoState.wx
      ? `${weatherIcon(wmo(geoState.wx.current.code).icon, geoState.wx.current.isDay)} <b>${fmtTemp(geoState.wx.current.temp)}${tempUnit()}</b> · ${wxDesc(geoState.wx.current.code, state.lang)}`
      : geoState.wxUnavailable
        ? t("favUnavailable")
        : "…";
    body.onclick = () => {
      selectLocation(loc);
      switchView("home");
    };
  } else if (s === "locating") {
    nameEl.innerHTML = `<span class="geo-spin" aria-hidden="true"></span> ${t("geoLocating")}`;
    wxEl.textContent = "";
    body.onclick = null;
  } else if (s === "denied" || s === "unavailable" || s === "timeout" || s === "unsupported") {
    /* collapsed by default so a denied fix doesn't dominate the sidebar on every
       page; click expands the hint, and the header refresh button still retries. */
    box.classList.add("is-collapsed");
    const msg = {
      denied: "geoDenied",
      unavailable: "geoUnavailable",
      timeout: "geoTimeout",
      unsupported: "geoUnsupported",
    }[s];
    nameEl.textContent = t(msg);
    wxEl.textContent = s === "unsupported" ? "" : t("geoRetryHint");
    body.onclick = s === "unsupported" ? null : () => box.classList.toggle("is-expanded");
  } else {
    /* idle */
    nameEl.textContent = t("geoUse");
    wxEl.textContent = "";
    body.onclick = () => locateMe();
  }
}
