/*
 * elementRect feeds Page.captureScreenshot's clip, which drops its whole
 * origin when x or y is negative: shot:crop of a full-width section returned
 * the top of the page. Padding past the document edge must be clamped.
 */
import { expect, test } from "bun:test";
import {
  browserAvailable,
  elementRect,
  fixtureUrl,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

const it = (await browserAvailable()) ? test : test.skip;

it("padding past the document edge is clamped, padding inside it is kept", async () => {
  const { edge, inner, width } = await withBrowserPage(
    fixtureUrl("tests/browser/element-rect.html"),
    async (view) => ({
      edge: await elementRect(view, "#edge", { padding: 40 }),
      inner: await elementRect(view, "#inner", { padding: 40 }),
      width: await view.evaluate("document.documentElement.scrollWidth"),
    }),
  );

  expect(edge).toEqual({ x: 0, y: 2960, width, height: 280 });
  expect(inner.x).toBe(60);
  expect(inner.width).toBe(width - 120);
}, 60_000);
