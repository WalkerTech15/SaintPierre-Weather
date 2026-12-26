/* Live weather for the Map page's "popular places" list, fetched in one
   batched call. Failure preserves the place but never invents readings. */
import { fetchCurrentBatch } from "../weather/weather-provider.js";
import { toPopularWeather } from "../weather/weather-normalizer.js";

/** @returns {Promise<Array<{loc: object, temp: number|null, code: number|null, isDay: number|null}>>} */
export async function loadPopularWeather(locs) {
  try {
    const snapshots = await fetchCurrentBatch(locs, "popular");
    return locs.map((loc, i) => ({ loc, ...toPopularWeather(snapshots[i]) }));
  } catch {
    return locs.map((loc) => ({ loc, temp: null, code: null, isDay: null }));
  }
}
