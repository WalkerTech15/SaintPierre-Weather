/* Stress the actual photo scrim rather than a weather-dependent image. An
   all-white synthetic photo is the worst background for the white text. */
import { test, expect, installMocks } from "./mocks.js";

for (const width of [320, 1440]) {
  test(`hero photo keeps text readable without covering the whole photo at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await installMocks(page);
    await page.goto("/");
    await expect(page.locator("#heroCityName")).not.toBeEmpty();
    await page.evaluate(() => {
      const slot = document.querySelector("#heroLandmark .loc-photo");
      slot.classList.add("has-photo");
      slot.classList.remove("loading");
      document.querySelector("#heroCityName").firstChild.textContent = "Saint-Jean-de-Luz";
    });
    await page.addStyleTag({
      content: `
      #heroLandmark .loc-photo { background: white !important; }
      #heroLandmark .loc-photo > * { visibility: hidden !important; }
      .hero-inner * { color: transparent !important; text-shadow: none !important; }
      .hero-inner :is(svg,img) { visibility: hidden !important; }
    `,
    });
    const areas = await page.evaluate(() => {
      const areas = [];
      for (const selector of [
        ".hero-region",
        ".hero-hl",
        ".hero-updated",
        ".hero-clock",
        ".hero-loc-kicker",
        ".hero-city",
        ".hero-temp",
        ".hero-desc",
      ]) {
        for (const element of document.querySelectorAll(selector)) {
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode;
            if (!node.textContent.trim() || node.parentElement.closest("svg,[aria-hidden=true]"))
              continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            let alpha = 1;
            for (
              let ancestor = node.parentElement;
              ancestor && ancestor.closest(".hero-inner");
              ancestor = ancestor.parentElement
            )
              alpha *= Number(getComputedStyle(ancestor).opacity);
            const style = getComputedStyle(node.parentElement);
            const threshold =
              parseFloat(style.fontSize) >= 24 ||
              (parseFloat(style.fontSize) >= 18.66 && Number(style.fontWeight) >= 700)
                ? 3
                : 4.5;
            for (const r of range.getClientRects()) {
              if (r.width < 2 || r.height < 2) continue;
              // Round inwards: measure background pixels inside each line.
              const x = Math.ceil(r.x),
                y = Math.ceil(r.y),
                w = Math.floor(r.right) - x,
                h = Math.floor(r.bottom) - y;
              if (w > 0 && h > 0)
                areas.push({ selector, clip: { x, y, width: w, height: h }, threshold, alpha });
            }
          }
        }
      }
      return areas;
    });
    expect(areas.length).toBeGreaterThan(8);
    for (const area of areas) {
      const png = (await page.screenshot({ clip: area.clip, animations: "disabled" })).toString(
        "base64",
      );
      const worst = await page.evaluate(
        async ({ png, alpha }) => {
          const img = new Image();
          img.src = `data:image/png;base64,${png}`;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0);
          const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
          const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
          let worst = Infinity;
          for (let i = 0; i < pixels.length; i += 4) {
            const channels = [pixels[i], pixels[i + 1], pixels[i + 2]];
            const foreground = channels.map((v) => alpha * 255 + (1 - alpha) * v);
            worst = Math.min(worst, (lum(...foreground) + 0.05) / (lum(...channels) + 0.05));
          }
          return worst;
        },
        { png, alpha: area.alpha },
      );
      expect(worst, area.selector).toBeGreaterThanOrEqual(area.threshold);
    }
  });
}
