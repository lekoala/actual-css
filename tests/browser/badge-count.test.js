/*
 * Real-browser geometry of the badge counter.
 *
 * Every badge is at least as wide as it is tall, so a one-character label is a
 * disc. .badge.count tightens the padding so one digit fills exactly that disc
 * at every size and variant, while a longer value grows into a pill. The dot
 * and an icon-only badge keep their own geometry.
 */
import { expect, test } from "bun:test";
import { browserAvailable, fixtureUrl, withBrowserPage } from "../../scripts/utils/browser.js";

const FIXTURE = "tests/browser/badge-count.html";
const TIMEOUT = 60_000;

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

it("a count badge is a disc for one digit and a pill for longer values", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const box = await view.evaluate(`(() => {
      const out = {};
      for (const el of document.querySelectorAll("[id]")) {
        const r = el.getBoundingClientRect();
        out[el.id] = { w: r.width, h: r.height };
      }
      return out;
    })()`);

    for (const id of ["count-one", "count-sm", "count-lg"]) {
      expect(box[id].w, id).toBeCloseTo(box[id].h, 1);
    }
    // The sizes stay distinct: .count does not flatten the scale.
    expect(box["count-sm"].h).toBeLessThan(box["count-one"].h);
    expect(box["count-lg"].h).toBeGreaterThan(box["count-one"].h);
    expect(box["count-long"].w).toBeGreaterThan(box["count-long"].h);
    // A plain badge keeps its roomier pill; the floor never shrinks a label.
    expect(box["plain-one"].w).toBeGreaterThanOrEqual(box["plain-one"].h);
    expect(box["plain-one"].w).toBeGreaterThan(box["count-one"].w);
    expect(box.label.w).toBeGreaterThan(box.label.h);
    expect(box.dot.w).toBeCloseTo(box.dot.h, 1);
    expect(box.dot.w).toBeLessThan(box["count-sm"].w);
    expect(box.icon.w).toBeGreaterThanOrEqual(box.icon.h);
  });
});
