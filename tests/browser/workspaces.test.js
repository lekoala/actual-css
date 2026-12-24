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
        const content = row.querySelector(".list-item-content");
        const action = row.querySelector(".ws-row-action");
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
        const actionBox = rect(action);
        const buttonBox = rect(button);
        return {
          contentToActionGap: actionBox.left - rect(content).right,
          actionToRowEnd: rowBox.right - actionBox.right,
          buttonInsideAction:
            buttonBox.left >= actionBox.left && buttonBox.right <= actionBox.right,
          verticallyCentered:
            Math.abs((buttonBox.top + buttonBox.bottom) / 2 - (rowBox.top + rowBox.bottom) / 2) < 1,
          gutterHit: hit(actionBox.left + 2, rowBox.top + 2),
          buttonHit: hit(
            buttonBox.left + buttonBox.width / 2,
            buttonBox.top + buttonBox.height / 2,
          ),
        };
      })()`);

      expect(state).toEqual({
        contentToActionGap: 12,
        actionToRowEnd: 12,
        buttonInsideAction: true,
        verticallyCentered: true,
        gutterHit: { inLink: true, inButton: false },
        buttonHit: { inLink: false, inButton: true },
      });
    },
    { sourceCss: true },
  );
});
