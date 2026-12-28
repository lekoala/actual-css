/*
 * Real-browser .bleed contract on the surfaces that are not a plain card,
 * driven over Bun.WebView.
 *
 * The accordion pads its panel, not the item, so two things cannot be read
 * from bleed.css alone: a first .bleed child must not lift into the summary,
 * and a last one must take the corners of the rounded box the panel closes.
 */
import { expect, test } from "bun:test";
import { browserAvailable, fixtureUrl, withBrowserPage } from "../../scripts/utils/browser.js";

const FIXTURE = "tests/browser/bleed.html";
const TIMEOUT = 60_000;

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

it("accordion panel bleeds reach the item sides and corners, never the summary", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const result = await view.evaluate(`(() => {
        const radius = (selector) =>
          [...document.querySelectorAll(selector)].map((el) => getComputedStyle(el).borderEndEndRadius);
        const first = document.querySelector("#separated .first");
        const summary = document.querySelector("#separated summary");
        const item = document.querySelector("#separated details");
        const markerItem = document.querySelector("#marker-start details");
        const markerRect = (selector) => document.querySelector(selector).getBoundingClientRect();
        const markerWidth = (selector) => Math.round(markerRect(selector).width);
        const markerItemBox = markerItem.getBoundingClientRect();
        const markerItemStart = markerItemBox.left + markerItem.clientLeft;
        return {
          firstBelowSummary: first.getBoundingClientRect().top >= summary.getBoundingClientRect().bottom,
          firstSpansItem:
            Math.round(first.getBoundingClientRect().width) === Math.round(item.clientWidth),
          firstTopRadius: getComputedStyle(first).borderStartStartRadius,
          separated: radius("#separated .last"),
          default: radius("#default .last"),
          flush: radius("#flush .last"),
          markerStartItemWidth: Math.round(markerItem.clientWidth),
          markerStartBandWidth: markerWidth("#marker-start .last"),
          markerStartMediaWidth: markerWidth("#marker-start .media"),
          markerStartBandOffset: Math.round(markerRect("#marker-start .last").left - markerItemStart),
          markerStartMediaOffset: Math.round(markerRect("#marker-start .media").left - markerItemStart),
        };
      })()`);

      expect(result.firstBelowSummary).toBe(true);
      expect(result.firstSpansItem).toBe(true);
      expect(result.firstTopRadius).toBe("0px");
      expect(result.separated).toEqual(["12px", "12px"]);
      expect(result.default).toEqual(["0px", "12px"]);
      expect(result.flush).toEqual(["0px"]);
      expect(result.markerStartBandWidth).toBe(result.markerStartItemWidth);
      expect(result.markerStartMediaWidth).toBe(result.markerStartItemWidth);
      expect(result.markerStartBandOffset).toBe(0);
      expect(result.markerStartMediaOffset).toBe(0);
    },
    { artifactName: "bleed-accordion" },
  );
});

it("a band outside the padded element list pads itself from --bleed-pad", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const pad = await view.evaluate(
        `getComputedStyle(document.querySelector("#card .status-row")).paddingInlineStart`,
      );
      expect(pad).toBe("24px");
    },
    { artifactName: "bleed-band" },
  );
});

it("a modal header band reaches the surface edges and keeps the modal inset", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const result = await view.evaluate(`(() => {
        const dialog = document.getElementById("modal");
        const wrapper = dialog.querySelector(".stack");
        const header = dialog.querySelector("header");
        const wrapperRect = wrapper.getBoundingClientRect();
        const headerRect = header.getBoundingClientRect();
        const style = getComputedStyle(header);
        const dialogStyle = getComputedStyle(dialog);
        const px = (value) => Math.round(parseFloat(value) * 100) / 100;
        const dialogRadius = px(dialogStyle.borderStartStartRadius);
        const borderWidth = px(dialogStyle.borderTopWidth);
        return {
          sameStart: Math.round(headerRect.left) === Math.round(wrapperRect.left),
          sameEnd: Math.round(headerRect.right) === Math.round(wrapperRect.right),
          padding: style.paddingInlineStart,
          headerRadius: px(style.borderStartStartRadius),
          wrapperRadius: px(getComputedStyle(wrapper).borderStartStartRadius),
          innerRadius: Math.round((dialogRadius - borderWidth) * 100) / 100,
        };
      })()`);

      expect(result.sameStart).toBe(true);
      expect(result.sameEnd).toBe(true);
      expect(result.padding).toBe("24px");
      // The band shares the wrapper's inner corner, which is the dialog's
      // outer radius minus its border.
      expect(result.headerRadius).toBe(result.wrapperRadius);
      expect(result.wrapperRadius).toBe(result.innerRadius);
    },
    { artifactName: "bleed-modal" },
  );
});
