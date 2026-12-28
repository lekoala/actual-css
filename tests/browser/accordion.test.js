/*
 * Real-browser accordion panel contract, driven over Bun.WebView.
 *
 * .flush zeroes the panel's inline inset, but a list panel still needs its
 * marker gutter in every treatment and writing direction. Only computed
 * padding in a real cascade shows that clash.
 * marker-start also reads pseudo-element geometry through CDP: rotation,
 * first-line alignment, and the panel's alignment under the summary text.
 */
import { expect, test } from "bun:test";
import { browserAvailable, fixtureUrl, withBrowserPage } from "../../scripts/utils/browser.js";

const FIXTURE = "tests/browser/accordion.html";
const TIMEOUT = 60_000;

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

const angle = (matrix) => {
  const [a, b] = matrix.match(/-?[\d.e-]+/g).map(Number);
  return Math.round((Math.atan2(b, a) * 180) / Math.PI);
};

const pseudoRect = async (view, rootId, selector) => {
  const { nodeId } = await view.cdp("DOM.querySelector", { nodeId: rootId, selector });
  const { node } = await view.cdp("DOM.describeNode", { nodeId, depth: 1 });
  const pseudo = node.pseudoElements?.find((child) => child.pseudoType === "after");
  const { quads } = await view.cdp("DOM.getContentQuads", { nodeId: pseudo.nodeId });
  const quad = quads[0];
  const xs = quad.filter((_, index) => index % 2 === 0);
  const ys = quad.filter((_, index) => index % 2 === 1);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  return { left, right, top, bottom, centerY: (top + bottom) / 2 };
};

it("a list panel keeps its marker gutter in default, flush and RTL flush", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const result = await view.evaluate(`(() => {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const gutter = (selector) =>
          [...document.querySelectorAll(selector + " details > :is(ul, ol)")].map((list) => {
            const style = getComputedStyle(list);
            return {
              tag: list.localName,
              start: parseFloat(style.paddingInlineStart) / rem,
              left: parseFloat(style.paddingLeft) / rem,
              right: parseFloat(style.paddingRight) / rem,
            };
          });
        return { default: gutter("#default"), flush: gutter("#flush"), rtl: gutter("#flush-rtl") };
      })()`);

      for (const list of [...result.default, ...result.flush, ...result.rtl]) {
        expect(list.start).toBe(2);
      }
      expect(result.default.map((list) => list.tag)).toEqual(["ul", "ol"]);
      // Flush keeps no end inset; the gutter lands on the start side of the
      // writing direction.
      for (const list of result.flush) {
        expect([list.left, list.right]).toEqual([2, 0]);
      }
      for (const list of result.rtl) {
        expect([list.left, list.right]).toEqual([0, 2]);
      }
    },
    { artifactName: "accordion-list-gutter" },
  );
});

it("marker-start leads the title, follows the writing direction, and aligns the panel", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await view.cdp("DOM.enable");
      const { root } = await view.cdp("DOM.getDocument", { depth: -1 });
      const result = await view.evaluate(`(() => {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const textRects = (selector) => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector(selector));
          return [...range.getClientRects()].filter((rect) => rect.width > 0);
        };
        const transformOf = (selector) => getComputedStyle(document.querySelector(selector), "::after").transform;
        const wrapSummary = document.querySelector("#marker-start-wrap summary");
        const wrapStyle = getComputedStyle(wrapSummary);
        const wrapBox = wrapSummary.getBoundingClientRect();
        return {
          summaryLeft: textRects("#marker-start details[open] summary")[0].left,
          panelLeft: textRects("#marker-start details[open] p")[0].left,
          rtlSummaryRight: textRects("#marker-start-rtl summary")[0].right,
          rtlPanelRight: textRects("#marker-start-rtl p")[0].right,
          mixedSummaryRight: textRects("#marker-start-mixed summary")[0].right,
          flushSummaryLeft: textRects("#marker-start-flush summary")[0].left,
          flushPanelLeft: textRects("#marker-start-flush p")[0].left,
          flushListStart:
            parseFloat(getComputedStyle(document.querySelector("#marker-start-flush ul")).paddingInlineStart) / rem,
          openTransform: transformOf("#marker-start details[open] summary"),
          closedTransform: transformOf("#marker-start details:not([open]) summary"),
          rtlClosedTransform: transformOf("#marker-start-rtl summary"),
          mixedClosedTransform: transformOf("#marker-start-mixed summary"),
          customOpenTransform: transformOf("#marker-start-custom details[open] summary"),
          customClosedTransform: transformOf("#marker-start-custom details:not([open]) summary"),
          wrapLineCount: textRects("#marker-start-wrap summary").length,
          wrapFirstLineCenter:
            wrapBox.top +
            parseFloat(wrapStyle.borderTopWidth) +
            parseFloat(wrapStyle.paddingTop) +
            parseFloat(wrapStyle.lineHeight) / 2,
        };
      })()`);
      const openMarker = await pseudoRect(view, root.nodeId, "#marker-start details[open] summary");
      const rtlMarker = await pseudoRect(view, root.nodeId, "#marker-start-rtl summary");
      const mixedMarker = await pseudoRect(view, root.nodeId, "#marker-start-mixed summary");
      const wrapMarker = await pseudoRect(view, root.nodeId, "#marker-start-wrap summary");
      expect(angle(result.openTransform)).toBe(0);
      expect(angle(result.closedTransform)).toBe(-90);
      expect(angle(result.rtlClosedTransform)).toBe(90);
      expect(angle(result.mixedClosedTransform)).toBe(90);
      expect(angle(result.customOpenTransform)).toBe(45);
      expect(angle(result.customClosedTransform)).toBe(10);
      expect(openMarker.right).toBeLessThanOrEqual(result.summaryLeft);
      expect(rtlMarker.left).toBeGreaterThanOrEqual(result.rtlSummaryRight);
      expect(mixedMarker.left).toBeGreaterThanOrEqual(result.mixedSummaryRight);
      expect(Math.abs(result.panelLeft - result.summaryLeft)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(result.rtlPanelRight - result.rtlSummaryRight)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(result.flushPanelLeft - result.flushSummaryLeft)).toBeLessThanOrEqual(0.5);
      expect(result.flushListStart).toBe(2);
      expect(result.wrapLineCount).toBeGreaterThan(1);
      expect(Math.abs(wrapMarker.centerY - result.wrapFirstLineCenter)).toBeLessThanOrEqual(1);
    },
    { artifactName: "accordion-marker-start" },
  );
});

it("marker-start follows per-item marker size without leaking into nested accordions", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await view.cdp("DOM.enable");
      const { root } = await view.cdp("DOM.getDocument", { depth: -1 });
      const result = await view.evaluate(`(() => {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const textRects = (selector) => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector(selector));
          return [...range.getClientRects()].filter((rect) => rect.width > 0);
        };
        const nestedPanel = document.querySelector("#marker-start-nested .accordion details[open] > summary + *");
        const nestedPanelStyle = getComputedStyle(nestedPanel);
        return {
          itemSummaryLeft: textRects("#marker-start-item-size summary")[0].left,
          itemPanelLeft: textRects("#marker-start-item-size p")[0].left,
          nestedClosedSummaryRight: textRects("#marker-start-nested .accordion details:not([open]) summary")[0].right,
          nestedClosedTransform: getComputedStyle(
            document.querySelector("#marker-start-nested .accordion details:not([open]) summary"),
            "::after",
          ).transform,
          nestedPanelStart: parseFloat(nestedPanelStyle.paddingInlineStart) / rem,
          nestedPanelEnd: parseFloat(nestedPanelStyle.paddingInlineEnd) / rem,
        };
      })()`);
      const itemMarker = await pseudoRect(view, root.nodeId, "#marker-start-item-size summary");
      const nestedClosedMarker = await pseudoRect(
        view,
        root.nodeId,
        "#marker-start-nested .accordion details:not([open]) summary",
      );

      expect(Math.abs(result.itemPanelLeft - result.itemSummaryLeft)).toBeLessThanOrEqual(0.5);
      expect(itemMarker.right - itemMarker.left).toBeGreaterThan(31);
      expect(itemMarker.right - itemMarker.left).toBeLessThan(33);
      expect(angle(result.nestedClosedTransform)).toBe(0);
      expect(nestedClosedMarker.left).toBeGreaterThanOrEqual(result.nestedClosedSummaryRight);
      expect(result.nestedPanelStart).toBe(result.nestedPanelEnd);
    },
    { artifactName: "accordion-marker-start-scope" },
  );
});

it("marker-start composes with separated cards, RTL wrapping, and a custom icon", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await view.cdp("DOM.enable");
      const { root } = await view.cdp("DOM.getDocument", { depth: -1 });
      const result = await view.evaluate(`(() => {
        const textRects = (selector) => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector(selector));
          return [...range.getClientRects()].filter((rect) => rect.width > 0);
        };
        const summary = document.querySelector("#marker-start-separated summary");
        const summaryStyle = getComputedStyle(summary);
        const summaryBox = summary.getBoundingClientRect();
        const markerStyle = getComputedStyle(summary, "::after");
        return {
          summaryRight: textRects("#marker-start-separated summary")[0].right,
          panelRight: textRects("#marker-start-separated p")[0].right,
          lineCount: textRects("#marker-start-separated summary").length,
          firstLineCenter:
            summaryBox.top +
            parseFloat(summaryStyle.borderTopWidth) +
            parseFloat(summaryStyle.paddingTop) +
            parseFloat(summaryStyle.lineHeight) / 2,
          transform: markerStyle.transform,
          closedTransform: getComputedStyle(
            document.querySelector("#marker-start-separated details:not([open]) summary"),
            "::after",
          ).transform,
          defaultMask: getComputedStyle(document.querySelector("#marker-start summary"), "::after").maskImage,
          customMask: markerStyle.maskImage,
        };
      })()`);
      const marker = await pseudoRect(view, root.nodeId, "#marker-start-separated summary");

      expect(angle(result.transform)).toBe(45);
      expect(angle(result.closedTransform)).toBe(90);
      expect(result.customMask).not.toBe(result.defaultMask);
      expect(marker.left).toBeGreaterThanOrEqual(result.summaryRight);
      expect(Math.abs(result.panelRight - result.summaryRight)).toBeLessThanOrEqual(0.5);
      expect(result.lineCount).toBeGreaterThan(1);
      expect(Math.abs(marker.centerY - result.firstLineCenter)).toBeLessThanOrEqual(1);
    },
    { artifactName: "accordion-marker-start-composed" },
  );
});
