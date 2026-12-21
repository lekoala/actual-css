/*
 * Real-browser contract for the three presentations of one .app-nav landmark:
 * bottom bar below 48rem, labelled side navigation above, and the icon rail an
 * application selects with data-nav="rail" on .app-layout. Tiles are links and
 * buttons; a direct-child header and footer exist in the side presentations
 * only. See docs/design-notes/app-navigation-presentations.md.
 */
import { expect } from "bun:test";
import { fixtureUrl } from "../../scripts/utils/browser.js";
import { browserSuite } from "./browser-suite.js";

const FIXTURE = "tests/browser/app-nav-presentations.html";
const NARROW = { width: 400, height: 800 };
const WIDE = { width: 1100, height: 900 };

const { it, accessibleName, hoverSelector, pressKey, setViewport, tabUntil, withBrowserPage } =
  await browserSuite();

const READ = `(() => {
  const box = (id) => {
    const el = document.getElementById(id);
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom,
      display: cs.display, font: cs.fontFamily, size: cs.fontSize,
      bg: cs.backgroundColor, ink: cs.color,
    };
  };
  const nav = document.getElementById("nav");
  return {
    nav: { ...box("nav"), padEnd: parseFloat(getComputedStyle(nav).paddingBlockEnd),
      scroll: nav.scrollHeight, client: nav.clientHeight, overflow: getComputedStyle(nav).overflowY },
    header: box("nav-header"),
    brand: box("brand"),
    action: box("action"),
    topbar: box("topbar-control"),
    topbarBottom: document.querySelector(".topbar").getBoundingClientRect().bottom,
    footer: box("nav-footer"),
    current: box("current"),
    currentLabel: box("current-label"),
    link: box("link"),
    linkIcon: box("link-icon"),
    linkLabel: box("link-label"),
    count: box("count"),
    more: box("more"),
    disabled: box("disabled"),
    rail: parseFloat(getComputedStyle(document.getElementById("layout")).getPropertyValue("--app-nav-rail-size"))
      * parseFloat(getComputedStyle(document.documentElement).fontSize),
  };
})()`;

const setRail = (view) =>
  view.evaluate('document.getElementById("layout").setAttribute("data-nav", "rail")');

it("the bottom bar shows destinations only and ignores the rail preference", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await setRail(view);
      const g = await view.evaluate(READ);
      expect(g.header.display).toBe("none");
      expect(g.footer.display).toBe("none");
      // Buttons are tiles with the links' geometry and type.
      expect(g.more.w).toBe(g.link.w);
      expect(g.more.h).toBe(g.link.h);
      expect(g.more.font).toBe(g.link.font);
      expect(g.more.size).toBe(g.link.size);
      // data-nav="rail" is a desktop preference: labels stay visible here.
      expect(g.currentLabel.w).toBeGreaterThan(1);
    },
    { ...NARROW, artifactName: "app-nav-presentations-bar" },
  );
});

// Tiles stretch to the bar's row: centring their content raised the icon of a
// tile whose caption wraps above the others'.
it("bar icons share one line when a caption wraps", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const g = await view.evaluate(`(() => {
        const label = document.getElementById("link-label");
        const line = label.getBoundingClientRect().height;
        label.textContent = "Notification settings";
        const y = (s) => document.querySelector(s).getBoundingClientRect().y;
        return {
          wrapped: label.getBoundingClientRect().height > line * 1.5,
          current: y("#current > [aria-hidden]"), link: y("#link-icon"),
        };
      })()`);
      expect(g.wrapped).toBe(true);
      expect(g.link).toBe(g.current);
    },
    { ...NARROW, artifactName: "app-nav-presentations-bar-wrap" },
  );
});

it("side navigation puts the header first and the footer at the block end", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const g = await view.evaluate(READ);
      expect(g.header.display).toBe("grid");
      expect(g.header.bottom).toBeLessThanOrEqual(g.current.y);
      expect(g.footer.y).toBeGreaterThan(g.disabled.bottom);
      expect(Math.abs(g.footer.bottom + g.nav.padEnd - g.nav.bottom)).toBeLessThan(1);
      expect(g.more.w).toBe(g.link.w);
      expect(g.more.x).toBe(g.link.x);
    },
    { ...WIDE, artifactName: "app-nav-presentations-side" },
  );
});

// The nav spans both rows and cannot read the topbar's height: one shared
// band keeps the brand on the topbar's line and the first destination level
// with the main region, whatever a primary action adds below the brand.
it("the header's brand shares the topbar band, destinations start below it", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      for (const rail of [false, true]) {
        if (rail) await setRail(view);
        const g = await view.evaluate(READ);
        const centre = (b) => b.y + b.h / 2;
        expect(Math.abs(centre(g.brand) - centre(g.topbar))).toBeLessThan(1);
        expect(g.action.y).toBeGreaterThanOrEqual(g.topbarBottom);
        expect(g.current.y).toBeGreaterThan(g.topbarBottom);
      }
    },
    { ...WIDE, artifactName: "app-nav-presentations-band" },
  );
});

// An application without global actions hides the topbar on desktop: its row
// collapses, the main region starts at the top, and the band stays the nav
// header's, for the application to size against its own first row.
it("a hidden topbar collapses its row without moving the side navigation", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await view.evaluate('document.querySelector(".topbar").style.display = "none"');
      const g = await view.evaluate(READ);
      const main = await view.evaluate(
        'document.querySelector(".app-main").getBoundingClientRect().top',
      );
      expect(main).toBe(0);
      expect(g.header.y).toBe(0);
      expect(g.current.y).toBeGreaterThan(g.header.bottom - 1);
    },
    { ...WIDE, artifactName: "app-nav-presentations-no-topbar" },
  );
});

// The brand's place decides the corner: without a nav header the topbar is a
// global bar over the navigation, in the sidebar and on the rail alike.
it("without a nav header the topbar spans the navigation", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const before = await view.evaluate(READ);
      expect(before.nav.y).toBe(0);

      await view.evaluate('document.getElementById("nav-header").remove()');
      for (const rail of [false, true]) {
        if (rail) await setRail(view);
        const g = await view.evaluate(`(() => {
          const r = (s) => document.querySelector(s).getBoundingClientRect().toJSON();
          return { topbar: r(".topbar"), nav: r(".app-nav"), main: r(".app-main") };
        })()`);
        expect(g.topbar.x).toBe(g.nav.x);
        expect(g.topbar.right).toBe(g.main.right);
        expect(g.nav.y).toBe(g.topbar.bottom);
        expect(g.main.y).toBe(g.topbar.bottom);
        expect(g.main.x).toBe(g.nav.right);
        if (rail) expect(g.nav.width).toBe(before.rail);
      }
    },
    { ...WIDE, artifactName: "app-nav-presentations-global-topbar" },
  );
});

it("a short viewport scrolls the side navigation instead of overlapping it", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await setViewport(view, { width: WIDE.width, height: 240 });
      const g = await view.evaluate(READ);
      expect(g.nav.overflow).toBe("auto");
      expect(g.nav.scroll).toBeGreaterThan(g.nav.client);
      expect(g.footer.y).toBeGreaterThanOrEqual(g.disabled.bottom);
      expect(g.disabled.h).toBe(g.link.h);
    },
    { ...WIDE, artifactName: "app-nav-presentations-short" },
  );
});

// A visible caption names the tile for everyone and needs no tooltip; an
// icon-only rail left that as an open question.
it("the rail captions each centred icon", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await setRail(view);
      const g = await view.evaluate(READ);
      const navSize = await view.evaluate(
        'getComputedStyle(document.getElementById("nav")).fontSize',
      );
      const centre = (b) => b.x + b.w / 2;
      expect(g.nav.w).toBe(g.rail);
      expect(Math.abs(centre(g.linkIcon) - centre(g.link))).toBeLessThan(1);
      expect(Math.abs(centre(g.linkLabel) - centre(g.link))).toBeLessThan(1);
      expect(g.linkLabel.w).toBeGreaterThan(1);
      expect(g.linkLabel.y).toBeGreaterThanOrEqual(g.linkIcon.bottom);
      expect(Number.parseFloat(g.linkLabel.size)).toBeLessThan(Number.parseFloat(navSize));
      // The name the accessibility tree computes, the counter included.
      expect(await accessibleName(view, "#link")).toBe("Tasks 4");
      // The side regions stay; what they show on the rail is application CSS.
      expect(g.header.display).toBe("grid");
      expect(g.footer.display).toBe("grid");
    },
    { ...WIDE, artifactName: "app-nav-presentations-rail" },
  );
});

// Under a caption a tile is mostly empty space: its state paints a pill around
// the icon, and the label keeps the bar's ink, since --state-selected-fg is
// made for the fill and would vanish on the bar. A labelled row is its own
// target and fills whole.
it("the bar and rail fill the icon pill, the labelled side nav the row", async () => {
  const PAINT = `(() => {
    const cs = (s) => getComputedStyle(document.querySelector(s));
    return {
      tile: cs("#current").backgroundColor,
      pill: cs("#current > [aria-hidden]").backgroundColor,
      label: cs("#current-label").color,
      nav: cs("#nav").color,
      hoverTile: cs("#more").backgroundColor,
      hoverPill: cs("#more > [aria-hidden]").backgroundColor,
    };
  })()`;
  const SET = `(() => {
    const nav = document.getElementById("nav");
    nav.style.setProperty("--app-nav-current-bg", "rgb(1, 2, 3)");
    nav.style.setProperty("--app-nav-current-fg", "rgb(4, 5, 6)");
  })()`;
  const CLEAR = "rgba(0, 0, 0, 0)";
  for (const [label, size, rail] of [
    ["bar", NARROW, false],
    ["rail", WIDE, true],
    ["side", WIDE, false],
  ]) {
    await withBrowserPage(
      fixtureUrl(FIXTURE),
      async (view) => {
        await view.evaluate(SET);
        if (rail) await setRail(view);
        await hoverSelector(view, "#more");
        // "true" is section navigation, as on .nav-link and .tab: the tile
        // whose section holds the current page (a project tree hidden on the
        // rail) paints like the page itself.
        for (const value of ["page", "true"]) {
          await view.evaluate(
            `document.getElementById("current").setAttribute("aria-current", "${value}")`,
          );
          const p = await view.evaluate(PAINT);
          const at = `${label} ${value}`;
          if (label === "side") {
            expect(p.tile, at).toBe("rgb(1, 2, 3)");
            expect(p.pill, at).toBe(CLEAR);
            expect(p.label, at).toBe("rgb(4, 5, 6)");
            expect(p.hoverTile, at).not.toBe(CLEAR);
          } else {
            expect(p.tile, at).toBe(CLEAR);
            expect(p.pill, at).toBe("rgb(1, 2, 3)");
            expect(p.label, at).not.toBe("rgb(4, 5, 6)");
            expect(p.hoverTile, at).toBe(CLEAR);
            expect(p.hoverPill, at).not.toBe(CLEAR);
          }
        }
        // Any other value is inert.
        await view.evaluate(
          `document.getElementById("current").setAttribute("aria-current", "false")`,
        );
        const inert = await view.evaluate(PAINT);
        expect(inert.tile, `${label} false`).toBe(CLEAR);
        expect(inert.pill, `${label} false`).toBe(CLEAR);
      },
      { ...size, artifactName: `app-nav-presentations-fill-${label}` },
    );
  }
});

const PRESENTATIONS = [
  ["bar", NARROW, false],
  ["rail", WIDE, true],
  ["side", WIDE, false],
];

const COUNTER = `(() => {
  const b = (id) => {
    const r = document.getElementById(id).getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
  };
  const icon = document.getElementById("link-icon");
  const tracks = (id) =>
    getComputedStyle(document.getElementById(id)).gridTemplateColumns.split(" ").length;
  return {
    link: b("link"), icon: b("link-icon"), label: b("link-label"), count: b("count"),
    plain: b("current"),
    glyphTop: icon.getBoundingClientRect().y + parseFloat(getComputedStyle(icon).paddingBlockStart),
    pad: parseFloat(getComputedStyle(document.getElementById("link")).paddingInlineEnd),
    rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
    tracks: tracks("link"), plainTracks: tracks("current"),
    textOnly: b("text-only"), textOnlyLabel: b("text-only-label"), textOnlyCount: b("text-only-count"),
  };
})()`;

const centreX = (b) => b.x + b.w / 2;
const centreY = (b) => b.y + b.h / 2;

// One counter, three presentations: under a caption it rides the icon from the
// glyph's middle, centred on the glyph's top edge (.indicator-item.overlap);
// in a labelled row it ends the row. Compact everywhere, so switching to the
// rail never resizes it.
it("a tile's counter rides the icon under a caption and ends a labelled row", async () => {
  for (const [label, size, rail] of PRESENTATIONS) {
    await withBrowserPage(
      fixtureUrl(FIXTURE),
      async (view) => {
        if (rail) await setRail(view);
        for (const dir of ["ltr", "rtl"]) {
          await view.evaluate(`document.documentElement.dir = "${dir}"`);
          for (const text of ["3", "12", "99+", ""]) {
            await view.evaluate(`document.getElementById("count").textContent = "${text}"`);
            const g = await view.evaluate(COUNTER);
            const at = `${label} ${dir} "${text}"`;
            // The dot (an empty badge) keeps its own size.
            if (text) expect(g.count.h, at).toBe(g.rem);
            // Never past its tile, so never over a neighbour or the bar's edge.
            expect(g.count.x, at).toBeGreaterThanOrEqual(g.link.x - 0.5);
            expect(g.count.right, at).toBeLessThanOrEqual(g.link.right + 0.5);
            if (label === "side") {
              const end = dir === "ltr" ? g.link.right - g.count.right : g.count.x - g.link.x;
              expect(Math.abs(end - g.pad), at).toBeLessThan(1);
              expect(Math.abs(centreY(g.count) - centreY(g.link)), at).toBeLessThan(1);
              const gap = dir === "ltr" ? g.count.x - g.label.right : g.label.x - g.count.right;
              expect(gap, at).toBeGreaterThan(0);
            } else {
              const start = dir === "ltr" ? g.count.x : g.count.right;
              expect(Math.abs(start - centreX(g.icon)), at).toBeLessThan(1);
              expect(Math.abs(centreY(g.count) - g.glyphTop), at).toBeLessThan(1);
            }
          }
        }
        // The counter's column exists only on a tile that has one.
        if (label === "side") {
          const g = await view.evaluate(COUNTER);
          expect(g.tracks).toBe(3);
          expect(g.plainTracks).toBe(2);
        }
      },
      { ...size, artifactName: `app-nav-presentations-counter-${label}` },
    );
  }
});

// aria-hidden also marks a tile's icon: a decorative counter must not take
// the icon pill's geometry or be mistaken for the icon.
it("an aria-hidden counter stays a counter", async () => {
  for (const [label, size, rail] of PRESENTATIONS) {
    await withBrowserPage(
      fixtureUrl(FIXTURE),
      async (view) => {
        if (rail) await setRail(view);
        const before = await view.evaluate(COUNTER);
        await view.evaluate(`(() => {
          for (const id of ["count", "text-only-count"])
            document.getElementById(id).setAttribute("aria-hidden", "true");
        })()`);
        const after = await view.evaluate(COUNTER);
        expect(after.count, label).toEqual(before.count);
        expect(after.textOnlyCount, label).toEqual(before.textOnlyCount);
      },
      { ...size, artifactName: `app-nav-presentations-hidden-counter-${label}` },
    );
  }
});

// A tile is an icon, a label and a counter. Without the icon it has no rule of
// its own, but nothing overlaps: the counter flows after the label, below it
// under a caption and at the row end in the labelled side navigation.
it("a tile without an icon keeps its label and counter apart", async () => {
  for (const [label, size, rail] of PRESENTATIONS) {
    await withBrowserPage(
      fixtureUrl(FIXTURE),
      async (view) => {
        if (rail) await setRail(view);
        const g = await view.evaluate(COUNTER);
        if (label === "side") {
          expect(Math.abs(centreY(g.textOnlyCount) - centreY(g.textOnlyLabel))).toBeLessThan(1);
          expect(g.textOnlyCount.x).toBeGreaterThan(g.textOnlyLabel.right);
          expect(Math.abs(g.textOnly.right - g.textOnlyCount.right - g.pad)).toBeLessThan(1);
        } else {
          expect(g.textOnlyCount.y, label).toBeGreaterThanOrEqual(g.textOnlyLabel.bottom);
          expect(g.textOnlyCount.bottom, label).toBeLessThanOrEqual(g.textOnly.bottom + 0.5);
        }
        // The label is not squeezed into the icon column of a labelled row.
        expect(g.textOnlyLabel.w, label).toBeGreaterThan(g.rem * 1.5);
      },
      { ...size, artifactName: `app-nav-presentations-text-only-${label}` },
    );
  }
});

// A section (a project tree) has no icon-only form and no room in a bar. It
// shows in the labelled side navigation alone, with the display its own
// classes give it, and its .nav-link rows start where the tiles' icons do.
it("a nav section shows in the labelled side navigation only, in its own layout", async () => {
  for (const [label, size, rail] of PRESENTATIONS) {
    await withBrowserPage(
      fixtureUrl(FIXTURE),
      async (view) => {
        if (rail) await setRail(view);
        const g = await view.evaluate(`(() => {
          const probe = document.body.appendChild(document.createElement("div"));
          probe.className = "stack";
          const r = (id) => document.getElementById(id).getBoundingClientRect();
          return {
            display: getComputedStyle(document.getElementById("section")).display,
            stack: getComputedStyle(probe).display,
            section: r("section").toJSON(), sectionIcon: r("section-icon").x,
            linkIcon: r("link-icon").x, link: r("link").toJSON(), next: r("text-only").toJSON(),
          };
        })()`);
        if (label !== "side") {
          expect(g.display, label).toBe("none");
          return;
        }
        expect(g.display).toBe(g.stack);
        expect(g.section.top).toBeGreaterThanOrEqual(g.link.bottom);
        expect(g.next.top).toBeGreaterThanOrEqual(g.section.bottom);
        expect(Math.abs(g.sectionIcon - g.linkIcon)).toBeLessThan(1);
      },
      { ...size, artifactName: `app-nav-presentations-section-${label}` },
    );
  }
});

// The bar's touch height is a phone's need. A labelled row follows the
// density, as a minimum so a long label still wraps; the rail keeps its
// captioned tiles.
it("labelled rows follow the density, the bar and the rail do not", async () => {
  const MEASURE = `(() => {
    const layout = document.getElementById("layout");
    const probe = layout.appendChild(document.createElement("div"));
    probe.style.cssText = "position: absolute; block-size: var(--control-size)";
    const lg = layout.appendChild(document.createElement("div"));
    lg.style.cssText = "position: absolute; block-size: var(--control-size-lg)";
    const out = {
      row: document.getElementById("current").getBoundingClientRect().height,
      min: getComputedStyle(document.getElementById("current")).minBlockSize,
      control: probe.getBoundingClientRect().height,
      lg: lg.getBoundingClientRect().height,
    };
    probe.remove();
    lg.remove();
    return out;
  })()`;
  for (const [label, size, rail] of PRESENTATIONS) {
    await withBrowserPage(
      fixtureUrl(FIXTURE),
      async (view) => {
        if (rail) await setRail(view);
        const rows = [];
        for (const density of ["compact", "", "spacious"]) {
          await view.evaluate(`(() => {
            const layout = document.getElementById("layout");
            layout.classList.remove("compact", "spacious");
            if ("${density}") layout.classList.add("${density}");
          })()`);
          const m = await view.evaluate(MEASURE);
          const at = `${label} ${density || "default"}`;
          if (label === "side") expect(m.row, at).toBe(m.control);
          else expect(m.min, at).toBe(`${m.lg}px`);
          rows.push(m.row);
        }
        if (label === "side") expect(rows[0]).toBeLessThan(rows[1]);
        if (label === "side") expect(rows[1]).toBeLessThan(rows[2]);
        else expect(new Set(rows).size, label).toBe(1);
      },
      { ...size, artifactName: `app-nav-presentations-density-${label}` },
    );
  }
});

// Next to its section, a section tile steps back to the .nav-link tint: the
// current page is in view below it. The rail hides the section, so there the
// tile keeps the page's fill. Hover takes the .nav-link step under it.
it("a section tile wears the .nav-link tint beside its section", async () => {
  const PAINT = `(() => {
    const cs = (s) => getComputedStyle(document.querySelector(s));
    return {
      tile: cs("#current").backgroundColor,
      pill: cs("#current > [aria-hidden]").backgroundColor,
      ink: cs("#current").color,
      navLink: cs("#section-link").backgroundColor,
      navLinkInk: cs("#section-link").color,
      hover: cs("#more").backgroundColor,
      navLinkHover: cs("#project-other").backgroundColor,
    };
  })()`;
  for (const rail of [false, true]) {
    await withBrowserPage(
      fixtureUrl(FIXTURE),
      async (view) => {
        if (rail) await setRail(view);
        await view.evaluate(`(() => {
          const link = document.getElementById("section-link");
          link.setAttribute("aria-current", "page");
          const other = link.closest("li").cloneNode(true);
          other.querySelector("a").id = "project-other";
          other.querySelector("a").removeAttribute("aria-current");
          link.closest("ul").append(other);
        })()`);
        const bg = (id) =>
          view.evaluate(`getComputedStyle(document.getElementById("${id}")).backgroundColor`);
        const page = await view.evaluate(PAINT);
        await view.evaluate(
          'document.getElementById("current").setAttribute("aria-current", "true")',
        );
        if (rail) {
          await hoverSelector(view, "#more");
          const section = await view.evaluate(PAINT);
          expect(section.pill).toBe(page.pill);
          return;
        }
        // The section is visible here, so hover its link for the nav tint.
        const section = await view.evaluate(PAINT);
        await hoverSelector(view, "#project-other");
        const navLinkHover = await bg("project-other");
        await hoverSelector(view, "#more");
        const sectionHover = await bg("more");
        expect(section.tile).not.toBe(page.tile);
        expect(section.tile).toBe(section.navLink);
        expect(section.ink).toBe(section.navLinkInk);
        expect(sectionHover).toBe(navLinkHover);
      },
      { ...WIDE, artifactName: `app-nav-presentations-section-tint-${rail ? "rail" : "side"}` },
    );
  }
});

// Choosing the rail hides a section that may hold focus. Hidden, not
// removed: the next Tab continues from where the section was.
it("Tab continues after a section the rail hid while it held focus", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      expect(await tabUntil(view, 'document.activeElement.id === "section-link"')).toBe(true);
      await setRail(view);
      await pressKey(view, "Tab");
      expect(await view.evaluate("document.activeElement.id")).toBe("text-only");
    },
    { ...WIDE, artifactName: "app-nav-presentations-section-focus" },
  );
});

it("current tint hooks repaint the current tile and hover never overrides it", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      await view.evaluate(`(() => {
        const nav = document.getElementById("nav");
        nav.style.setProperty("--app-nav-current-bg", "rgb(1, 2, 3)");
        nav.style.setProperty("--app-nav-current-fg", "rgb(4, 5, 6)");
      })()`);
      const bg = (id) =>
        view.evaluate(`getComputedStyle(document.getElementById("${id}")).backgroundColor`);
      await hoverSelector(view, "#current");
      const g = await view.evaluate(READ);
      expect(g.current.bg).toBe("rgb(1, 2, 3)");
      expect(g.current.ink).toBe("rgb(4, 5, 6)");
      await hoverSelector(view, "#more");
      expect(await bg("more")).not.toBe("rgba(0, 0, 0, 0)");
      await hoverSelector(view, "#disabled");
      expect(await bg("disabled")).toBe("rgba(0, 0, 0, 0)");
    },
    { ...WIDE, artifactName: "app-nav-presentations-current" },
  );
});
