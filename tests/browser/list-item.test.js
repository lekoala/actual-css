/*
 * Real-browser .list row region contract, driven over Bun.WebView.
 *
 * .list documents "optional leading and trailing regions", and a fixed
 * `auto minmax(0, 1fr) auto` grid could not deliver that: a row with no
 * leading region put its content in the leading track and handed the flexible
 * track to the trailing control, so a label took the row's free space and a
 * switch sat next to it instead of on the end edge. The row is flex, which is
 * what makes an absent region cost neither a track nor a gap — that is the
 * property under test here, measured rather than asserted from the source.
 */
import { expect, test } from "bun:test";
import {
  browserAvailable,
  fixtureUrl,
  forceStates,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

const FIXTURE = "tests/browser/list-item.html";
const DENSITY_FIXTURE = "tests/browser/list-density.html";
const TIMEOUT = 60_000;
const GAP = 16;

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Every region's edges, rounded, relative to the viewport. */
const measure = (view) =>
  view.evaluate(`(() => {
    const box = (id) => {
      const el = document.getElementById(id);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) };
    };
    return {
      row: box("all-three"),
      allThree: { leading: box("all-three-leading"), content: box("all-three-content"), trailing: box("all-three-trailing") },
      noLeading: { row: box("no-leading"), content: box("no-leading-content"), trailing: box("no-leading-trailing") },
      noTrailing: { row: box("no-trailing"), leading: box("no-trailing-leading"), content: box("no-trailing-content") },
      contentOnly: { row: box("content-only"), content: box("content-only-content") },
    };
  })()`);

it("a row places leading, content and trailing on their own edges", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await view.cdp("Emulation.setDeviceMetricsOverride", {
        width: 900,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(150);

      const { row, allThree } = await measure(view);

      // Leading on the start edge, content one gap after it, trailing on the end.
      expect(allThree.leading.left).toBe(row.left);
      expect(allThree.content.left).toBe(allThree.leading.right + GAP);
      expect(allThree.trailing.right).toBe(row.right);

      // The content region takes the free space, not the trailing control.
      expect(allThree.content.right).toBe(allThree.trailing.left - GAP);
    },
    { artifactName: "list-item-three-regions" },
  );
});

it("a row with no leading region costs neither a track nor a gap", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await view.cdp("Emulation.setDeviceMetricsOverride", {
        width: 900,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(150);

      const { noLeading } = await measure(view);

      // The content starts on the row's own start edge: no empty leading
      // track, and no gap standing in for one.
      expect(noLeading.content.left).toBe(noLeading.row.left);

      // The switch stays on the end edge and keeps its own width, so the
      // label and its description get everything else.
      expect(noLeading.trailing.right).toBe(noLeading.row.right);
      expect(noLeading.content.right).toBe(noLeading.trailing.left - GAP);
      expect(noLeading.content.width).toBe(noLeading.row.width - noLeading.trailing.width - GAP);
    },
    { artifactName: "list-item-no-leading" },
  );
});

it("regions center by default and .items-start on the row or the list tops them", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      // Vertical centers and tops of the three regions, per row.
      const rows = await view.evaluate(`(() => {
        const read = (id) => {
          const row = document.getElementById(id);
          const [leading, content, trailing] = [...row.children].map((el) => el.getBoundingClientRect());
          const mid = (r) => Math.round(r.top + r.height / 2);
          return {
            mids: [mid(leading), mid(content), mid(trailing)],
            tops: [leading.top, content.top, trailing.top].map(Math.round),
          };
        };
        return { byDefault: read("align-default"), row: read("align-row"), list: read("align-list") };
      })()`);

      const [leadMid, contentMid, trailMid] = rows.byDefault.mids;
      expect(leadMid).toBe(contentMid);
      expect(trailMid).toBe(contentMid);

      // The opt-out must win over the row selector, from either level.
      for (const { tops } of [rows.row, rows.list]) {
        expect(tops[0]).toBe(tops[1]);
        expect(tops[2]).toBe(tops[1]);
      }
    },
    { artifactName: "list-item-alignment" },
  );
});

it("a narrow row wraps its trailing region instead of breaking a word", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const narrow = await view.evaluate(`(() => {
        const rect = (id) => {
          const { top, right, bottom, left } = document.getElementById(id).getBoundingClientRect();
          return { top, right, bottom, left };
        };
        const lines = (id) => {
          const range = document.createRange();
          range.selectNodeContents(document.getElementById(id));
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        };
        const text = document.getElementById("truncated-text");
        return {
          wordLines: lines("word-title"),
          word: rect("word-title"),
          wordTrailing: rect("word-trailing"),
          wordRow: rect("word"),
          prose: rect("prose-content"),
          proseTrailing: rect("prose-trailing"),
          token: rect("token-content"),
          tokenRow: rect("token"),
          truncated: rect("truncated-text"),
          truncatedTrailing: rect("truncated-trailing"),
          clipped: text.scrollWidth > text.clientWidth,
        };
      })()`);

      // The word keeps one line; the control moves below it, on the end edge.
      expect(narrow.wordLines).toBe(1);
      expect(narrow.wordTrailing.top).toBeGreaterThanOrEqual(narrow.word.bottom);
      expect(Math.round(narrow.wordTrailing.right)).toBe(Math.round(narrow.wordRow.right));

      // Prose has no word as wide as the room left, so it wraps beside the switch.
      expect(narrow.proseTrailing.left).toBeGreaterThanOrEqual(narrow.prose.right);

      // An unbreakable token breaks inside the row rather than widening it.
      expect(narrow.token.right).toBeLessThanOrEqual(narrow.tokenRow.right);

      // Truncated text gives up its width: it ellipsizes beside the time.
      expect(narrow.clipped).toBe(true);
      expect(narrow.truncatedTrailing.left).toBeGreaterThanOrEqual(narrow.truncated.right);
    },
    { artifactName: "list-item-narrow" },
  );
});

it("a row with no trailing region lets its content reach the end edge", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await view.cdp("Emulation.setDeviceMetricsOverride", {
        width: 900,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(150);

      const { noTrailing, contentOnly } = await measure(view);

      expect(noTrailing.leading.left).toBe(noTrailing.row.left);
      expect(noTrailing.content.left).toBe(noTrailing.leading.right + GAP);
      expect(noTrailing.content.right).toBe(noTrailing.row.right);

      // Content alone spans the whole row.
      expect(contentOnly.content.left).toBe(contentOnly.row.left);
      expect(contentOnly.content.right).toBe(contentOnly.row.right);
    },
    { artifactName: "list-item-no-trailing" },
  );
});

it("keeps rhythm classes outside the row while density still retunes it", async () => {
  await withBrowserPage(fixtureUrl(DENSITY_FIXTURE), async (view) => {
    const gaps = await view.evaluate(`(() => {
      const gap = (id) => getComputedStyle(document.querySelector('#' + id + ' .list-item')).columnGap;
      return {
        byDefault: gap("default-list"),
        loose: gap("loose-list"),
        compact: gap("compact-list"),
        spacious: gap("spacious-list"),
        override: gap("override-list"),
      };
    })()`);

    expect(gaps).toEqual({
      byDefault: "12px",
      loose: "12px",
      compact: "8px",
      spacious: "24px",
      override: "20px",
    });
  });
});

it("keeps the row hover when a sibling control is hovered", async () => {
  await withBrowserPage(fixtureUrl(DENSITY_FIXTURE), async (view) => {
    const background = () =>
      view.evaluate(
        `getComputedStyle(document.querySelector("#hover-row .list-item")).backgroundColor`,
      );
    const resting = await background();

    expect(await forceStates(view, { "#hover-row": ["hover"] })).toBe(1);

    const hovered = await background();
    expect(hovered).not.toBe(resting);
    expect(hovered).toBe(
      await view.evaluate(`(() => {
        const probe = document.createElement("div");
        probe.style.background = "var(--surface-subtle)";
        document.body.append(probe);
        return getComputedStyle(probe).backgroundColor;
      })()`),
    );
  });
});
