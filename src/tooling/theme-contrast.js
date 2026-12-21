/*
 * Theme contrast report: the pairs a theme author tunes by hand, measured in
 * headless Chrome on the theme's own boundaries. Shared by the CLI
 * (`actual-css contrast`) and the repository report over the presets
 * (`bun run report:theme-contrast`).
 *
 * Measured per island (one per color scheme the theme declares):
 *   - what identifies a resting control against --surface (3:1): the edge of a
 *     field, checkbox and radio, the track edge or knob of an unchecked switch
 *   - soft ink against the resting and the hovered soft fill (4.5:1), on each
 *     surface a soft element sits on
 *   - the solid pairs, -fg on the intent fill (4.5:1), under the --finish
 *     veil; a fill a theme paints with its own background-image reads n/a
 *   - selected ink on those surfaces: the current nav link at rest and on
 *     hover, the selected tab and the current step number (4.5:1), and the
 *     current step's ring (3:1)
 *   - the focus line against --surface and --surface-solid (3:1)
 *   - the invalid-field focus line against the field's own background (3:1)
 *   - --surface-solid-fg on --surface-solid (4.5:1)
 * Soft fills are translucent, so each is composited over the surface under it
 * before it is measured: the pair is what the page displays, not the token.
 * A surface that is itself translucent (a glass theme) has no defined
 * backdrop, so its pairs read n/a instead of a number.
 *
 * Bun only: Bun.WebView drives the browser.
 */
import { fileURLToPath } from "node:url";
import { bundleCss } from "@lekoala/web-utils/css/bundle";
import { CHROME } from "./chrome.js";
import { composite, contrast, RASTERIZE } from "./color.js";
import { themeNameOf } from "./design-tokens.js";

const FRAMEWORK = fileURLToPath(new URL("../css/actual.full.css", import.meta.url));

export const INTENTS = ["primary", "secondary", "success", "warning", "danger", "neutral"];

/* The surfaces a soft badge or button is expected to sit on. --surface-subtle
   is usually the binding one: a translucent fill over it ends darker in light
   and lighter in dark than over --surface. */
export const SURFACES = ["surface", "surface-raised", "surface-subtle"];

/* Badges state .soft explicitly: a theme may fill badges by default
   by a local rule, which would measure a solid pair against the soft hover.
   The theme name is read from a file by a regex, so it never enters this
   markup: measureContrast() sets it through dataset. `scheme` is only ever
   "light" or "dark". */
function islandMarkup(id, scheme) {
  const style = scheme ? ` style="color-scheme: ${scheme}"` : "";
  const softPairs = SURFACES.map(
    (surface) => `<div data-surface="${surface}" style="background: var(--${surface})">
      ${INTENTS.map((i) => `<span class="badge soft ${i}" data-badge="${i}">t</span>`).join("")}
      ${INTENTS.map((i) => `<button class="btn soft ${i}" data-hover="${i}" type="button">t</button>`).join("")}
      <nav class="navbar" aria-label="t">
        <a class="nav-link" href="#t" aria-current="page" data-selected="nav">t</a>
        <a class="nav-link" href="#t" aria-current="page" data-selected="nav-hover">t</a>
      </nav>
      <div class="tabs" role="tablist">
        <button class="tab" role="tab" aria-selected="true" type="button" data-selected="tab">t</button>
      </div>
      <ol class="steps"><li aria-current="step" data-selected="step"><span class="step-label">t</span></li></ol>
    </div>`,
  ).join("");
  return `<div${style} id="${id}">
    ${softPairs}
    ${INTENTS.map((i) => `<button class="btn solid ${i}" data-solid="${i}" type="button" style="--finish: initial">t</button>`).join("")}
    <span data-pair="focus-surface" style="color: var(--focus); background: var(--surface)"></span>
    <span data-pair="focus-solid" style="color: var(--focus); background: var(--surface-solid)"></span>
    <span data-pair="inverse" style="color: var(--surface-solid-fg); background: var(--surface-solid)"></span>
    <input class="input" aria-invalid="true" data-pair="invalid-field" aria-label="t">
    <div data-controls style="background: var(--surface)">
      ${CONTROLS.map(([kind, markup]) => markup.replace("<input", `<input data-control="${kind}" aria-label="t"`)).join("")}
    </div>
  </div>`;
}

/* Controls whose resting edge is all that identifies them (WCAG 1.4.11): the
   edge against the surface around them needs 3:1. The field is read on its
   block-end side, the one an underline-only theme (material) keeps, or on its
   fill, whichever is stronger; under 3:1 it is a warning, not a miss: the
   core's quiet field edge is a known trade-off (theme.css), and a field is
   also identified by its label and place. An
   unchecked switch is read on its track edge or its knob, whichever is
   stronger: the core track is the --border-control edge, and a theme may move
   the cue to a dark knob on a quiet track (docs/pages/forms/switch.md). */
export const CONTROLS = [
  ["field", '<input class="input">'],
  ["checkbox", '<input class="check" type="checkbox">'],
  ["radio", '<input class="radio" type="radio">'],
  ["switch", '<input class="switch" type="checkbox" role="switch">'],
];

const ratio = (fg, bg) => (fg[3] < 255 || bg[3] < 255 ? null : contrast(fg, bg));

/*
 * Measures each theme of `themes` (data-theme values) in `css`, the full
 * stylesheet with imports inlined. `null` stands for the root's theme — the
 * default one, or an application theme written on :root — labelled `label`.
 * Each theme is read in every scheme its `color-scheme` declares. Returns one
 * row per island.
 */
export async function measureContrast({ css, themes, label = "default" }) {
  await using view = new Bun.WebView({ backend: CHROME });
  await view.navigate("about:blank");

  // Transitions off: a forced :hover must compute its end state at once.
  const islands = await view.evaluate(`((css, themes, label) => {
    const style = document.createElement("style");
    style.textContent = css + "\\n* { transition-duration: 0s !important; }";
    document.head.append(style);

    // A root island carries no data-theme: the core redeclares the default
    // palette on [data-theme="light"|"dark"], which would mask a :root theme.
    // Pinning color-scheme alone is what picks the light-dark() side.
    const schemesOf = (attribute) => {
      const probe = document.createElement("div");
      if (attribute) probe.dataset.theme = attribute;
      document.body.append(probe);
      const declared = getComputedStyle(probe).colorScheme.split(/\\s+/);
      probe.remove();
      const schemes = declared.filter((s) => s === "light" || s === "dark");
      return schemes.length > 0 ? schemes : ["light"];
    };

    return themes.flatMap((attribute) =>
      schemesOf(attribute).map((scheme) => ({ theme: attribute ?? label, scheme, attribute })),
    );
  })(${JSON.stringify(css)}, ${JSON.stringify(themes)}, ${JSON.stringify(label)})`);

  const markup = islands.map((island, i) => islandMarkup(`island-${i}`, island.scheme)).join("\n");
  const attributes = islands.map((island) => island.attribute);
  await view.evaluate(`((markup, attributes) => {
    document.body.insertAdjacentHTML("beforeend", markup);
    attributes.forEach((attribute, i) => {
      if (attribute) document.getElementById("island-" + i).dataset.theme = attribute;
    });
  })(${JSON.stringify(markup)}, ${JSON.stringify(attributes)})`);

  await view.cdp("DOM.enable");
  await view.cdp("CSS.enable");
  const { root } = await view.cdp("DOM.getDocument");
  const { nodeIds } = await view.cdp("DOM.querySelectorAll", {
    nodeId: root.nodeId,
    selector: '[data-hover], [data-selected="nav-hover"]',
  });
  for (const nodeId of nodeIds) {
    await view.cdp("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["hover"] });
  }

  const colors = await view.evaluate(`(() => {
    const rgba = ${RASTERIZE};
    return [...document.querySelectorAll("[id^=island-]")].map((island) => {
      const cs = (el, pseudo = null) => getComputedStyle(el, pseudo);
      const pairs = {};
      for (const el of island.querySelectorAll("[data-pair]")) {
        // The invalid field is measured focused (a focused text field always
        // matches :focus-visible): its line is the outline in
        // --form-invalid-border, against the focused fill. A theme that clears
        // the outline for an inset line (material, minimal) keeps the hook on
        // the block-end border; a theme that drops the invalid frame (plush)
        // keeps it on the outline.
        let fg = cs(el).color;
        if (el.dataset.pair === "invalid-field") {
          el.focus();
          const outline = cs(el).outlineStyle === "none" ? null : rgba(cs(el).outlineColor);
          fg = outline && outline[3] > 0 ? cs(el).outlineColor : cs(el).borderBlockEndColor;
        }
        pairs[el.dataset.pair] = { fg: rgba(fg), bg: rgba(cs(el).backgroundColor) };
      }
      // The --finish veil is cleared on these buttons (islandMarkup), so
      // the pair is the intent fill. A fill a theme still paints with its own
      // background-image has no single color: it is reported, not sampled.
      const solid = {};
      for (const el of island.querySelectorAll("[data-solid]")) {
        solid[el.dataset.solid] =
          cs(el).backgroundImage === "none"
            ? { fg: rgba(cs(el).color), bg: rgba(cs(el).backgroundColor) }
            : null;
      }
      const soft = {};
      // Fills from the surface down to the element, outermost first: the stack
      // the page composites under a selected ink.
      const layers = (surface, el) => {
        const chain = [];
        for (let n = el; n !== surface.parentElement; n = n.parentElement) chain.unshift(n);
        return chain.map((n) => rgba(cs(n).backgroundColor));
      };
      for (const surface of island.querySelectorAll("[data-surface]")) {
        const fills = {};
        for (const el of surface.querySelectorAll("[data-badge]")) {
          const hover = surface.querySelector('[data-hover="' + el.dataset.badge + '"]');
          fills[el.dataset.badge] = {
            fg: rgba(cs(el).color),
            rest: rgba(cs(el).backgroundColor),
            hover: rgba(cs(hover).backgroundColor),
          };
        }
        const selected = {};
        for (const el of surface.querySelectorAll("[data-selected]")) {
          const kind = el.dataset.selected;
          if (kind === "step") {
            // The number and ring live on the marker pseudo; the ring reads
            // against what is under the step, the number against the marker.
            const marker = getComputedStyle(el, "::before");
            const under = layers(surface, el);
            selected[kind] = {
              layers: [...under, rgba(marker.backgroundColor)],
              fg: rgba(marker.color),
              ring: { layers: under, fg: rgba(marker.borderTopColor) },
            };
          } else {
            selected[kind] = { layers: layers(surface, el), fg: rgba(cs(el).color) };
          }
        }
        soft[surface.dataset.surface] = {
          backdrop: rgba(cs(surface).backgroundColor),
          fills,
          selected,
        };
      }
      const box = island.querySelector("[data-controls]");
      const controls = { backdrop: rgba(cs(box).backgroundColor), edges: {} };
      // The cues that can identify each control; the best one counts. A field
      // shows its lower edge or its fill, a switch its track edge or its knob
      // (the core pill, or a theme's dark knob on a quiet track), any other
      // control its edge.
      const cues = {
        field: (s) => [s.borderBlockEndColor, s.backgroundColor],
        switch: (s, el) => [cs(el, "::before").backgroundColor, s.borderTopColor],
      };
      for (const el of box.querySelectorAll("[data-control]")) {
        const read = cues[el.dataset.control] ?? ((s) => [s.borderTopColor]);
        controls.edges[el.dataset.control] = read(cs(el), el).map(rgba);
      }
      return { pairs, soft, solid, controls };
    });
  })()`);

  return islands.map(({ theme, scheme }, i) => {
    const { pairs, soft, solid, controls } = colors[i];
    const pair = (key) => ratio(pairs[key].fg, pairs[key].bg);
    // Fill over the surface, then ink over the fill: the colors the page shows.
    const shown = (fg, fill, backdrop) => {
      const bg = composite(fill, backdrop);
      return ratio(composite(fg, bg), bg);
    };
    const stacked = ({ layers, fg }) => {
      const [base, ...rest] = layers;
      const bg = rest.reduce((under, fill) => composite(fill, under), base);
      return ratio(composite(fg, bg), bg);
    };
    return {
      theme,
      scheme,
      solid: INTENTS.map((intent) => ({
        intent,
        value: solid[intent] ? ratio(solid[intent].fg, solid[intent].bg) : null,
      })),
      // Selected ink on a regular surface (--state-selected-text for tab and
      // step; --text on its tint for the current nav link): text needs 4.5:1,
      // the current step's ring is a non-text accent at 3:1.
      selected: SURFACES.flatMap((surface) => {
        const { selected } = soft[surface];
        return [
          { kind: "nav link", surface, min: 4.5, value: stacked(selected.nav) },
          { kind: "nav link hover", surface, min: 4.5, value: stacked(selected["nav-hover"]) },
          { kind: "tab", surface, min: 4.5, value: stacked(selected.tab) },
          { kind: "step number", surface, min: 4.5, value: stacked(selected.step) },
          { kind: "step ring", surface, min: 3, value: stacked(selected.step.ring) },
        ];
      }),
      soft: SURFACES.flatMap((surface) => {
        const { backdrop, fills } = soft[surface];
        return INTENTS.map((intent) => ({
          intent,
          surface,
          rest: shown(fills[intent].fg, fills[intent].rest, backdrop),
          hover: shown(fills[intent].fg, fills[intent].hover, backdrop),
        }));
      }),
      // A translucent edge is composited over the surface; a translucent
      // surface has no defined backdrop and reads n/a.
      controls: CONTROLS.map(([kind]) => ({
        kind,
        value:
          controls.backdrop[3] < 255
            ? null
            : Math.max(
                ...controls.edges[kind].map((cue) =>
                  ratio(composite(cue, controls.backdrop), controls.backdrop),
                ),
              ),
      })),
      focusSurface: pair("focus-surface"),
      focusSolid: pair("focus-solid"),
      invalidFocus: pair("invalid-field"),
      inverse: pair("inverse"),
    };
  });
}

/*
 * Measures one theme file over the framework, or the default theme without
 * `themeFile`. `name` overrides the data-theme name read from the file; a file
 * that declares none is a :root theme.
 */
export async function measureThemeFile({ themeFile, name }) {
  const themeCss = themeFile ? await bundleCss(themeFile) : "";
  const theme = themeFile ? themeNameOf(themeCss, name) : null;
  const css = `${await bundleCss(FRAMEWORK)}\n${themeCss}`;
  return measureContrast({ css, themes: [theme], label: themeFile ? ":root" : "default" });
}

/* Text tables for `rows`, the number of pairs under their threshold, and the
   number of warnings: fields with no 3:1 cue, a trade-off the core makes. */
export function formatContrast(rows) {
  let misses = 0;
  let warnings = 0;
  const cell = (value, min) => {
    if (value === null) return { text: "n/a", miss: false };
    const miss = value < min;
    if (miss) misses += 1;
    return { text: `${value.toFixed(2)}:1`, miss };
  };
  const width = Math.max(5, ...rows.map((row) => row.theme.length));
  const head = (row) => `${row.theme.padEnd(width)}  ${row.scheme.padEnd(6)}`;
  const flag = (cells, min) => (cells.some((c) => c.miss) ? `  <-- under ${min}` : "");
  const lines = [];

  lines.push(
    "Soft pair contrast (ink vs resting / hovered fill, composited on each surface), needs 4.5:1.",
    "",
  );
  lines.push(`${"theme".padEnd(width)}  scheme  surface         intent       rest     hover`);
  for (const row of rows) {
    for (const { intent, surface, rest, hover } of row.soft) {
      // Both states gate: the hovered fill is usually the closer one, but a
      // theme can invert that, and a 1:1 resting pair once passed silently.
      const cells = [cell(rest, 4.5), cell(hover, 4.5)];
      lines.push(
        `${head(row)}  ${surface.padEnd(15)} ${intent.padEnd(9)} ${cells[0].text.padStart(8)}  ${cells[1].text.padStart(8)}${flag(cells, 4.5)}`,
      );
    }
  }

  lines.push(
    "",
    "Solid pair contrast (-fg on the intent fill), needs 4.5:1. n/a: a gradient fill, not sampled.",
    "",
  );
  lines.push(`${"theme".padEnd(width)}  scheme  intent       ratio`);
  for (const row of rows) {
    for (const { intent, value } of row.solid ?? []) {
      const c = cell(value, 4.5);
      lines.push(`${head(row)}  ${intent.padEnd(9)} ${c.text.padStart(8)}${flag([c], 4.5)}`);
    }
  }

  lines.push(
    "",
    "Selected ink on a surface (--state-selected-text), text 4.5:1, step ring 3:1.",
    "",
  );
  lines.push(`${"theme".padEnd(width)}  scheme  surface         selected          ratio`);
  for (const row of rows) {
    for (const { kind, surface, min, value } of row.selected ?? []) {
      const c = cell(value, min);
      lines.push(
        `${head(row)}  ${surface.padEnd(15)} ${kind.padEnd(15)} ${c.text.padStart(8)}${flag([c], min)}`,
      );
    }
  }

  const single = (title, key, min) => {
    lines.push("", title, "");
    lines.push(`${"theme".padEnd(width)}  scheme   ratio`);
    for (const row of rows) {
      const c = cell(row[key], min);
      lines.push(`${head(row)}  ${c.text.padStart(8)}${flag([c], min)}`);
    }
  };

  lines.push("", "Focus line contrast (--focus vs --surface / --surface-solid), needs 3:1.", "");
  lines.push(`${"theme".padEnd(width)}  scheme   surface     solid`);
  for (const row of rows) {
    const cells = [cell(row.focusSurface, 3), cell(row.focusSolid, 3)];
    lines.push(
      `${head(row)}  ${cells[0].text.padStart(8)}  ${cells[1].text.padStart(8)}${flag(cells, 3)}`,
    );
  }

  lines.push(
    "",
    "Control cue at rest (edge, a field's fill, or a switch's knob, vs --surface), needs 3:1.",
    "A field under 3:1 is a warning: it reads by its label and place, which a WCAG 2 AA",
    "audit does not count. Set --control-default-border: var(--border-control) for strong",
    "identification, or give fields a fill or an edge that reaches 3:1.",
    "",
  );
  lines.push(`${"theme".padEnd(width)}  scheme  control      ratio`);
  for (const row of rows) {
    for (const { kind, value } of row.controls ?? []) {
      if (kind === "field" && value !== null && value < 3) {
        warnings += 1;
        lines.push(
          `${head(row)}  ${kind.padEnd(9)} ${`${value.toFixed(2)}:1`.padStart(8)}  <-- warning: under 3`,
        );
        continue;
      }
      const c = cell(value, 3);
      lines.push(`${head(row)}  ${kind.padEnd(9)} ${c.text.padStart(8)}${flag([c], 3)}`);
    }
  }

  // Documented exception (focus.css): an invalid field focuses in
  // --form-invalid-border. The line is inset, so it reads against the
  // field's own background, not the surface around it.
  single(
    "Invalid focus line contrast (--form-invalid-border vs field), needs 3:1.",
    "invalidFocus",
    3,
  );
  // Tooltip and status-bar text sit on this pair.
  single(
    "Inverse text contrast (--surface-solid-fg vs --surface-solid), needs 4.5:1.",
    "inverse",
    4.5,
  );

  return { text: lines.join("\n"), misses, warnings };
}
