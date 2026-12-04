/* Location search: instant curated matches, then debounced (300ms) MapTiler
   global autocomplete with request cancellation, keyboard navigation, and a
   keyless Open-Meteo fallback if MapTiler is unavailable.

   Focusing the field with nothing typed opens a short menu of where you might
   want to go (recent searches, favourites, popular places — see
   search-suggestions.js), so the field doubles as a command menu. While a
   remote lookup is in flight, and if every lookup fails, a status line under
   the list says so and offers a retry, instead of the panel silently staying
   shut or showing stale rows. */
import { state } from "../core/state.js";
import { $, $$, esc } from "../core/dom.js";
import { t } from "../core/i18n.js";
import { findLocations, LOCATIONS, normalize } from "../data/locations.js";
import { maptilerGeocode, geocode } from "../services/geocoding-api.js";
import {
  locVisual,
  gradBg,
  hydrateLocPhoto,
  isSearchThumbEligible,
} from "../services/photo-api.js";
import {
  locName,
  locRegion,
  locCountry,
  locKindLabel,
  flagsHtml,
  localText,
} from "../core/location.js";
import { selectLocation } from "./location.js";
import { geoState } from "./geolocation.js";
import { recentToLocation } from "./recent-locations.js";
import { buildSuggestions } from "./search-suggestions.js";
import {
  rankSearchResults,
  rankingContext,
  mergeSearchResults,
  isSamePlace,
} from "./search-ranking.js";
import { switchView } from "../ui/navigation.js";

let searchIndex = -1;
let searchResults = [];
let geoTimer = null;
let searchAbort = null; // cancels the in-flight geocoding request when the query changes

/* How many places one query can list, and how many show before "More results".
   Five rows fit the panel without scrolling on a phone; the rest are one
   keystroke away rather than hidden. */
const MAX_RESULTS = 8;
const VISIBLE_RESULTS = 5;
let showAll = false;

/* Curated hits (rich landmarks, a reviewed photo) and the provider's own
   results as one list: a place both know about shows once, while genuine
   same-name places (Paris in France, Texas and Ontario) stay separate. */
function rankedResults(query, curated, remote = []) {
  const context = rankingContext({
    /* only a fix the visitor already gave — search never asks for one */
    userPoint:
      geoState.status === "success" && geoState.loc
        ? { lat: geoState.loc.lat, lon: geoState.loc.lon }
        : null,
    favorites: state.favorites,
    recents: state.saveRecents ? state.recents : [],
  });
  const ranked = rankSearchResults(query, mergeSearchResults(curated, remote), context);
  return { ...ranked, results: ranked.results.slice(0, MAX_RESULTS) };
}

function openSearchPanel() {
  $("#searchPanel").hidden = false;
  $("#searchInput").setAttribute("aria-expanded", "true");
}
function closeSearchPanel() {
  clearTimeout(geoTimer);
  searchAbort?.abort();
  searchAbort = null;
  $("#searchPanel").hidden = true;
  $("#searchInput").setAttribute("aria-expanded", "false");
  $("#searchInput").removeAttribute("aria-activedescendant");
  searchIndex = -1;
  cancelThumbHydration(); /* nothing left on screen for a debounced fetch to land on */
  setStatus("");
  announce("");
}

/* The status line under the list: "" clears it, "loading" is a lookup in
   flight, "error" is every lookup failed with nothing to show, "partial" is
   the online lookups failed but built-in places are still listed, and
   "ambiguous" is several places sharing the typed name with nothing to tell
   them apart — the list stays open and the visitor chooses. */
function setStatus(kind) {
  const el = $("#searchStatus");
  if (!kind) {
    el.replaceChildren();
    return;
  }
  const text = document.createElement("span");
  if (kind === "ambiguous") {
    text.textContent = t("searchAmbiguous");
    el.replaceChildren(text);
    return;
  }
  if (kind === "loading") {
    const spinner = document.createElement("span");
    spinner.className = "map-panel-spinner";
    spinner.setAttribute("aria-hidden", "true");
    text.textContent = t("searchSearching");
    el.replaceChildren(spinner, text);
    return;
  }
  text.textContent = t(kind === "partial" ? "searchErrorPartial" : "searchError");
  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "notice-action search-retry";
  retry.textContent = t("searchRetry");
  el.replaceChildren(text, retry);
}

/* The listbox announces an option as it is arrowed to, but nothing says the
   list itself changed. A separate, visually hidden live region says how many
   suggestions there are (or that there are none). */
function announce(message) {
  const el = $("#searchAnnounce");
  if (el) el.textContent = message;
}

/* ── Small-phone search (≤520px, see components/forms.css) ──
   Reuses this exact #searchWrap/#searchInput/#searchResults — opening just
   repositions the same combobox as a full-width overlay instead of building
   a second, independent search UI. */
function isMobileSearchOpen() {
  return $("#searchWrap").classList.contains("is-mobile-open");
}
function openMobileSearch() {
  $("#searchWrap").classList.add("is-mobile-open");
  $("#mobileSearchBtn")?.setAttribute("aria-expanded", "true");
  $("#searchInput").focus();
}

/* Every action that means "start searching" goes through this function.
   On small phones the input is hidden until the mobile overlay opens, while
   larger layouts can focus the always-visible inline input directly. */
export function focusSearch() {
  if (window.matchMedia("(max-width: 520px)").matches) openMobileSearch();
  else $("#searchInput").focus();
}

export function closeMobileSearch({ focusTrigger = false } = {}) {
  closeSearchPanel(); /* always: the desktop dropdown can be open with no mobile overlay involved */
  const wasOpen = isMobileSearchOpen();
  if (wasOpen) {
    $("#searchWrap").classList.remove("is-mobile-open");
    $("#mobileSearchBtn")?.setAttribute("aria-expanded", "false");
  }
  /* only steal focus for a close this function actually performed — callers
     share this Escape path with the sidebar/language/theme menus, and the
     button being visible at this width doesn't mean IT was what was open */
  if (focusTrigger && wasOpen) $("#mobileSearchBtn")?.focus();
}

/* The compact visual next to a result: a plain glyph for most rows, or — for
   a kind the photo pipeline actually covers (see SEARCH_THUMB_KINDS) — the
   same `.loc-photo` skeleton the hero/Favorites/Explore cards use, so a real
   thumbnail can fade in over it later without ever shifting the row's
   layout. Still aria-hidden: the row's accessible name comes from the text
   beside it (si-name/si-sub/si-kind), exactly as before this photo was
   possible — a picture appearing asynchronously must never change what a
   screen reader has already announced for this option. */
function optionVisualHtml(loc) {
  if (!isSearchThumbEligible(loc))
    return `<span class="si-visual" aria-hidden="true">${locVisual(loc)}</span>`;
  return `<span class="si-visual loc-photo loading" style="${gradBg(loc)}" aria-hidden="true">
      <span class="loc-photo-fallback">${locVisual(loc)}</span>
    </span>`;
}

function locationSubtitle(loc) {
  if (loc.kind === "country") return locRegion(loc);
  return (
    [locRegion(loc), locCountry(loc)].filter(Boolean).join(", ") +
    (loc.landmark ? ` · ${localText(loc.landmark)}` : "")
  );
}

function searchSubtitles(results) {
  const bases = results.map(locationSubtitle);
  const labelKey = (loc, text) => normalize(`${locName(loc)}|${text}|${locKindLabel(loc)}`);
  const count = (labels) => {
    const matches = new Map();
    results.forEach((loc, i) => {
      const key = labelKey(loc, labels[i]);
      matches.set(key, (matches.get(key) || 0) + 1);
    });
    return matches;
  };
  const repeats = count(bases);
  const labels = bases.map((base, i) => {
    const loc = results[i];
    if (repeats.get(labelKey(loc, base)) < 2) return base;
    const seen = new Set([locName(loc), locRegion(loc), locCountry(loc)].map(normalize));
    const details = [localText(loc.department), localText(loc.municipality), loc.postalCode]
      .filter(Boolean)
      .filter((text) => {
        const key = normalize(text);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    return [...details, base].filter(Boolean).join(" · ");
  });
  const remaining = count(labels);
  return labels.map((label, i) => {
    const loc = results[i];
    if (
      remaining.get(labelKey(loc, label)) < 2 ||
      !Number.isFinite(loc.lat) ||
      !Number.isFinite(loc.lon)
    )
      return label;
    return [label, `${loc.lat.toFixed(5)}°, ${loc.lon.toFixed(5)}°`].filter(Boolean).join(" · ");
  });
}

function optionHtml(loc, i, subtitle = locationSubtitle(loc)) {
  return `
    <li role="option" id="sr-${i}" aria-selected="${i === searchIndex}">
      <span class="search-item" data-i="${i}">
        ${optionVisualHtml(loc)}
        <span>
          <span class="si-name">${esc(locName(loc))} ${loc.kind !== "country" ? flagsHtml(loc, "small") : ""}</span><br>
          <span class="si-sub">${esc(subtitle)}</span>
        </span>
        <span class="si-kind">${locKindLabel(loc)}</span>
      </span>
    </li>`;
}

/* The "More results" row: the last option, reachable by arrow key like any
   other, or activated by tapping the option. */
function moreHtml(i, hidden) {
  const label = esc(t("searchMore").replace("{n}", hidden));
  return `
    <li role="option" id="sr-${i}" aria-selected="${i === searchIndex}">
      <span class="search-item search-more" data-i="${i}">
        <span class="si-name">${label}</span>
      </span>
    </li>`;
}

function bindOptionClicks(ul) {
  $$(".search-item", ul).forEach((btn) => {
    /* keeps focus in the input, so the arrow keys still work after a tap on
       "More results" (an option that picks a place closes the panel anyway) */
    btn.addEventListener("mousedown", (event) => event.preventDefault());
    btn.addEventListener("click", () => pickSearchResult(+btn.dataset.i));
  });
}

const optionCount = () => $$("#searchResults [role=option]").length;

/* Thumbnail hydration: debounced and generation-guarded, entirely separate
   from search-ranking.js's own network cancellation (searchAbort/geoTimer) —
   this guards the PHOTO lookups the rows themselves kick off, not the
   geocoding request that produced the rows.

   `thumbGen` is bumped on every repaint; a row's own hydrateLocPhoto call
   captures it and is told it is stale the moment a NEWER repaint happens,
   independent of the app-wide photoToken (the currently selected place's own
   hero photo) — a search row and the hero never race each other, only a
   search row and a later search row. The lookups themselves are cheap to
   start and stop this way because they share hydrateLocPhoto/fetchBestPhoto's
   own PHOTO_CACHE/CANDIDATE_CACHE/WIKIMEDIA_CACHE: a row for a place already
   looked up (by an earlier query, or by the currently selected hero) resolves
   from cache instantly, with no new request at all. */
let thumbTimer = null;
let thumbGen = 0;
const THUMB_DEBOUNCE_MS = 250;
/* 36–40px source is enough for every hit; a 4x-larger Pexels/Commons
   original would cost real bytes for a thumbnail this small. */
const THUMB_SIZES = "40px";

function cancelThumbHydration() {
  clearTimeout(thumbTimer);
  thumbGen++; // orphans any row hydration already past its debounce
}

function scheduleThumbHydration() {
  clearTimeout(thumbTimer);
  const gen = ++thumbGen;
  thumbTimer = setTimeout(() => hydrateVisibleThumbs(gen), THUMB_DEBOUNCE_MS);
}

function hydrateVisibleThumbs(gen) {
  if (gen !== thumbGen) return; /* superseded before the debounce even fired */
  $$("#searchResults .search-item[data-i]").forEach((btn) => {
    const loc = searchResults[Number(btn.dataset.i)];
    const el = btn.querySelector(".si-visual.loc-photo");
    if (!loc || !el) return; /* "More results" row, or an ineligible kind */
    hydrateLocPhoto(el, loc, {
      isStale: () => gen !== thumbGen,
      decorative: true /* aria-hidden container — see optionVisualHtml */,
      noCredit: true /* a <button> row can't hold the credit's <a> */,
      excludeGeneric: true /* no room here to disclose "not verified" */,
      sizes: THUMB_SIZES,
    });
  });
}

/* Rows for the typed query: the best few, then "More results" while any are
   hidden. `active` is the row to highlight — the clear best answer, or none. */
function paintResults(active = -1) {
  searchIndex = active;
  const shown = showAll ? searchResults : searchResults.slice(0, VISIBLE_RESULTS);
  const hidden = searchResults.length - shown.length;
  const ul = $("#searchResults");
  const labels = searchSubtitles(searchResults);
  ul.innerHTML =
    shown.map((loc, i) => optionHtml(loc, i, labels[i])).join("") +
    (hidden ? moreHtml(shown.length, hidden) : "");
  bindOptionClicks(ul);
  scheduleThumbHydration();
  announce(t("searchCount").replace("{n}", shown.length));
  const input = $("#searchInput");
  if (active >= 0) input.setAttribute("aria-activedescendant", `sr-${active}`);
  else input.removeAttribute("aria-activedescendant"); /* it pointed into the list just replaced */
}

function renderSearchResults(ranked) {
  searchResults = ranked.results;
  const ul = $("#searchResults");
  if (!searchResults.length) {
    searchIndex = -1;
    $("#searchInput").removeAttribute("aria-activedescendant");
    ul.innerHTML = `<li class="search-empty" role="presentation">${t("searchNoResult")}</li>`;
    cancelThumbHydration(); /* nothing left on screen for a debounced fetch to land on */
    announce(t("searchNoResult"));
    openSearchPanel();
    return;
  }
  /* Only a clearly best answer is highlighted — that highlight is exactly what
     Enter will pick. With several equally likely places nothing is chosen for
     the visitor: the list says so and waits. */
  paintResults(ranked.best ? 0 : -1);
  if (ranked.ambiguous) setStatus("ambiguous");
  openSearchPanel();
}

/* Enter with several equally likely places and nothing arrowed to: no guess,
   just a reason. */
function askToChoose() {
  setStatus("ambiguous");
  announce(t("searchAmbiguous"));
  openSearchPanel();
}

/* "More results" pressed: everything, with the first newly listed row active. */
function showAllResults() {
  const revealed = Math.min(VISIBLE_RESULTS, searchResults.length);
  showAll = true;
  paintResults(revealed);
  highlightSearch();
}

/* The "popular" list is its own short, mixed one — cities, a region and a
   country — rather than the Explore carousel's order, which opens with five
   US/Canadian places and never reaches a country. Curated data has no oceans
   or seas; those are found by typing (MapTiler) or by tapping the map. */
const POPULAR_IDS = ["paris", "tokyo", "newyork", "texas", "france"];

const SUGGESTION_LABELS = {
  recent: "searchRecent",
  favorites: "searchFavorites",
  popular: "searchPopular",
};

/* Nothing typed: offer somewhere to go. Recents are opt-in and stored in a
   minimal shape, so they are expanded back into full locations here; a stored
   entry that no longer expands is dropped rather than shown broken. */
function showSuggestions() {
  const sections = buildSuggestions({
    recents: state.saveRecents ? state.recents.map(recentToLocation).filter(Boolean) : [],
    favorites: state.favorites,
    popular: POPULAR_IDS.map((id) => LOCATIONS.find((loc) => loc.id === id)).filter(Boolean),
  });
  if (!sections.length) {
    closeSearchPanel();
    return;
  }
  searchResults = sections.flatMap((section) => section.items);
  searchIndex = -1;
  $("#searchInput").removeAttribute("aria-activedescendant");
  const labels = searchSubtitles(searchResults);
  let n = 0;
  /* a group inside the listbox, so a screen reader hears "Recent, group"
     before the options it holds, and the options keep one running index for
     the arrow keys */
  $("#searchResults").innerHTML = sections
    .map(
      (section) => `
    <li role="presentation" class="search-group">
      <ul role="group" aria-labelledby="sg-${section.id}">
        <li role="presentation" class="search-group-label" id="sg-${section.id}">${t(SUGGESTION_LABELS[section.id])}</li>
        ${section.items.map((loc) => optionHtml(loc, n, labels[n++])).join("")}
      </ul>
    </li>`,
    )
    .join("");
  bindOptionClicks($("#searchResults"));
  scheduleThumbHydration();
  setStatus("");
  announce(t("searchCount").replace("{n}", searchResults.length));
  openSearchPanel();
}

function pickSearchResult(i) {
  /* the "More results" row sits one past the places it hides */
  if (!showAll && i === VISIBLE_RESULTS && searchResults.length > VISIBLE_RESULTS) {
    showAllResults();
    return;
  }
  const result = searchResults[i];
  if (!result) return;
  /* MapTiler can return its own copy of a curated city when the query includes
     a region or country. Keep the reviewed location record so its verified
     landmark image and metadata survive selection. */
  const loc = LOCATIONS.find((curated) => isSamePlace(curated, result)) || result;
  /* full place name in the input so the chosen result is unambiguous */
  $("#searchInput").value =
    loc.fullName || [locName(loc), locRegion(loc), locCountry(loc)].filter(Boolean).join(", ");
  closeMobileSearch({ focusTrigger: true });
  selectLocation(loc); /* fitBounds/flyTo + marker/popup + weather handled downstream */
  switchView("home");
}

/* Autocomplete: instant curated hits, then debounced (300 ms) MapTiler global
   search. Stale requests are aborted; results are guarded against out-of-order
   arrival by re-checking the input value before rendering. */
function onSearchInput() {
  const q = $("#searchInput").value.trim();
  clearTimeout(geoTimer);
  if (searchAbort) {
    searchAbort.abort();
    searchAbort = null;
  }
  showAll = false; /* a new query starts from its best few again */
  if (!q) {
    /* cleared the field: back to the where-to-next menu rather than a shut panel */
    setStatus("");
    showSuggestions();
    return;
  }

  const curated = findLocations(q, state.lang);
  if (curated.length) renderSearchResults(rankedResults(q, curated));
  else {
    /* Whatever is on screen belongs to an earlier query — the empty-field
       suggestions, or the previous keystroke's results. Leaving it under a
       query it doesn't match is how a stray Enter picks the wrong place. */
    searchResults = [];
    $("#searchResults").replaceChildren();
    searchIndex = -1;
    $("#searchInput").removeAttribute("aria-activedescendant");
    cancelThumbHydration(); /* nothing left on screen for a debounced fetch to land on */
  }
  if (q.length < 2) {
    setStatus("");
    if (!curated.length) closeSearchPanel();
    return;
  }
  /* from the first real keystroke, not after the debounce: the panel says it is
     working instead of sitting shut until the network answers */
  openSearchPanel();
  setStatus("loading");

  geoTimer = setTimeout(async () => {
    const controller = new AbortController();
    searchAbort = controller;
    const signal = controller.signal;
    const isCurrent = () => !signal.aborted && $("#searchInput").value.trim() === q;
    try {
      const remote = await maptilerGeocode(q, signal);
      if (!isCurrent()) return; /* stale */
      setStatus("");
      renderSearchResults(rankedResults(q, curated, remote)); /* empty list → "no result" */
    } catch (e) {
      if (e.name === "AbortError" || signal.aborted) return;
      /* MapTiler unreachable/misconfigured → keyless Open-Meteo fallback */
      try {
        const geo = await geocode(q);
        if (!isCurrent()) return;
        setStatus("");
        renderSearchResults(rankedResults(q, curated, geo));
      } catch {
        if (!isCurrent()) return;
        /* Both lookups failed. With built-in matches on screen they stay and
           the status explains the gap; with none, the panel says the search
           itself is unavailable — which is not the same as "no place matches". */
        if (curated.length) setStatus("partial");
        else {
          searchResults = [];
          $("#searchResults").replaceChildren();
          cancelThumbHydration(); /* nothing left on screen for a debounced fetch to land on */
          announce(t("searchError"));
          setStatus("error");
        }
      }
    } finally {
      if (searchAbort === controller) searchAbort = null;
    }
  }, 300);
}

function onSearchKey(e) {
  const max = optionCount() - 1;
  if ($("#searchPanel").hidden && !isMobileSearchOpen()) return;
  if (e.key === "ArrowDown") {
    e.preventDefault();
    searchIndex = Math.min(max, searchIndex + 1);
    highlightSearch();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    searchIndex = max < 0 ? -1 : Math.max(0, searchIndex - 1);
    highlightSearch();
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (searchIndex >= 0) pickSearchResult(searchIndex);
    /* Nothing highlighted. With nothing typed the menu is a menu, not an
       answer, so Enter can't select the first recent by accident. With a query
       the best result was already highlighted when it was clear — so what is
       left here is several equally likely places, and Enter asks instead of
       guessing. */
    else if ($("#searchInput").value.trim() && searchResults.length) askToChoose();
  } else if (e.key === "Escape") {
    /* on mobile this moves focus to #mobileSearchBtn; on desktop that
       button is display:none and can't receive focus, so blur() below
       still runs and matches the previous desktop-only behaviour */
    closeMobileSearch({ focusTrigger: true });
    $("#searchInput").blur();
  }
}

function highlightSearch() {
  $$("#searchResults [role=option]").forEach((li, i) =>
    li.setAttribute("aria-selected", i === searchIndex),
  );
  const active = $(`#sr-${searchIndex} .search-item`);
  if (active) active.scrollIntoView({ block: "nearest" });
  if (active) $("#searchInput").setAttribute("aria-activedescendant", `sr-${searchIndex}`);
  else $("#searchInput").removeAttribute("aria-activedescendant");
}

export function bindSearchEvents() {
  const input = $("#searchInput");
  input.addEventListener("input", onSearchInput);
  input.addEventListener("keydown", onSearchKey);
  input.addEventListener("focus", () => {
    if (input.value.trim()) onSearchInput();
    else showSuggestions();
  });
  /* one delegated listener: the status line is rewritten on every state */
  $("#searchStatus").addEventListener("click", (event) => {
    if (event.target.closest(".search-retry")) onSearchInput();
  });
  $("#favAddBtn").addEventListener("click", focusSearch);
  $("#mobileSearchBtn")?.addEventListener("click", () => {
    if (isMobileSearchOpen()) closeMobileSearch();
    else openMobileSearch();
  });
}
