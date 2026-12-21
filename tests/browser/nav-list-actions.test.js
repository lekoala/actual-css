/*
 * .nav-list-actions: a row's own buttons beside its link or group, in the li.
 * They overlay the end of the row's first line, the link reserves their room,
 * and a pointer reveals them on the row it is over.
 */
import { expect, test } from "bun:test";
import {
  browserAvailable,
  fixtureUrl,
  forceStates,
  pressKey,
  tabUntil,
  waitForBrowser,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

const FIXTURE = fixtureUrl("tests/browser/nav-list-actions.html");
const TIMEOUT = 60_000;
const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

const GEOMETRY = `(() => {
  const b = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const pad = (id) => {
    const cs = getComputedStyle(document.getElementById(id));
    return { start: parseFloat(cs.paddingInlineStart), end: parseFloat(cs.paddingInlineEnd) };
  };
  return {
    summary: b("summary"), summaryPad: pad("summary"), groupActions: b("group-actions"),
    create: b("create"), more: b("more"),
    link: b("link"), linkPad: pad("link"), label: b("link-label"), linkActions: b("link-actions"),
    single: b("single"), plainPad: pad("plain"),
    line: parseFloat(getComputedStyle(document.getElementById("link")).lineHeight),
  };
})()`;

it("actions overlay the end of the row's first line and the link keeps clear of them", async () => {
  await withBrowserPage(FIXTURE, async (view) => {
    for (const dir of ["ltr", "rtl"]) {
      await view.evaluate(`document.documentElement.dir = "${dir}"`);
      const g = await view.evaluate(GEOMETRY);
      const ltr = dir === "ltr";
      const endGap = (row, button) => (ltr ? row.right - button.right : button.left - row.left);
      // Square buttons, smaller than the row, inset as far from its end as
      // from its top: on the summary's line, not the open group's middle.
      expect(g.create.width, dir).toBe(g.create.height);
      expect(g.create.height, dir).toBeLessThan(g.summary.height);
      expect(Math.abs(endGap(g.summary, g.more) - (g.more.top - g.summary.top)), dir).toBeLessThan(
        0.5,
      );
      expect(Math.abs(g.more.bottom - g.summary.bottom - (g.summary.top - g.more.top)), dir).toBe(
        0,
      );
      // The reserve clears the actions: the summary's content box (chevron
      // included) and the wrapped label end before them.
      const contentEnd = ltr
        ? g.summary.right - g.summaryPad.end
        : g.summary.left + g.summaryPad.end;
      const actionsStart = ltr ? g.groupActions.left : g.groupActions.right;
      expect(ltr ? contentEnd <= actionsStart + 0.5 : contentEnd >= actionsStart - 0.5, dir).toBe(
        true,
      );
      expect(g.label.height, dir).toBeGreaterThan(g.line * 1.5);
      if (ltr) expect(g.label.right).toBeLessThanOrEqual(g.linkActions.left + 0.5);
      else expect(g.label.left).toBeGreaterThanOrEqual(g.linkActions.right - 0.5);
      expect(Math.abs(g.single.top - g.create.top + g.summary.top - g.link.top), dir).toBeLessThan(
        0.5,
      );
      // One more action, one more button of room; a row without actions
      // keeps the link's own padding.
      expect(Math.abs(g.summaryPad.end - g.linkPad.end - g.create.width), dir).toBeLessThan(0.5);
      expect(g.plainPad.end, dir).toBe(g.plainPad.start);
    }
  });
});

const OPACITY = (id) => `getComputedStyle(document.getElementById("${id}")).opacity`;
const shown = (view, id, value) =>
  waitForBrowser(view, `${OPACITY(id)} === "${value}"`).then(() => true);

it("a pointer reveals the actions of the row it is over, not of its group", async () => {
  await withBrowserPage(FIXTURE, async (view) => {
    expect(await view.evaluate(OPACITY("group-actions"))).toBe("0");

    await forceStates(view, { "#summary": ["hover"] });
    expect(await shown(view, "group-actions", "1")).toBe(true);
    expect(await view.evaluate(OPACITY("link-actions"))).toBe("0");

    // A nested row of the open group is not the group's row.
    await forceStates(view, { "#child": ["hover"] });
    expect(await shown(view, "group-actions", "0")).toBe(true);

    await forceStates(view, { "#link": ["hover"] });
    expect(await shown(view, "link-actions", "1")).toBe(true);

    // On the actions the pointer leaves the link: the row keeps its hover.
    await forceStates(view, { "#summary": ["hover"] });
    const hovered = await view.evaluate(
      'getComputedStyle(document.getElementById("summary")).backgroundColor',
    );
    await forceStates(view, { "#group-actions": ["hover"] });
    expect(await shown(view, "group-actions", "1")).toBe(true);
    expect(
      await view.evaluate('getComputedStyle(document.getElementById("summary")).backgroundColor'),
    ).toBe(hovered);
    expect(hovered).not.toBe("rgba(0, 0, 0, 0)");

    // An open menu keeps them while the pointer is in it.
    await forceStates(view, {});
    await view.evaluate('document.getElementById("more").setAttribute("aria-expanded", "true")');
    expect(await shown(view, "group-actions", "1")).toBe(true);
  });
});

it("keyboard focus reveals the actions, which stay in the tab order", async () => {
  await withBrowserPage(FIXTURE, async (view) => {
    expect(await tabUntil(view, 'document.activeElement.id === "summary"')).toBe(true);
    expect(await shown(view, "group-actions", "1")).toBe(true);
    await pressKey(view, "Tab");
    expect(await view.evaluate("document.activeElement.id")).toBe("child");
    expect(await shown(view, "group-actions", "0")).toBe(true);
    await pressKey(view, "Tab");
    expect(await view.evaluate("document.activeElement.id")).toBe("create");
    expect(await shown(view, "group-actions", "1")).toBe(true);
  });
});

it("without hover the actions are always shown", async () => {
  await withBrowserPage(FIXTURE, async (view) => {
    // setEmulatedMedia ignores hover; touch emulation is what flips it.
    await view.cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    expect(await view.evaluate('matchMedia("(hover: hover)").matches')).toBe(false);
    expect(await view.evaluate(OPACITY("group-actions"))).toBe("1");
    expect(await view.evaluate(OPACITY("link-actions"))).toBe("1");
  });
});
