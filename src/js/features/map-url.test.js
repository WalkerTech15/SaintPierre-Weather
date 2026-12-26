import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const initial = {
  view: "map",
  sel: { lat: 43.2333, lon: 0.0782 },
  center: { lat: 43.2333, lon: 0.0782 },
  zoom: 10,
  layer: "rain",
  offset: 3,
  panel: true,
};

let url;
let history;
let location;
let notify;
let handlers;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  const { buildAppUrl } = await import("../core/url-state.js");
  location = { hash: buildAppUrl(initial) };
  history = {
    replaceState: vi.fn((_state, _title, hash) => (location.hash = hash)),
    pushState: vi.fn((_state, _title, hash) => (location.hash = hash)),
  };
  handlers = new Map();
  vi.stubGlobal("window", {
    location,
    history,
    addEventListener: (event, handler) => handlers.set(event, handler),
    removeEventListener: (event) => handlers.delete(event),
  });
  url = await import("./map-url.js");
  notify = vi.fn();
  url.onUrlChange(notify);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("camera writes and semantic history", () => {
  it("preserves the prior layer while a new layer loads, then pushes the new one", () => {
    const next = { ...initial, layer: "wind", center: { lat: 45, lon: 5 } };
    url.writeUrlState(next, { replace: true, debounceMs: 400 });
    vi.advanceTimersByTime(400);
    expect(url.readUrlState()).toMatchObject({ layer: "rain", offset: 3, center: next.center });
    url.writeUrlState(next);
    expect(history.pushState).toHaveBeenCalledOnce();
    expect(url.readUrlState().layer).toBe("wind");
  });

  it("does not preserve prior coordinates when the current snapshot withholds them", () => {
    url.writeUrlState(
      { ...initial, sel: null, center: null, zoom: null },
      { replace: true, debounceMs: 400 },
    );
    vi.advanceTimersByTime(400);
    expect(url.readUrlState()).toMatchObject({ sel: null, center: null, zoom: null });
  });

  it("does not overwrite a manually edited hash before its change event", () => {
    const edited = "#/map?c=10,20&z=4";
    location.hash = edited;
    url.writeUrlState({ ...initial, layer: "wind" });
    expect(location.hash).toBe(edited);
    expect(history.pushState).not.toHaveBeenCalled();
    handlers.get("hashchange")();
    expect(notify).toHaveBeenCalledOnce();
    expect(notify.mock.calls[0][0].center).toEqual({ lat: 10, lon: 20 });
  });

  it("does not overwrite a Back destination with an earlier queued camera write", () => {
    url.writeUrlState(
      { ...initial, center: { lat: 45, lon: 5 } },
      { replace: true, debounceMs: 400 },
    );
    location.hash = "#/map?layer=satellite";
    vi.advanceTimersByTime(400);
    expect(location.hash).toBe("#/map?layer=satellite");
    handlers.get("popstate")();
    handlers.get("hashchange")();
    expect(notify).toHaveBeenCalledOnce();
  });
});
