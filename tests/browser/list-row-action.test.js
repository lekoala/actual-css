/*
 * Application recipe contract: a navigable list row with an independent
 * trailing action. Subgrid lets the link cover the whole row while the action's
 * own label sizes the track it reserves.
 */
import { expect } from "bun:test";
import { fixtureUrl } from "../../scripts/utils/browser.js";
import { browserSuite } from "./browser-suite.js";

const FIXTURE = "tests/browser/list-row-action.html";
const { it, setViewport, withBrowserPage } = await browserSuite();

const MEASURE = `
  const read = (id) => {
    const row = document.getElementById(id);
    const link = row.querySelector(".list-item");
    const main = row.querySelector(".record-row-main");
    const action = row.querySelector(".record-row-action");
    const button = row.querySelector(".btn");
    const rect = (el) => el.getBoundingClientRect();
    const hit = (x, y) => {
      const el = document.elementFromPoint(x, y);
      return {
        inLink: Boolean(el?.closest("a.list-item")),
        inButton: Boolean(el?.closest("button")),
      };
    };
    const rowBox = rect(row);
    const linkBox = rect(link);
    const mainBox = rect(main);
    const buttonBox = rect(button);
    return {
      linkEndDelta: rowBox.right - linkBox.right,
      mainToButton: buttonBox.left - mainBox.right,
      buttonToRowEnd: rowBox.right - buttonBox.right,
      buttonWidth: buttonBox.width,
      overlap: mainBox.right > buttonBox.left,
      gutterHit: hit(buttonBox.left - 4, buttonBox.top + buttonBox.height / 2),
      buttonHit: hit(
        buttonBox.left + buttonBox.width / 2,
        buttonBox.top + buttonBox.height / 2,
      ),
      linkDisplay: getComputedStyle(link).display,
    };
  };
`;

const measure = (view) =>
  view.evaluate(`(() => {
    ${MEASURE}
    return {
      short: read("short-row"),
      long: read("long-row"),
      icon: read("icon-row"),
      fallback: read("fallback-row"),
    };
  })()`);

function expectEnhancedRow(row) {
  expect(row.linkEndDelta).toBeCloseTo(0, 0);
  expect(row.mainToButton).toBeCloseTo(12, 0);
  expect(row.buttonToRowEnd).toBeCloseTo(16, 0);
  expect(row.overlap).toBe(false);
  expect(row.gutterHit).toEqual({ inLink: true, inButton: false });
  expect(row.buttonHit).toEqual({ inLink: false, inButton: true });
  expect(row.linkDisplay).toBe("grid");
}

it("sizes the reserved track to each trailing action", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const rows = await measure(view);

    expectEnhancedRow(rows.short);
    expectEnhancedRow(rows.long);
    expectEnhancedRow(rows.icon);
    expect(rows.long.buttonWidth).toBeGreaterThan(rows.short.buttonWidth + 20);
    expect(rows.icon.buttonWidth).toBeLessThan(rows.short.buttonWidth);
  });
});

it("keeps the geometry intact on a narrow row", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await setViewport(view, { width: 390 });
      const rows = await measure(view);

      expectEnhancedRow(rows.short);
      expectEnhancedRow(rows.long);
      expectEnhancedRow(rows.icon);
    },
    { width: 1100 },
  );
});

it("degrades without overlap when subgrid is unavailable", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const { fallback } = await measure(view);

    expect(fallback.linkEndDelta).toBeCloseTo(fallback.buttonWidth + 28, 0);
    expect(fallback.overlap).toBe(false);
    expect(fallback.gutterHit).toEqual({ inLink: false, inButton: false });
    expect(fallback.buttonHit).toEqual({ inLink: false, inButton: true });
    expect(fallback.linkDisplay).toBe("flex");
  });
});
