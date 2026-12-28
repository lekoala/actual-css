/*
 * Real-browser geometry of the badge counter.
 *
 * Every badge is at least as wide as it is tall, so a one-character label is a
 * disc. .badge.count tightens the padding so one digit fills exactly that disc
 * at every size and variant, while a longer value grows into a pill. The dot
 * and an icon-only badge keep their own geometry. Overlaid on an .indicator,
 * a count is compact and overhangs its container.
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

it("showing a count preserves the height of every button size", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const sizes =
      await view.evaluate(`Array.from(document.querySelectorAll("#buttons button"), button => {
      const height = () => button.getBoundingClientRect().height;
      const plain = height();
      const badge = document.createElement("span");
      badge.className = "badge count";
      button.append(badge);
      const counts = ["1", "12", "99+"].map(value => {
        badge.textContent = value;
        return height();
      });
      badge.classList.add("indicator-item");
      const overlay = badge.getBoundingClientRect().height;
      return { plain, counts, overlay, reference: document.getElementById("overlay-long").getBoundingClientRect().height };
    })`);
    expect(sizes).toHaveLength(3);
    for (const { plain, counts, overlay, reference } of sizes) {
      expect(counts).toEqual([plain, plain, plain]);
      expect(overlay).toBe(reference);
    }
  });
});

it("an overlaid count is compact and never clamped to its indicator", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const box = await view.evaluate(`(() => {
      const out = {};
      for (const el of document.querySelectorAll("[id]")) {
        const r = el.getBoundingClientRect();
        out[el.id] = { w: r.width, h: r.height, overflow: el.scrollWidth - el.clientWidth };
      }
      return out;
    })()`);

    // The flow guard (max-inline-size: 100%) once resolved against the
    // glyph and squeezed 99+ into its width.
    expect(box["overlay-long"].w).toBeGreaterThan(box.glyph.w);
    expect(box["overlay-long"].overflow).toBeLessThanOrEqual(0);
    expect(box["overlay-one"].h).toBeLessThan(box["count-sm"].h);
    expect(box["overlay-one"].w).toBeCloseTo(box["overlay-one"].h, 1);
    // A size class still wins over the overlay default.
    expect(box["overlay-lg"].h).toBeCloseTo(box["count-lg"].h, 1);
  });
});

/* Where text-box is supported, the digits' ink is centred in the disc; the
   em box centring it replaces left them about 1px low. */
it("a count centres its digits, not the font's em box", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const result = await view.evaluate(`(() => {
      const ctx = document.createElement("canvas").getContext("2d");
      const offsets = {};
      for (const id of ["count-one", "count-sm", "count-lg", "overlay-one"]) {
        const el = document.getElementById(id);
        const cs = getComputedStyle(el);
        ctx.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
        const m = ctx.measureText(el.textContent);
        // The text range spans the font's ascent + descent box.
        const range = document.createRange();
        range.selectNodeContents(el);
        const baseline = range.getBoundingClientRect().top + m.fontBoundingBoxAscent;
        const ink = baseline - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
        const r = el.getBoundingClientRect();
        offsets[id] = ink - (r.top + r.height / 2);
      }
      return { trims: CSS.supports("text-box", "trim-both cap alphabetic"), offsets };
    })()`);

    if (!result.trims) return;
    for (const [id, offset] of Object.entries(result.offsets)) {
      expect(Math.abs(offset), id).toBeLessThan(0.35);
    }
  });
});
