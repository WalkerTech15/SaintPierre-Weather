import { describe, expect, it } from "vitest";
import { stripMarkup } from "./plain-text.js";

describe("stripMarkup", () => {
  it.each([
    ["<a>Jane Doe</a>", "Jane Doe"],
    ["<scr<em>ipt>", "ipt"],
    ["View <broken <b>tower</b> > at dusk", "View tower  at dusk"],
    ["<i>Landmarks</i><unfinished", "Landmarksunfinished"],
    ["a>b<c", "abc"],
    ["<>", ""],
    ["&lt;script&gt;", "&lt;script&gt;"],
    ["Été — Hà Nội", "Été — Hà Nội"],
    [null, ""],
  ])("extracts plain text from %s", (input, expected) => {
    const result = stripMarkup(input);
    expect(result).toBe(expected);
    expect(result).not.toMatch(/[<>]/);
  });
});
