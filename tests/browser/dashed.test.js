/*
 * Real-browser contract for the .dashed stroke and the .chat-event row.
 *
 * .dashed restyles a border a treatment already draws: it must not leak to a
 * nested button or rule, must not give a frameless .btn.link a box, and on a
 * .list-item it draws a slot frame whose edges no row divider may replace or
 * double. .chat-event is a neutral centered line between message rows.
 */
import { expect, test } from "bun:test";
import { browserAvailable, fixtureUrl, withBrowserPage } from "../../scripts/utils/browser.js";

const FIXTURE = "tests/browser/dashed.html";
const TIMEOUT = 60_000;

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

/** Border style and width per side, plus a few rects, for each id. */
const read = (view, ids) =>
  view.evaluate(`(() => {
    const out = {};
    for (const id of ${JSON.stringify(ids)}) {
      const el = document.getElementById(id);
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      out[id] = {
        top: cs.borderTopStyle, topWidth: parseFloat(cs.borderTopWidth),
        right: cs.borderRightStyle, bottom: cs.borderBottomStyle,
        width: parseFloat(cs.borderLeftWidth),
        left: Math.round(r.left), rectRight: Math.round(r.right),
        center: Math.round(r.left + r.width / 2),
        color: cs.color, fontSize: parseFloat(cs.fontSize),
        marginTop: parseFloat(cs.marginTop),
      };
    }
    return out;
  })()`);

it(".dashed restyles the element's own border and never its descendants'", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const s = await read(view, [
      "card",
      "nested-btn",
      "nested-hr",
      "btn",
      "link",
      "badge",
      "hr",
      "dotted",
    ]);

    expect(s.card.top).toBe("dashed");
    expect(s.btn.top).toBe("dashed");
    expect(s.badge.top).toBe("dashed");
    expect(s.hr.top).toBe("dashed");
    expect(s.dotted.top).toBe("dotted");

    // Not inherited: the card's controls and rule keep a solid line.
    expect(s["nested-btn"].top).toBe("solid");
    expect(s["nested-hr"].top).toBe("solid");

    // A frameless link stays frameless.
    expect(s.link.width).toBe(0);
  });
});

it("a dashed row draws a whole frame and no divider touches it", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const s = await read(view, [
      "w2",
      "w2-row",
      "w3",
      "w4",
      "w4-row",
      "w5",
      "w5-row",
      "d2",
      "d3",
      "d4",
    ]);

    for (const row of ["w2-row", "w4-row", "w5-row", "d2", "d3"]) {
      expect([s[row].top, s[row].right, s[row].bottom]).toEqual(["dashed", "dashed", "dashed"]);
      expect(s[row].topWidth).toBe(2);
    }

    // Wrapped form: the li dividers around a dashed row are gone, including
    // between two consecutive dashed rows.
    for (const li of ["w2", "w3", "w4", "w5"]) expect(s[li].topWidth).toBe(0);

    // Direct form: the plain row after a dashed one drops its divider.
    expect(s.d4.topWidth).toBe(0);
  });
});

it("inside .grouped the frame takes the gutter and the content keeps its axis", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const s = await read(view, ["direct", "d1-text", "d2", "d2-text"]);

    expect(s.d2.left).toBeGreaterThan(s.direct.left);
    expect(s["d2-text"].left).toBe(s["d1-text"].left);
  });
});

it("a chat event is a centered muted line, framed only by a variant", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const s = await read(view, ["event", "framed", "plain-chat", "plain"]);
    const muted = await view.evaluate(`(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--text-muted)";
      document.body.append(probe);
      return getComputedStyle(probe).color;
    })()`);

    expect(s.event.color).toBe(muted);
    expect(s.framed.color).toBe(muted);
    expect(s.event.center).toBe(s["plain-chat"].center);
    expect(s.framed.top).toBe("dashed");
    expect(s.framed.width).toBeGreaterThan(0);

    // An unpainted message sits in the message column without its UA margin.
    expect(s.plain.marginTop).toBe(0);
    expect(s.plain.left).toBe(s["plain-chat"].left);
  });
});
