/*
 * Real-browser .card footer contract, driven over Bun.WebView.
 *
 * A direct card footer is anchored to the card's bottom edge when extra block
 * space is available, so price/action rows align across equal-height cards in
 * a grid. This holds for bare .card, for .card.stack (specificity over
 * .stack > * { margin-block: 0 }), and for footer.bleed.
 */
import { expect, test } from "bun:test";
import {
  browserAvailable,
  fixtureUrl,
  forceStates,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

const FIXTURE = "tests/browser/card.html";
const TIMEOUT = 60_000;

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

it("bare cards anchor their footers to one bottom line across an equal-height grid", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await view.cdp("Emulation.setDeviceMetricsOverride", {
        width: 1200,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(150);

      const rows = await view.evaluate(`(() =>
        [...document.querySelectorAll("#equal > .card")].map((el) =>
          Math.round(el.getBoundingClientRect().top),
        ))()`);
      // All three cards share one grid row.
      expect(new Set(rows).size).toBe(1);

      const footers = await view.evaluate(`(() =>
        [...document.querySelectorAll("#equal > .card > footer")].map((el) =>
          Math.round(el.getBoundingClientRect().bottom),
        ))()`);
      // Footers land on the same bottom line despite different body lengths.
      expect(new Set(footers).size).toBe(1);
    },
    { artifactName: "card-equal" },
  );
});

it("card.stack and footer.bleed keep the anchored footer", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await view.cdp("Emulation.setDeviceMetricsOverride", {
        width: 900,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(150);

      const anchored = (selector, bleed = false) =>
        view.evaluate(`(() => {
          const card = document.querySelector(${JSON.stringify(`${selector} > .card`)});
          const footer = card.querySelector("footer");
          const cs = getComputedStyle(card);
          const pad = parseFloat(cs.paddingBottom);
          // A normal footer sits on the content box bottom; a .bleed footer
          // escapes the padding and lands on the card's bottom edge.
          const ref = card.getBoundingClientRect().bottom - (${bleed} ? 0 : pad);
          const gap = ref - footer.getBoundingClientRect().bottom;
          return Math.abs(gap) <= 1;
        })()`);

      expect(await anchored("#stack")).toBe(true);
      expect(await anchored("#bleed", true)).toBe(true);
    },
    { artifactName: "card-bleed" },
  );
});

it("bare cards own their flow while layout primitives own composed layout", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const result = await view.evaluate(`(() => {
        const style = (selector) => getComputedStyle(document.querySelector(selector));
        const bare = style("#bare-card");
        const stack = style("#stack-card");
        const media = style("#media-card");
        const cluster = style("#cluster-card");
        const switcher = style("#switcher-card");
        const sidebar = style("#sidebar-card");
        return {
          bareDisplay: bare.display,
          bareGap: bare.gap,
          bareMargins: [...document.querySelectorAll("#bare-card > *")].map((el) => {
            const child = getComputedStyle(el);
            return [child.marginBlockStart, child.marginBlockEnd];
          }),
          stackDisplay: stack.display,
          stackGap: stack.gap,
          mediaDisplay: media.display,
          mediaGap: media.gap,
          clusterDisplay: cluster.display,
          clusterDirection: cluster.flexDirection,
          switcherDisplay: switcher.display,
          switcherDirection: switcher.flexDirection,
          sidebarDisplay: sidebar.display,
          sidebarDirection: sidebar.flexDirection,
        };
      })()`);

      expect(result.bareDisplay).toBe("flex");
      expect(result.bareGap).toBe("19px");
      expect(result.bareMargins).toEqual([
        ["0px", "0px"],
        ["0px", "0px"],
      ]);
      expect(result.stackDisplay).toBe("flex");
      expect(result.stackGap).toBe("7px");
      expect(result.mediaDisplay).toBe("grid");
      expect(result.mediaGap).toBe("9px");
      expect(result.clusterDisplay).toBe("flex");
      expect(result.clusterDirection).toBe("row");
      expect(result.switcherDisplay).toBe("flex");
      expect(result.switcherDirection).toBe("row");
      expect(result.sidebarDisplay).toBe("flex");
      expect(result.sidebarDirection).toBe("row");
    },
    { artifactName: "card-composition" },
  );
});

// Trap: components/ loads after layout/ and forms/, so a class-weight slot
// rule silently beat `header.media`, `footer.cluster`, `.form-actions` and the
// `.justify-content-*` utilities on source order alone.
it("slot rows are defaults that a primitive, role or utility on the slot replaces", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const result = await view.evaluate(`(() => {
        const style = (selector) => getComputedStyle(document.querySelector(selector));
        const composed = document.querySelector("#slot-composed");
        const pad = parseFloat(getComputedStyle(composed).paddingBottom);
        const footer = composed.querySelector(":scope > footer");
        return {
          defaultHeader: [style("#slot-default > header").display, style("#slot-default > header").justifyContent],
          defaultFooter: style("#slot-default > footer").justifyContent,
          mediaHeader: style("#slot-composed > header").display,
          endFooter: style("#slot-composed > footer").justifyContent,
          footerAnchored:
            Math.abs(composed.getBoundingClientRect().bottom - pad - footer.getBoundingClientRect().bottom) <= 1,
          clusterHeader: style("#slot-actions > header").justifyContent,
          actionsFooter: style("#slot-actions > footer").justifyContent,
          inheritedGap: style("#rhythm-inherited").rowGap,
          localGap: style("#rhythm-local").rowGap,
        };
      })()`);

      expect(result.defaultHeader).toEqual(["flex", "space-between"]);
      expect(result.defaultFooter).toBe("space-between");
      expect(result.mediaHeader).toBe("grid");
      // Chromium serializes the flex-start/end aliases as flow-start/end.
      expect(result.endFooter).toMatch(/^(?:flex|flow)-end$/);
      expect(result.footerAnchored).toBe(true);
      expect(result.clusterHeader).toMatch(/^(?:flex|flow)-start$/);
      expect(result.actionsFooter).toBe("center");
      // Trap: --card-gap once read the inherited --gap, so a grid's 38px gap
      // re-spaced the inside of every card in it.
      expect(result.inheritedGap).toBe("12px");
      expect(result.localGap).toBe("8px");
    },
    { artifactName: "card-slots" },
  );
});

// A button.card kept the UA's centred text and showed no hover: the issue
// board restored both locally. The page font comes from the reset.
it("a button card reads from the start and darkens its border on hover", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const read = () =>
        view.evaluate(`(() => {
          const button = getComputedStyle(document.getElementById("button-card"));
          const section = getComputedStyle(document.getElementById("button-card").parentElement);
          const subtle = document.createElement("span");
          subtle.style.color = "var(--text-subtle)";
          document.body.append(subtle);
          const result = {
            font: [button.fontFamily, button.fontSize],
            page: [section.fontFamily, section.fontSize],
            align: button.textAlign,
            border: button.borderTopColor,
            resting: getComputedStyle(document.getElementById("article-card")).borderTopColor,
            subtle: getComputedStyle(subtle).color,
          };
          subtle.remove();
          return result;
        })()`);

      const rest = await read();
      expect(rest.font).toEqual(rest.page);
      expect(rest.align).toBe("start");
      expect(rest.border).toBe(rest.resting);

      await forceStates(view, { "#button-card": ["hover"] });
      const hover = await read();
      expect(hover.border).toBe(hover.subtle);
    },
    { artifactName: "card-button" },
  );
});
