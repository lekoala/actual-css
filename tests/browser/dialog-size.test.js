import { expect } from "bun:test";
import { fixtureUrl } from "../../scripts/utils/browser.js";
import { browserSuite } from "./browser-suite.js";

const { it, withBrowserPage } = await browserSuite();

it("a modal with a direct header fits short forms and scrolls long ones", async () => {
  await withBrowserPage(
    fixtureUrl("tests/browser/dialog-initial-focus.html"),
    async (view) => {
      const result = await view.evaluate(`(async () => {
        const dialog = document.getElementById("modal");
        const form = dialog.querySelector("form");
        const header = document.createElement("header");
        header.textContent = "Rename project";
        dialog.prepend(header);
        dialog.showModal();
        const opening = dialog.offsetHeight;
        await Promise.all(dialog.getAnimations().map(animation => animation.finished));
        const short = dialog.offsetHeight;
        const headerHeight = header.offsetHeight;
        form.querySelector("p").style.minHeight = "150vh";
        return {
          opening,
          short,
          tall: dialog.offsetHeight,
          viewport: innerHeight,
          headerHeight,
          tallHeader: header.offsetHeight,
          overflow: form.scrollHeight - form.clientHeight,
          panelOverflow: dialog.scrollHeight - dialog.clientHeight,
        };
      })()`);
      expect(result.opening).toBe(result.short);
      expect(result.short).toBeLessThan(result.tall);
      expect(result.tall).toBeLessThan(result.viewport);
      expect(result.tallHeader).toBe(result.headerHeight);
      expect(result.overflow).toBeGreaterThan(0);
      expect(result.panelOverflow).toBeLessThanOrEqual(1);
    },
    { width: 390, height: 844 },
  );
});
