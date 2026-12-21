/*
 * .nav-list-actions under forced colors: the revealed ghost icon buttons keep
 * a system frame and ink instead of relying on a fill the user palette
 * flattens.
 */
import { expect, test } from "bun:test";
import {
  browserAvailable,
  fixtureUrl,
  forceStates,
  waitForBrowser,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

const FIXTURE = fixtureUrl("tests/browser/nav-list-actions.html");
const TIMEOUT = 60_000;
const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

const PAINT = `(() => {
  const read = (id) => {
    const cs = getComputedStyle(document.getElementById(id));
    return {
      adjust: cs.forcedColorAdjust,
      bg: cs.backgroundColor,
      border: cs.borderTopColor,
      borderStyle: cs.borderTopStyle,
      ink: cs.color,
    };
  };
  return { create: read("create"), more: read("more") };
})()`;

it("forced colors keep the revealed row actions framed", async () => {
  await withBrowserPage(
    FIXTURE,
    async (view) => {
      expect(
        await view.evaluate('getComputedStyle(document.getElementById("group-actions")).opacity'),
      ).toBe("0");
      await forceStates(view, { "#summary": ["hover"] });
      await waitForBrowser(
        view,
        'getComputedStyle(document.getElementById("group-actions")).opacity === "1"',
      );
      const paint = await view.evaluate(PAINT);
      for (const [name, button] of Object.entries(paint)) {
        expect(button.adjust, name).toBe("auto");
        expect(button.borderStyle, name).toBe("solid");
        expect(button.border, name).not.toBe("rgba(0, 0, 0, 0)");
        expect(button.border, name).not.toBe(button.bg);
        expect(button.ink, name).not.toBe(button.bg);
      }
    },
    {
      artifactName: "nav-list-actions-forced",
      mediaFeatures: [{ name: "forced-colors", value: "active" }],
    },
  );
});

it("forced colors keep the touch actions visible and framed", async () => {
  await withBrowserPage(
    FIXTURE,
    async (view) => {
      expect(await view.evaluate('matchMedia("(hover: hover)").matches')).toBe(false);
      expect(
        await view.evaluate('getComputedStyle(document.getElementById("group-actions")).opacity'),
      ).toBe("1");
      const paint = await view.evaluate(PAINT);
      for (const [name, button] of Object.entries(paint)) {
        expect(button.adjust, name).toBe("auto");
        expect(button.borderStyle, name).toBe("solid");
        expect(button.border, name).not.toBe("rgba(0, 0, 0, 0)");
      }
    },
    {
      touch: true,
      artifactName: "nav-list-actions-forced-touch",
      mediaFeatures: [{ name: "forced-colors", value: "active" }],
    },
  );
});
