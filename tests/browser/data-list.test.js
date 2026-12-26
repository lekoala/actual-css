/*
 * The term and value columns share a container too narrow for both. Containers
 * are sized from the measured term, so the assertions hold with any font.
 */
import { expect } from "bun:test";
import { fixtureUrl } from "../../scripts/utils/browser.js";
import { browserSuite } from "./browser-suite.js";

const { it, withBrowserPage } = await browserSuite();

it("a long term leaves room for its value, and a term that fits stays on one line", async () => {
  await withBrowserPage(fixtureUrl("tests/browser/data-list.html"), async (view) => {
    const result = await view.evaluate(`(() => {
      const measure = (id, ratio) => {
        const box = document.getElementById(id);
        const list = box.querySelector("dl");
        const term = list.querySelector("dt");
        const value = list.querySelector("dd");
        term.style.cssText = "inline-size: max-content";
        const natural = term.getBoundingClientRect();
        term.style.cssText = "";
        if (ratio) box.style.inlineSize = natural.width * ratio + "px";
        const termRect = term.getBoundingClientRect();
        const valueRect = value.getBoundingClientRect();
        return {
          overflows: list.scrollWidth > list.clientWidth,
          termOverflows: term.scrollWidth > term.clientWidth,
          termWraps: termRect.height > natural.height * 1.5,
          valueShare: valueRect.width / list.clientWidth,
          fillsRow: Math.abs(valueRect.right - list.getBoundingClientRect().right) < 1,
        };
      };
      return { long: measure("long", 1), snug: measure("snug"), word: measure("word", 1.5) };
    })()`);

    expect(result.long).toMatchObject({ overflows: false, termWraps: true, fillsRow: true });
    expect(result.long.valueShare).toBeGreaterThan(0.2);
    expect(result.snug).toMatchObject({ overflows: false, termWraps: false, fillsRow: true });
    // An unbreakable term keeps its width rather than running over the value.
    expect(result.word).toMatchObject({ termOverflows: false, fillsRow: true });
  });
});
