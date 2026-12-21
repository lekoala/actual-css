/*
 * Real-browser contract for the shared variants on .avatar.
 *
 * .solid/.soft/.outline/.surface reach the avatar through --ui-*, so a tinted
 * icon disc is `.avatar.primary.soft`. A treatment on an ancestor stops at the
 * avatar boundary, the rim is an inset shadow (an image covers it instead of
 * being shrunk), the stack keeps its opaque base under a translucent tint, and
 * an icon reads at half the disc.
 */
import { expect, test } from "bun:test";
import { browserAvailable, fixtureUrl, withBrowserPage } from "../../scripts/utils/browser.js";

const FIXTURE = "tests/browser/avatar-variants.html";
const TIMEOUT = 60_000;

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

const read = (view) =>
  view.evaluate(`(() => {
    const out = {};
    for (const el of document.querySelectorAll("[id]")) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      out[el.id] = {
        z: cs.zIndex,
        bg: cs.backgroundColor,
        image: cs.backgroundImage,
        shadow: cs.boxShadow,
        color: cs.color,
        fontSize: parseFloat(cs.fontSize),
        w: r.width,
      };
    }
    return out;
  })()`);

const alpha = (color) => {
  const match = color.match(/[\d.]+(?=\)$)/);
  return color.includes("/") || color.startsWith("rgba") ? Number(match?.[0]) : 1;
};

it("shared variants tint the avatar; an ancestor's treatment does not", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const s = await read(view);

    // .soft is a translucent tint with the soft ink, distinct from the solid intent.
    expect(alpha(s.soft.bg)).toBeLessThan(1);
    expect(s.soft.bg).not.toBe(s.intent.bg);
    expect(s.soft.color).not.toBe(s.intent.color);
    // .outline has no fill and draws its rim as an inset shadow.
    expect(alpha(s.outline.bg)).toBe(0);
    expect(s.outline.shadow).toContain("inset");
    expect(s.outline.shadow).not.toMatch(/^rgba\(0, 0, 0, 0\)/);
    // The resting disc is a tint, so it still shades a surface of the
    // --surface-subtle step it used to paint opaquely.
    expect(alpha(s.plain.bg)).toBeLessThan(1);
    // The default avatar draws no visible rim.
    expect(s.plain.shadow).toMatch(/^rgba\(0, 0, 0, 0\)/);
    // A .card.soft.primary around it leaves the avatar as it is elsewhere.
    expect(s["in-soft-card"].bg).toBe(s.plain.bg);
    expect(s["in-soft-card"].color).toBe(s.plain.color);
  });
});

it("a stacked tint keeps its opaque base and an outline keeps its rim", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const s = await read(view);

    expect(alpha(s["stacked-soft"].bg)).toBe(1);
    expect(s["stacked-soft"].image).toContain("gradient");
    expect(s["stacked-outline"].shadow).toContain("inset");
    // Two shadows: the separating ring and the rim.
    expect(s["stacked-outline"].shadow.split("px,").length).toBeGreaterThan(1);
  });
});

it("a pressed avatar keeps its fill and wears the selected ring", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const s = await read(view);
    const selected = s.selected.color;

    for (const id of ["filter-on", "toggle-on"]) {
      expect(s[id].shadow, id).toContain(selected);
    }
    expect(s["filter-off"].shadow).not.toContain(selected);
    // The fill is the person's colour, pressed or not.
    expect(s["filter-on"].bg).toBe(s["filter-off"].bg);
    // Raised over its neighbour, so the ring is not cut by the overlap.
    expect(s["filter-on"].z).toBe("1");
  });
});

it("an icon reads at half the disc", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const s = await read(view);

    expect(s["soft-svg"].w).toBeCloseTo(s.soft.w / 2, 1);
    expect(s["font-glyph"].fontSize).toBeCloseTo(s["font-icon"].w / 2, 1);
  });
});
