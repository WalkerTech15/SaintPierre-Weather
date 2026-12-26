import { describe, expect, it } from "vitest";
import { optimize } from "svgo";

describe("flag optimization", () => {
  it("preserves selector-based colors with the patched CSS dependencies", () => {
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12">
      <style>g.flag > path:nth-child(2){fill:blue}</style>
      <g class="flag"><path fill="red" d="M0 0h12v6H0z"/><path d="M0 6h12v6H0z"/></g>
    </svg>`;
    const { data } = optimize(source, { multipass: true });
    expect(data).toContain('viewBox="0 0 12 12"');
    expect(data).toContain('fill="red"');
    expect(data).toMatch(/(?:style="fill:#00f"|fill="#00f")/);
    expect(data.match(/<path\b/g)).toHaveLength(2);
  });
});
