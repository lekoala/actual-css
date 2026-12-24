import { expect, test } from "bun:test";
import { browserAvailable, fixtureUrl, withBrowserPage } from "../../scripts/utils/browser.js";

const it = (await browserAvailable()) ? test : test.skip;
const PAGE = fixtureUrl("demo/templates/workspaces.html");

it("keeps the row navigable beside an independent trailing action", async () => {
  await withBrowserPage(
    PAGE,
    async (view) => {
      const state = await view.evaluate(`(() => {
        const row = document.querySelector(".ws-record-row");
        const link = row.querySelector(".list-item");
        const main = row.querySelector(".ws-row-main");
        const button = row.querySelector(".ws-row-action .btn");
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
          linkDisplay: getComputedStyle(link).display,
          verticallyCentered:
            Math.abs((buttonBox.top + buttonBox.bottom) / 2 - (rowBox.top + rowBox.bottom) / 2) < 1,
          gutterHit: hit(buttonBox.left - 4, buttonBox.top + buttonBox.height / 2),
          buttonHit: hit(
            buttonBox.left + buttonBox.width / 2,
            buttonBox.top + buttonBox.height / 2,
          ),
        };
      })()`);

      expect(state.linkEndDelta).toBeCloseTo(0, 0);
      expect(state.mainToButton).toBeCloseTo(12, 0);
      expect(state.buttonToRowEnd).toBeCloseTo(12, 0);
      expect(state.linkDisplay).toBe("grid");
      expect(state.verticallyCentered).toBe(true);
      expect(state.gutterHit).toEqual({ inLink: true, inButton: false });
      expect(state.buttonHit).toEqual({ inLink: false, inButton: true });
    },
    { sourceCss: true },
  );
});
