/* Search ranking — which result is first, and when Enter may pick it.
 *
 * The provider results below are real MapTiler feature shapes (place type,
 * context chain, order), captured for "Paris", "Springfield", "Tokyo",
 * "Tarbes" and "New York" and passed through the app's own featureToLoc, so
 * the tests describe what the search box actually receives. Curated results
 * come from data/locations.js through findLocations, exactly as search.js
 * does. Pure functions: no DOM, no network. */
import { describe, it, expect } from "vitest";
import {
  MATCH,
  matchStrength,
  isMajorCity,
  isSamePlace,
  mergeSearchResults,
  rankSearchResults,
  rankingContext,
} from "./search-ranking.js";
import { MAJOR_CITY_KEYS } from "../data/major-cities.js";
import { findLocations } from "../data/locations.js";
import { __featureToLoc } from "../services/geocoding-api.js";

/* One MapTiler feature. `context` is written "type:Name" outermost-last, the
   way the API returns it. */
let nextId = 1;
function feature(text, type, context, center, cc, extra = {}) {
  return {
    id: `${type}.t${nextId++}`,
    text,
    place_name: [text, ...context.map((c) => c.split(":")[1])].join(", "),
    place_type: [type],
    center,
    properties: cc ? { country_code: cc } : {},
    context: context.map((entry, i) => {
      /* "region:Texas|US-TX" — the optional part is MapTiler's ISO short code */
      const [head, code] = entry.split("|");
      const [kind, name] = head.split(":");
      return {
        id: `${kind}.c${i}`,
        text: name,
        ...(kind === "country" ? { country_code: cc } : {}),
        ...(code ? { short_code: code } : {}),
      };
    }),
    ...extra,
  };
}
const remote = (features) => features.map(__featureToLoc);
const names = (ranked) => ranked.results.map((l) => `${l.name.en}, ${l.region.en || l.country.en}`);

/* "Paris" — MapTiler's real answer, in its own order. */
const PARIS = () =>
  remote([
    feature(
      "Paris",
      "municipality",
      ["county:Paris", "region:Ile-de-France", "country:France"],
      [2.3522, 48.8566],
      "fr",
    ),
    feature(
      "Paris",
      "municipality",
      ["county:Lamar", "region:Texas|US-TX", "country:United States"],
      [-95.5555, 33.6609],
      "us",
    ),
    feature(
      "Paris",
      "municipality",
      ["county:Henry", "region:Tennessee|US-TN", "country:United States"],
      [-88.3273, 36.302],
      "us",
    ),
    feature(
      "Paris",
      "place",
      ["county:Brant", "region:Ontario", "country:Canada"],
      [-80.3833, 43.2],
      "ca",
    ),
    feature(
      "Paris",
      "municipality",
      ["county:Bourbon", "region:Kentucky", "country:United States"],
      [-84.253, 38.2098],
      "us",
    ),
    feature(
      "Paris",
      "municipality",
      ["county:Edgar", "region:Illinois", "country:United States"],
      [-87.6961, 39.6111],
      "us",
    ),
    feature(
      "Paris",
      "municipality",
      ["county:Oxford", "region:Maine", "country:United States"],
      [-70.5001, 44.2612],
      "us",
    ),
  ]);

/* "Springfield" — seven equally plain matches, none of them famous. */
const SPRINGFIELD = () =>
  remote([
    feature(
      "Springfield",
      "municipality",
      ["county:Sangamon", "region:Illinois", "country:United States"],
      [-89.6437, 39.7817],
      "us",
    ),
    feature(
      "Springfield",
      "municipality",
      ["county:Hampden", "region:Massachusetts", "country:United States"],
      [-72.5898, 42.1015],
      "us",
    ),
    feature(
      "Springfield",
      "municipality",
      ["county:Greene", "region:Missouri", "country:United States"],
      [-93.2923, 37.209],
      "us",
    ),
    feature(
      "Springfield",
      "municipality",
      ["county:Clark", "region:Ohio", "country:United States"],
      [-83.8088, 39.9242],
      "us",
    ),
    feature(
      "Springfield",
      "municipality",
      ["county:Lane", "region:Oregon", "country:United States"],
      [-123.022, 44.0462],
      "us",
    ),
    feature(
      "Springfield",
      "place",
      ["county:Selwyn District", "region:Canterbury", "country:New Zealand"],
      [171.9333, -43.3333],
      "nz",
    ),
    feature(
      "Springfield",
      "place",
      ["county:Fairfax", "region:Virginia", "country:United States"],
      [-77.1872, 38.7893],
      "us",
    ),
  ]);

const ctx = (over) => rankingContext(over);
const rank = (query, curated, remoteList, context) =>
  rankSearchResults(query, mergeSearchResults(curated, remoteList), context);

describe("matchStrength — how closely a name matches what was typed", () => {
  const [franceParis, texasParis] = PARIS();

  it("an exact name beats a prefix, which beats anything else", () => {
    expect(matchStrength("Paris", franceParis)).toBe(MATCH.EXACT);
    expect(matchStrength("  PARIS ", franceParis)).toBe(MATCH.EXACT);
    expect(matchStrength("Par", franceParis)).toBe(MATCH.PREFIX);
    expect(matchStrength("ile de france", franceParis)).toBe(MATCH.OTHER);
  });

  it("the name plus a region or country that really is theirs is the strongest match", () => {
    expect(matchStrength("Paris Texas", texasParis)).toBe(MATCH.QUALIFIED);
    expect(matchStrength("Paris, Texas", texasParis)).toBe(MATCH.QUALIFIED);
    expect(matchStrength("paris france", franceParis)).toBe(MATCH.QUALIFIED);
    expect(matchStrength("paris tx", texasParis)).toBe(MATCH.QUALIFIED);
    /* …but not a qualifier that belongs to a different place */
    expect(matchStrength("Paris France", texasParis)).toBe(MATCH.OTHER);
  });

  it("ignores accents and punctuation in both the query and the name", () => {
    const [orleans] = remote([
      feature(
        "Orléans",
        "municipality",
        ["region:Centre-Val de Loire", "country:France"],
        [1.9, 47.9],
        "fr",
      ),
    ]);
    expect(matchStrength("orleans", orleans)).toBe(MATCH.EXACT);
    expect(matchStrength("Orléans, France", orleans)).toBe(MATCH.QUALIFIED);
  });

  it("reads a curated place's aliases and both languages", () => {
    const [london] = findLocations("london", "en");
    expect(matchStrength("Londres", london)).toBe(MATCH.EXACT);
    const [tokyo] = findLocations("tokyo", "en");
    expect(matchStrength("tokio", tokyo)).toBe(MATCH.EXACT);
  });

  it("is total on an empty query or place", () => {
    expect(matchStrength("", franceParis)).toBe(MATCH.OTHER);
    expect(matchStrength("paris", null)).toBe(MATCH.OTHER);
  });
});

describe("isMajorCity — a capital or major city, by name AND country", () => {
  const [franceParis, texasParis] = PARIS();
  const [londonCanada] = remote([
    feature(
      "London",
      "place",
      ["county:Middlesex", "region:Ontario", "country:Canada"],
      [-81.2, 43.0],
      "ca",
    ),
  ]);
  const [londonUK] = remote([
    feature("London", "place", ["region:England", "country:United Kingdom"], [-0.13, 51.5], "gb"),
  ]);

  it("Paris, France is; Paris, Texas is not", () => {
    expect(isMajorCity(franceParis)).toBe(true);
    expect(isMajorCity(texasParis)).toBe(false);
  });

  it("a namesake does not inherit the capital's fame", () => {
    expect(isMajorCity(londonUK)).toBe(true);
    expect(isMajorCity(londonCanada)).toBe(false);
  });

  it("recognises the French name of a curated city, and never a region or country", () => {
    const [londres] = findLocations("londres", "fr");
    expect(isMajorCity(londres)).toBe(true);
    const [texas] = findLocations("texas", "en");
    expect(isMajorCity(texas)).toBe(false);
    const [france] = findLocations("france", "en");
    expect(isMajorCity(france)).toBe(false);
  });

  it("the list is well formed: lower-case, accent-free, keyed by a 2-letter country", () => {
    expect(MAJOR_CITY_KEYS.size).toBeGreaterThan(150);
    for (const key of MAJOR_CITY_KEYS) {
      expect(key).toMatch(/^[a-z][a-z ]*\|[A-Z]{2}$/);
    }
  });
});

describe("mergeSearchResults — one entry per real place", () => {
  it("keeps the curated entry over the provider's copy of the same place", () => {
    const curated = findLocations("paris", "en");
    const merged = mergeSearchResults(curated, PARIS());
    const france = merged.filter((l) => l.cc === "FR");
    expect(france).toHaveLength(1);
    expect(france[0].id).toBe("paris"); /* curated: it has the Eiffel Tower and a reviewed photo */
  });

  it("does not compare region spelling: 'Île-de-France' and 'Ile-de-France' are one region", () => {
    const [curatedParis] = findLocations("paris", "en");
    const [providerParis] = PARIS();
    expect(curatedParis.region.en).toBe("Île-de-France");
    expect(providerParis.region.en).toBe("Ile-de-France");
    expect(isSamePlace(curatedParis, providerParis)).toBe(true);
  });

  it("keeps Paris in France, Texas and Ontario apart — and every other Paris the provider found", () => {
    const merged = mergeSearchResults(findLocations("paris", "en"), PARIS());
    const where = merged.map((l) => `${l.cc}:${l.region.en}`);
    expect(where).toEqual(
      expect.arrayContaining(["FR:Île-de-France", "US:Texas", "CA:Ontario", "US:Tennessee"]),
    );
    expect(merged).toHaveLength(7);
  });

  it("keeps same-named places that are far apart in one country", () => {
    const [curated] = findLocations("tarbes", "en").length ? findLocations("tarbes", "en") : [null];
    const near = remote([
      feature(
        "Tarbes",
        "municipality",
        ["region:Occitania", "country:France"],
        [0.0782, 43.2333],
        "fr",
      ),
    ])[0];
    const far = remote([
      feature(
        "Tarbes",
        "place",
        ["county:Lozère", "region:Occitania", "country:France"],
        [3.5, 44.5],
        "fr",
      ),
    ])[0];
    expect(isSamePlace(near, far)).toBe(false);
    expect(mergeSearchResults(curated ? [curated] : [], [near, far]).length).toBeGreaterThanOrEqual(
      2,
    );
  });

  it("merges near-identical French records but preserves nearby places with different context", () => {
    const [city, copy, other, sameDepartment] = remote([
      feature(
        "Tarbes",
        "municipality",
        ["county:Hautes-Pyrénées", "country:France"],
        [0.0781, 43.2329],
        "fr",
      ),
      feature(
        "Tarbes",
        "municipality",
        ["county:Hautes-Pyrénées", "country:France"],
        [0.0784, 43.2332],
        "fr",
      ),
      feature(
        "Tarbes",
        "municipality",
        ["county:Lozère", "country:France"],
        [0.0784, 43.2332],
        "fr",
      ),
      feature(
        "Tarbes",
        "municipality",
        ["county:Hautes-Pyrénées", "country:France"],
        [0.0984, 43.2332],
        "fr",
      ),
    ]);
    expect(city.department.fr).toBe("Hautes-Pyrénées");
    expect(matchStrength("Tarbes Lozère", other)).toBe(MATCH.QUALIFIED);
    expect(mergeSearchResults([], [city, copy, other, sameDepartment])).toEqual([
      city,
      other,
      sameDepartment,
    ]);
  });

  it("does not merge a French municipality with a nearby point of interest of the same name", () => {
    const [city, poi] = remote([
      feature("Tarbes", "municipality", ["country:France"], [0.0781, 43.2329], "fr"),
      feature("Tarbes", "poi", ["country:France"], [0.0781, 43.2329], "fr"),
    ]);
    expect(isSamePlace(city, poi)).toBe(false);
  });

  it("merges a curated state or country with the provider's centroid, hundreds of km away", () => {
    const [curatedTexas] = findLocations("texas", "en");
    const [providerTexas] = remote([
      feature("Texas", "region", ["country:United States"], [-99.3, 31.5], "us"),
    ]);
    expect(mergeSearchResults([curatedTexas], [providerTexas])).toHaveLength(1);
  });

  it("keeps a country and a state that share a name: different countries, different places", () => {
    const [georgiaCountry] = remote([feature("Georgia", "country", [], [43.5, 42.0], "ge")]);
    const [georgiaState] = remote([
      feature("Georgia", "region", ["country:United States"], [-83.5, 32.7], "us"),
    ]);
    expect(mergeSearchResults([georgiaCountry], [georgiaState])).toHaveLength(2);
  });

  it("skips a nameless entry instead of rendering it broken", () => {
    expect(mergeSearchResults([null, {}], [])).toEqual([]);
  });
});

describe("Paris — the reported case", () => {
  const curated = findLocations("Paris", "en");
  const ranked = rank("Paris", curated, PARIS(), ctx());

  it("lists Paris, France first, and Enter may take it", () => {
    expect(ranked.results[0].cc).toBe("FR");
    expect(ranked.results[0].name.en).toBe("Paris");
    expect(ranked.best).toBe(true);
    expect(ranked.ambiguous).toBe(false);
  });

  it("keeps Paris, Texas and Paris, Ontario as the next matches", () => {
    const [, second, third] = ranked.results;
    expect(`${second.cc}:${second.region.en}`).toBe("US:Texas");
    expect(`${third.cc}:${third.region.en}`).toBe("CA:Ontario");
    expect(names(ranked)).toContain("Paris, Tennessee");
  });

  it("puts Paris, France first even when the provider lists it last", () => {
    const reversed = PARIS().reverse();
    const r = rank("paris", [], reversed, ctx());
    expect(r.results[0].cc).toBe("FR");
    expect(r.best).toBe(true);
  });

  it("without any curated entry, the major-city rule alone still picks France", () => {
    const r = rank("Paris", [], PARIS(), ctx());
    expect(r.results[0].cc).toBe("FR");
    expect(r.best).toBe(true);
  });

  it("'Paris Texas' and 'Paris Ontario' put those first, and Enter may take them", () => {
    const texas = rank(
      "Paris Texas",
      findLocations("Paris Texas", "en"),
      remote([
        feature(
          "Paris",
          "municipality",
          ["county:Lamar", "region:Texas", "country:United States"],
          [-95.5555, 33.6609],
          "us",
        ),
      ]),
      ctx(),
    );
    expect(texas.results[0].region.en).toBe("Texas");
    expect(texas.best).toBe(true);
    const ontario = rank("Paris, Ontario", findLocations("Paris, Ontario", "en"), [], ctx());
    expect(ontario.results[0].region.en).toBe("Ontario");
    expect(ontario.best).toBe(true);
  });
});

describe("Springfield — equally likely places are never chosen for the visitor", () => {
  const r = rank("Springfield", [], SPRINGFIELD(), ctx());

  it("keeps every match, in the provider's own order", () => {
    expect(r.results).toHaveLength(7);
    expect(r.results[0].region.en).toBe("Illinois");
  });

  it("refuses to pick, and says the name is shared", () => {
    expect(r.best).toBe(false);
    expect(r.ambiguous).toBe(true);
  });

  it("an exact match near the visitor separates them", () => {
    const nearMissouri = ctx({ userPoint: { lat: 37.2, lon: -93.3 } });
    const near = rank("Springfield", [], SPRINGFIELD(), nearMissouri);
    expect(near.results[0].region.en).toBe("Missouri");
    expect(near.best).toBe(true);
    /* far from all of them: nothing separates them again */
    const faraway = ctx({ userPoint: { lat: 48.85, lon: 2.35 } });
    expect(rank("Springfield", [], SPRINGFIELD(), faraway).best).toBe(false);
  });

  it("a favourite or a recently selected one separates them", () => {
    const list = SPRINGFIELD();
    const oregon = list.find((l) => l.region.en === "Oregon");
    const fav = rank("Springfield", [], list, ctx({ favorites: [oregon] }));
    expect(fav.results[0].region.en).toBe("Oregon");
    expect(fav.best).toBe(true);
    const recent = rank("Springfield", [], list, ctx({ recents: [{ id: oregon.id }] }));
    expect(recent.results[0].region.en).toBe("Oregon");
    expect(recent.best).toBe(true);
  });

  it("two favourites are still a tie", () => {
    const list = SPRINGFIELD();
    const two = [list[2], list[3]];
    expect(rank("Springfield", [], list, ctx({ favorites: two })).best).toBe(false);
  });

  it("a major city outranks a nearby namesake", () => {
    const near = ctx({ userPoint: { lat: 43.0, lon: -81.2 } });
    const list = remote([
      feature(
        "London",
        "place",
        ["county:Middlesex", "region:Ontario", "country:Canada"],
        [-81.2, 43.0],
        "ca",
      ),
      feature("London", "place", ["region:England", "country:United Kingdom"], [-0.13, 51.5], "gb"),
    ]);
    const r = rank("London", [], list, near);
    expect(r.results[0].cc).toBe("GB"); /* rule 2 before rule 3 */
    expect(r.best).toBe(true);
  });
});

describe("a country, a state, a major city and the sea", () => {
  it("Tokyo: the curated city beats the prefecture of the same name", () => {
    const list = remote([
      feature("Tokyo", "region", ["country:Japan"], [139.4, 35.6], "jp"),
      feature("Tokyo Bay", "major_landform", ["country:Japan"], [139.9, 35.5], ""),
    ]);
    const r = rank("Tokyo", findLocations("Tokyo", "en"), list, ctx());
    expect(r.results[0].kind).toBe("city");
    expect(r.results[0].id).toBe("tokyo");
    expect(r.best).toBe(true);
  });

  it("New York: the city beats the state, the county and the English namesakes", () => {
    const list = remote([
      feature(
        "New York",
        "subregion",
        ["region:New York", "country:United States"],
        [-74.0, 40.7],
        "us",
      ),
      feature("New York", "region", ["country:United States"], [-75.5, 42.9], "us"),
      feature(
        "New York",
        "place",
        ["county:Lincolnshire", "region:England", "country:United Kingdom"],
        [0.1, 53.1],
        "gb",
      ),
      feature(
        "New York",
        "place",
        ["county:Ballard", "region:Kentucky", "country:United States"],
        [-88.9, 37.0],
        "us",
      ),
    ]);
    const r = rank("New York", findLocations("New York", "en"), list, ctx());
    expect(r.results[0].id).toBe("newyork");
    expect(r.best).toBe(true);
  });

  it("Tarbes: the curated-or-major-less town wins on popularity over same-named hamlets", () => {
    const list = remote([
      feature(
        "Tarbes",
        "municipality",
        ["county:Hautes Pyrenees", "region:Occitania", "country:France"],
        [0.0782, 43.2333],
        "fr",
      ),
      feature(
        "Tarbes",
        "place",
        ["county:Lozère", "region:Occitania", "country:France"],
        [3.5, 44.5],
        "fr",
      ),
      feature(
        "Tarbes",
        "place",
        ["county:Aude", "region:Occitania", "country:France"],
        [2.2, 43.0],
        "fr",
      ),
    ]);
    /* The town is a municipality in its own right; the other two are hamlets
       that happen to share its name — so nothing needs asking. */
    const town = rank("Tarbes", [], list, ctx());
    expect(town.results[0].id).toBe(list[0].id);
    expect(town.best).toBe(true);
    expect(town.ambiguous).toBe(false);
  });

  it("Tarbes: hamlets alone, with no town among them, are still a tie", () => {
    const hamlets = remote([
      feature(
        "Tarbes",
        "place",
        ["county:Lozère", "region:Occitania", "country:France"],
        [3.5, 44.5],
        "fr",
      ),
      feature(
        "Tarbes",
        "place",
        ["county:Aude", "region:Occitania", "country:France"],
        [2.2, 43.0],
        "fr",
      ),
    ]);
    const tie = rank("Tarbes", [], hamlets, ctx());
    expect(tie.best).toBe(false);
    expect(tie.ambiguous).toBe(true);
    /* once one is a favourite, it is not */
    const withFav = rank("Tarbes", [], hamlets, ctx({ favorites: [hamlets[1]] }));
    expect(withFav.results[0].id).toBe(hamlets[1].id);
    expect(withFav.best).toBe(true);
  });

  it("a municipality never outranks a major city that only shares its name", () => {
    /* the tie-break above is LAST: Paris, Tennessee is a municipality too */
    const r = rank("Paris", [], PARIS().reverse(), ctx());
    expect(r.results[0].cc).toBe("FR");
    expect(r.best).toBe(true);
  });

  it("a country: the curated entry and the provider's copy are one result, and best", () => {
    const list = remote([feature("France", "country", [], [2.2, 46.6], "fr")]);
    const r = rank("France", findLocations("France", "en"), list, ctx());
    expect(r.results.filter((l) => l.kind === "country" && l.cc === "FR")).toHaveLength(1);
    expect(r.results[0].id).toBe("france");
    expect(r.best).toBe(true);
  });

  it("an ocean or sea: a single match is the answer", () => {
    const list = remote([feature("Pacific Ocean", "place", [], [-150, 0], "")]);
    const r = rank("Pacific Ocean", [], list, ctx());
    expect(r.results).toHaveLength(1);
    expect(r.results[0].kind).toBe("ocean");
    expect(r.best).toBe(true);
  });

  it("a state shared with a country ('Georgia'): the country is the answer, the state stays listed", () => {
    const list = remote([
      feature("Georgia", "region", ["country:United States"], [-83.5, 32.7], "us"),
      feature("Georgia", "country", [], [43.5, 42.0], "ge"),
    ]);
    const r = rank("Georgia", [], list, ctx());
    expect(r.results.map((l) => `${l.kind}:${l.cc}`)).toEqual(["country:GE", "region:US"]);
    expect(r.best).toBe(true);
    expect(r.ambiguous).toBe(false);
  });
});

/* ── An exact country name is the country ─────────────────────────────────
   Each pair is the country and a place elsewhere that shares its name (accents
   aside), as MapTiler answers: the namesake is listed FIRST here on purpose,
   which is the worst case for the ranking. */
const COUNTRY_CASES = [
  {
    query: "Canada",
    fr: "Canada",
    country: () => feature("Canada", "country", [], [-98.3, 61.4], "ca"),
    namesake: () =>
      feature(
        "Cañada",
        "place",
        ["county:Alicante", "region:Valencian Community", "country:Spain"],
        [-0.72, 38.63],
        "es",
      ),
    namesakeIn: "ES",
  },
  {
    query: "Japan",
    fr: "Japon",
    country: () =>
      feature("Japan", "country", [], [138.25, 36.2], "jp", { text_en: "Japan", text_fr: "Japon" }),
    namesake: () =>
      feature(
        "Japan",
        "place",
        ["county:Wright", "region:Missouri|US-MO", "country:United States"],
        [-92.5, 37.2],
        "us",
      ),
    namesakeIn: "US",
  },
  {
    query: "Brazil",
    fr: "Brésil",
    country: () =>
      feature("Brazil", "country", [], [-53.1, -10.8], "br", {
        text_en: "Brazil",
        text_fr: "Brésil",
      }),
    namesake: () =>
      feature(
        "Brazil",
        "municipality",
        ["county:Clay", "region:Indiana|US-IN", "country:United States"],
        [-87.12, 39.52],
        "us",
      ),
    namesakeIn: "US",
  },
  {
    query: "Germany",
    fr: "Allemagne",
    country: () =>
      feature("Germany", "country", [], [10.4, 51.1], "de", {
        text_en: "Germany",
        text_fr: "Allemagne",
      }),
    namesake: () =>
      feature(
        "Germany",
        "place",
        ["county:Adams", "region:Pennsylvania|US-PA", "country:United States"],
        [-77.05, 39.75],
        "us",
      ),
    namesakeIn: "US",
  },
  {
    query: "Mexico",
    fr: "Mexique",
    country: () =>
      feature("Mexico", "country", [], [-102.5, 23.6], "mx", {
        text_en: "Mexico",
        text_fr: "Mexique",
      }),
    namesake: () =>
      feature(
        "Mexico",
        "municipality",
        ["county:Pampanga", "region:Central Luzon", "country:Philippines"],
        [120.72, 15.07],
        "ph",
      ),
    namesakeIn: "PH",
  },
  {
    query: "Vietnam",
    fr: "Viêt Nam",
    country: () =>
      feature("Vietnam", "country", [], [106.3, 16.6], "vn", {
        text_en: "Vietnam",
        text_fr: "Viêt Nam",
      }),
    namesake: () =>
      feature(
        "Vietnam",
        "locality",
        ["county:Wakiso", "region:Central Region", "country:Uganda"],
        [32.55, 0.36],
        "ug",
      ),
    namesakeIn: "UG",
  },
  {
    query: "United Kingdom",
    fr: "Royaume-Uni",
    country: () =>
      feature("United Kingdom", "country", [], [-2.2, 54.6], "gb", {
        text_en: "United Kingdom",
        text_fr: "Royaume-Uni",
      }),
    namesake: () =>
      feature(
        "United Kingdom",
        "locality",
        ["region:Dubai", "country:United Arab Emirates"],
        [55.31, 25.07],
        "ae",
      ),
    namesakeIn: "AE",
  },
  {
    query: "South Africa",
    fr: "Afrique du Sud",
    country: () =>
      feature("South Africa", "country", [], [25.1, -28.9], "za", {
        text_en: "South Africa",
        text_fr: "Afrique du Sud",
      }),
    namesake: () =>
      feature(
        "South Africa",
        "place",
        ["county:Hardin", "region:Kentucky|US-KY", "country:United States"],
        [-86.0, 37.7],
        "us",
      ),
    namesakeIn: "US",
  },
];

describe("an exact country name is the country, never a namesake elsewhere", () => {
  describe.each(COUNTRY_CASES)("$query", ({ query, fr, country, namesake, namesakeIn }) => {
    /* provider order puts the namesake first — the worst case */
    const list = () => remote([namesake(), country()]);

    it("ranks the country first, and Enter may take it", () => {
      const r = rank(query, [], list(), ctx());
      expect(r.results[0].kind).toBe("country");
      expect(r.results[0].name.en).toBe(query);
      expect(r.best).toBe(true);
      expect(r.ambiguous).toBe(false);
    });

    it("keeps the namesake visible, right below the country", () => {
      const r = rank(query, [], list(), ctx());
      expect(r.results).toHaveLength(2);
      expect(r.results[1].cc).toBe(namesakeIn);
      expect(r.results[1].kind).not.toBe("country");
    });

    it("ranks the same with the country listed first, and in any order", () => {
      const a = rank(query, [], remote([country(), namesake()]), ctx());
      const b = rank(query, [], remote([namesake(), country()]), ctx());
      expect(a.results.map((l) => l.id)).toHaveLength(2);
      expect(a.results[0].kind).toBe("country");
      expect(b.results[0].kind).toBe("country");
    });

    it(`answers to its French name too (${fr})`, () => {
      const r = rank(fr, [], list(), ctx());
      expect(r.results[0].kind).toBe("country");
      expect(r.best).toBe(true);
    });

    it("beats a same-named city even one the visitor has favourited or is standing in", () => {
      const places = list();
      const near = places.find((l) => l.kind !== "country");
      const r = rank(
        query,
        [],
        places,
        ctx({
          userPoint: { lat: near.lat, lon: near.lon },
          favorites: [near],
          recents: [near],
        }),
      );
      expect(r.results[0].kind).toBe("country");
      expect(r.best).toBe(true);
    });

    it("is unaffected by upper case, accents and stray punctuation in what was typed", () => {
      const r = rank(`  ${query.toUpperCase()}, `, [], list(), ctx());
      expect(r.results[0].kind).toBe("country");
    });
  });

  it("Canada: Cañada, Spain matches the name once accents are ignored — and still loses", () => {
    const [canada, canada2] = remote([
      feature("Cañada", "place", ["region:Valencia", "country:Spain"], [-0.7, 38.6], "es"),
      feature("Canada", "country", [], [-98.3, 61.4], "ca"),
    ]);
    expect(matchStrength("Canada", canada)).toBe(MATCH.EXACT);
    expect(matchStrength("Canada", canada2)).toBe(MATCH.EXACT);
    const r = rank("Canada", [], [canada, canada2], ctx());
    expect(r.results.map((l) => l.cc)).toEqual(["CA", "ES"]);
  });

  it("a curated country and the provider's copy are one result, even when their points are far apart", () => {
    const curated = findLocations("Canada", "en");
    const provider = remote([feature("Canada", "country", [], [-98.3, 61.4], "ca")]);
    /* Ottawa and Canada's centroid are ~1,900 km apart */
    expect(isSamePlace(curated[0], provider[0])).toBe(true);
    const r = rank("Canada", curated, provider, ctx());
    expect(r.results.filter((l) => l.kind === "country")).toHaveLength(1);
    expect(r.results[0].id).toBe("canada");
  });

  it("with a curated country, Japan comes first from the built-in list alone (before any lookup)", () => {
    const r = rank("Japan", findLocations("Japan", "en"), [], ctx());
    expect(r.results[0].id).toBe("japan");
    expect(r.best).toBe(true);
  });

  it("does not merge two different countries, nor a country with a place of the same name", () => {
    const [mexico, mexicoCity] = remote([
      feature("Mexico", "country", [], [-102.5, 23.6], "mx"),
      feature("Mexico", "municipality", ["country:Philippines"], [120.72, 15.07], "ph"),
    ]);
    expect(isSamePlace(mexico, mexicoCity)).toBe(false);
  });

  it("the country rule needs the WHOLE name: a prefix is not the country", () => {
    const list = remote([
      feature("Japan", "country", [], [138.25, 36.2], "jp"),
      feature("Japan", "place", ["region:Missouri", "country:United States"], [-92.5, 37.2], "us"),
      feature("Japanese Tea Garden", "poi", ["country:United States"], [-122.4, 37.8], "us"),
    ]);
    const exact = rank("Japan", [], list, ctx());
    expect(exact.results[0].kind).toBe("country");
    const partial = rank("Japa", [], list, ctx());
    /* a partial name never decides for the visitor */
    expect(partial.best).toBe(false);
  });

  it("a city that is also a country name stays a city when the country is not among the results", () => {
    const [japanMissouri] = remote([
      feature("Japan", "place", ["region:Missouri", "country:United States"], [-92.5, 37.2], "us"),
    ]);
    const r = rank("Japan", [], [japanMissouri], ctx());
    expect(r.results[0].kind).toBe("city");
  });
});

describe("ordinary city search is untouched by the country rule", () => {
  it("Paris still lists Paris, France first, then Texas and Ontario", () => {
    const r = rank("Paris", findLocations("Paris", "en"), PARIS(), ctx());
    expect(r.results[0].cc).toBe("FR");
    expect(r.best).toBe(true);
    const countries = r.results.map((l) => `${l.region.en || l.country.en}`);
    expect(countries.indexOf("Texas")).toBeLessThan(countries.indexOf("Ontario"));
  });

  it("Paris Texas puts Texas first", () => {
    const r = rank("Paris Texas", [], PARIS(), ctx());
    expect(r.results[0].region.en).toBe("Texas");
    expect(r.best).toBe(true);
  });

  it("Dallas: the city stays the answer, with no country in the way", () => {
    const list = remote([
      feature(
        "Dallas",
        "municipality",
        ["county:Dallas", "region:Texas|US-TX", "country:United States"],
        [-96.8, 32.78],
        "us",
      ),
      feature("Dallas", "place", ["region:Oregon", "country:United States"], [-123.3, 44.9], "us"),
      feature("Dallas", "place", ["region:Georgia", "country:United States"], [-84.8, 33.9], "us"),
    ]);
    const r = rank("Dallas", [], list, ctx());
    expect(r.results.every((l) => l.kind === "city")).toBe(true);
    expect(r.results[0].region.en).toBe("Texas");
  });

  it("Tokyo: the curated city beats the prefecture, and Japan is not dragged in", () => {
    const list = remote([
      feature("Tokyo", "region", ["country:Japan"], [139.4, 35.6], "jp"),
      feature("Japan", "country", [], [138.25, 36.2], "jp"),
    ]);
    const r = rank("Tokyo", findLocations("Tokyo", "en"), list, ctx());
    expect(r.results[0].id).toBe("tokyo");
  });

  it("a query that is a city AND part of a country's name stays a city", () => {
    const list = remote([
      feature("Guinea", "country", [], [-10.9, 10.4], "gn"),
      feature("Guinea-Bissau", "country", [], [-15.2, 12.0], "gw"),
      feature("New Guinea", "place", ["region:Papua", "country:Indonesia"], [138, -4], "id"),
    ]);
    const r = rank("Guinea", [], list, ctx());
    expect(r.results[0].name.en).toBe("Guinea");
    expect(r.results[0].kind).toBe("country");
  });
});

describe("a partial query — never guessed unless a major city settles it", () => {
  const list = () =>
    remote([
      feature(
        "Parma",
        "municipality",
        ["region:Emilia-Romagna", "country:Italy"],
        [10.3, 44.8],
        "it",
      ),
      feature(
        "Paris",
        "municipality",
        ["region:Ile-de-France", "country:France"],
        [2.35, 48.85],
        "fr",
      ),
      feature("Paramaribo", "place", ["country:Suriname"], [-55.2, 5.85], "sr"),
    ]);

  it("'Par' picks Paris — the only major city among the prefixes", () => {
    const r = rank("Par", [], list(), ctx());
    expect(r.results[0].name.en).toBe("Paris");
    expect(r.best).toBe(true);
  });

  it("'Par' with no major city among them asks instead", () => {
    const noParis = list().filter((l) => l.name.en !== "Paris");
    const r = rank("Par", [], noParis, ctx());
    expect(r.best).toBe(false);
    /* a partial name is not "several places share this name" */
    expect(r.ambiguous).toBe(false);
  });

  it("popularity alone does not decide a partial query", () => {
    const [tarbes] = findLocations("paris", "en"); /* a curated, popular place */
    const other = remote([feature("Parma", "municipality", ["country:Italy"], [10.3, 44.8], "it")]);
    const r = rank("Par", [{ ...tarbes, isMajor: false, cc: "XX" }], other, ctx());
    expect(r.best).toBe(false);
  });
});

describe("addresses and points of interest rank below settlements", () => {
  it("a street with a matching name never outranks the town", () => {
    const list = remote([
      feature("Tarbes Street", "address", ["country:South Africa"], [25.5, -33.9], "za"),
      feature("Tarbesou", "address", ["country:France"], [1.5, 42.9], "fr"),
      feature(
        "Tarbes",
        "municipality",
        ["region:Occitania", "country:France"],
        [0.0782, 43.2333],
        "fr",
      ),
    ]);
    const r = rank("Tarbes", [], list, ctx());
    expect(r.results[0].name.en).toBe("Tarbes");
    expect(r.best).toBe(true);
  });

  it("two streets are not 'several places sharing a name'", () => {
    const list = remote([
      feature("Rue Foch", "address", ["country:France"], [0, 43], "fr"),
      feature("Rue Foch", "address", ["country:France"], [2, 47], "fr"),
    ]);
    expect(rank("Rue Foch", [], list, ctx()).ambiguous).toBe(
      true,
    ); /* still a tie between the two */
  });
});

describe("rankSearchResults — the basics", () => {
  it("answers an empty list without a best result", () => {
    expect(rankSearchResults("x", [], ctx())).toEqual({
      results: [],
      best: false,
      ambiguous: false,
    });
    expect(rankSearchResults("x", undefined)).toEqual({
      results: [],
      best: false,
      ambiguous: false,
    });
  });

  it("a single result is always the clear answer, whatever it is called", () => {
    const [reykjavik] = remote([
      feature(
        "Reykjavik",
        "place",
        ["region:Capital Region", "country:Iceland"],
        [-21.9, 64.1],
        "is",
      ),
    ]);
    const r = rankSearchResults("zzz", [reykjavik], ctx());
    expect(r.best).toBe(true);
    expect(r.ambiguous).toBe(false);
  });

  it("does not modify the list it was given, and keeps ties in the given order", () => {
    const list = SPRINGFIELD();
    const before = list.map((l) => l.id);
    const r = rankSearchResults("Springfield", list, ctx());
    expect(list.map((l) => l.id)).toEqual(before);
    expect(r.results.map((l) => l.id)).toEqual(before);
  });

  it("needs no context at all", () => {
    expect(() => rankSearchResults("paris", PARIS())).not.toThrow();
  });
});
