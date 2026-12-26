/* The bundled Inter subsets must remain local, intact and usable in each
   supported language. Catch a future CDN reintroduction or missing font. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const fontRoot = new URL("../../../public/assets/fonts/", import.meta.url);
const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("inter-v21.css", fontRoot), "utf8");
const provenance = readFileSync(new URL("SOURCE.txt", fontRoot), "utf8");
const fontNames = [...css.matchAll(/url\("\.\/([^"]+\.woff2)"\)/g)].map((m) => m[1]);

describe("local web font assets", () => {
  it("only preloads and references same-origin web font assets", () => {
    expect(html).not.toMatch(/https?:\/\/(?:rsms\.me|fonts\.googleapis\.com|fonts\.gstatic\.com)/i);
    expect(html).toContain('href="/assets/fonts/inter-v21-latin.woff2"');
    expect(html).toContain('href="/assets/fonts/inter-v21.css"');
    expect(css).not.toMatch(/https?:\/\//i);
    expect(new Set(fontNames).size).toBe(7);
  });

  it("preserves unchanged upstream WOFF2 assets and accompanying license", () => {
    expect(readFileSync(new URL("OFL.txt", fontRoot), "utf8")).toContain("SIL OPEN FONT LICENSE");
    for (const name of fontNames) {
      const file = readFileSync(new URL(name, fontRoot));
      expect(file.subarray(0, 4).toString("ascii")).toBe("wOF2");
      const sha256 = createHash("sha256").update(file).digest("hex");
      expect(provenance).toContain(sha256 + "  " + name);
    }
    expect(readFileSync(new URL("inter-v21-latin.woff2", fontRoot)).length).toBeLessThan(80000);
  });

  it.each([
    "Weather: 30 °C and rain",
    "Météo à Saint-Pierre, cœur et fraîcheur",
    "Mañana: España, estación y pingüino",
    "Thời tiết Việt Nam: nhiệt độ, độ ẩm, mưa, gió, Hà Nội, Đà Nẵng",
  ])("includes declared subset ranges for %s", (text) => {
    const ranges = [...css.matchAll(/U\+([\dA-F]{4,6})(?:-([\dA-F]{4,6}))?/g)].map(
      ([, first, last]) => [parseInt(first, 16), parseInt(last || first, 16)],
    );
    for (const char of text) {
      const point = char.codePointAt(0);
      expect(
        ranges.some(([lo, hi]) => point >= lo && point <= hi),
        char,
      ).toBe(true);
    }
  });
});
