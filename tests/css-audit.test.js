import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function readCss(path) {
  return readFileSync(join(import.meta.dir, "..", path), "utf8");
}

/* Comment-free copy, for assertions about what a stylesheet must NOT contain.
   The prose in these files routinely names the selector or declaration that was
   removed, and why — a plain `not.toContain` over the raw source reads that
   explanation as the thing still being there. */
function readRules(path) {
  return readCss(path).replace(/\/\*[\s\S]*?\*\//g, "");
}

/* The .nav-link current state: its two values, as regex source for patterns
   that go on to match the declaration block. */
const NAV_CURRENT_RE = String.raw`:is\(\[aria-current="page"\], \[aria-current="location"\], \[aria-current="true"\]\)`;

function mediaBodies(source, query) {
  const bodies = [];
  const start = new RegExp(`@media\\s+${query}\\s*\\{`, "g");
  for (const match of source.matchAll(start)) {
    const open = match.index + match[0].length - 1;
    let depth = 1;
    let quote = null;
    for (let index = open + 1; index < source.length; index++) {
      const char = source[index];
      if (quote) {
        if (char === "\\\\") index++;
        else if (char === quote) quote = null;
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === "{") {
        depth++;
      } else if (char === "}" && --depth === 0) {
        bodies.push(source.slice(open + 1, index));
        break;
      }
    }
  }
  return bodies;
}

/* RTL is :dir() only (docs/design-notes/browser-support.md): an ancestor
   [dir] selector misreads nested direction changes and dir="auto", and each
   one needed a :dir(ltr) rule to undo it. check:compat keeps :dir() out of
   mixed selector lists. */
test("RTL rules are written as :dir(rtl)", () => {
  const walk = (dir) =>
    readdirSync(join(import.meta.dir, "..", dir)).flatMap((name) => {
      const path = `${dir}/${name}`;
      return statSync(join(import.meta.dir, "..", path)).isDirectory()
        ? walk(path)
        : name.endsWith(".css")
          ? [path]
          : [];
    });
  for (const path of walk("src/css")) {
    for (const [, prelude] of readRules(path).matchAll(/([^{};]+)\{/g)) {
      if (/\[dir[\]=]/.test(prelude) || prelude.includes(":dir(ltr)")) {
        throw new Error(`${path}: write the RTL rule as :dir(rtl) in "${prelude.trim()}"`);
      }
    }
  }
});

test("avatar stack sizing uses stack tokens and RTL status-dot direction", () => {
  const css = readCss("src/css/components/avatar.css");

  expect(css).toContain("--avatar-size: var(--avatar-stack-size, 2.25rem);");
  expect(css).toContain("--avatar-stack-size: 1.75rem;");
  expect(css).toContain(".avatar:dir(rtl) > .badge:empty");
});

test("size=1 selects follow the single-select paths", () => {
  const selectCss = readCss("src/css/forms/select.css");
  const customSelectCss = readCss("src/css/forms/custom-select.css");

  expect(selectCss).toContain('.select:is([size="1"], :not([size])):not([multiple]) {');
  expect(customSelectCss).toContain('[size]:not([size="1"])');
});

/* control.css removes the native arrow from every .select. A browser that
   skips the :dir()-gated chevron must get the arrow back, or a dropdown shows
   no arrow at all. */
test("a dropdown select restores the native arrow outside the chevron gate", () => {
  const css = readCss("src/css/forms/select.css");
  const ungated = css.slice(0, css.indexOf("@supports selector(:dir(rtl))"));

  expect(ungated).toMatch(/appearance:\s*auto;/);
});

test("accordion and select share the chevron asset", () => {
  const tokensCss = readCss("src/css/core/tokens.css");
  const selectCss = readCss("src/css/forms/select.css");
  const accordionCss = readCss("src/css/components/accordion.css");

  expect(tokensCss).toContain("--icon-chevron:");
  expect(tokensCss).not.toContain("--icon-chevron-mask:");
  expect(tokensCss).not.toContain("--icon-chevron-image:");

  expect(selectCss).toContain("background-image: var(--icon-chevron);");
  expect(accordionCss).toContain("--accordion-marker-icon: var(--icon-chevron);");
  expect(accordionCss).toContain("mask: var(--accordion-marker-icon) center / contain no-repeat;");
});

test("forced-colors mask fills survive application hook overrides", () => {
  // The forced value is pinned on the property, not the hook: an application
  // hook override at the same specificity loads after the framework and would
  // win the variable, leaving a Canvas-remapped fill.
  const accordionRules = readRules("src/css/components/accordion.css");
  expect(accordionRules).not.toContain("--accordion-marker-color: CanvasText");
  expect(accordionRules).toMatch(
    /@media \(forced-colors: active\)[\s\S]*\.accordion summary::after[\s\S]*background-color:\s*CanvasText;/,
  );

  const rangeCss = readCss("src/css/forms/range.css");
  // The fill split is pinned with literal system colors on the property, so
  // an application --range-fill-bg/--range-track-bg override cannot collapse
  // the two-tone value readout into a Canvas-remapped flat track. The split
  // lives in a background-image, which adjust: auto drops — the tracks opt
  // out locally while staying on system keywords.
  expect(rangeCss).toMatch(
    /@media \(forced-colors: active\)[\s\S]*\.range::-webkit-slider-runnable-track[\s\S]*forced-color-adjust:\s*none;/,
  );
  expect(rangeCss).toMatch(
    /@media \(forced-colors: active\)[\s\S]*\.range::-webkit-slider-runnable-track[\s\S]*Highlight var\(--range-progress\),\s*CanvasText var\(--range-progress\)/,
  );
  expect(rangeCss).toMatch(
    /@media \(forced-colors: active\)[\s\S]*\.range::-moz-range-track[\s\S]*forced-color-adjust:\s*none;/,
  );
  expect(rangeCss).toMatch(
    /@media \(forced-colors: active\)[\s\S]*\.range::-moz-range-track[\s\S]*Highlight var\(--range-progress\),\s*CanvasText var\(--range-progress\)/,
  );

  // The read-only rating's value is the share of a gradient, which forced
  // colors drops; the display opts out on system keywords only.
  expect(readCss("src/css/components/rating.css")).toMatch(
    /@media \(forced-colors: active\)[\s\S]*\.rating\[role="img"\][\s\S]*forced-color-adjust:\s*none;[\s\S]*Highlight var\(--rating-fill\),\s*GrayText var\(--rating-fill\)/,
  );

  // currentColor mask/gradient fills: without this the system remaps them to
  // Canvas or drops the image and the glyph disappears.
  for (const path of [
    "src/css/components/close.css",
    "src/css/components/fab.css",
    "src/css/components/menu.css",
    "src/css/forms/choice.css",
  ]) {
    expect(readCss(path)).toContain("forced-color-adjust: none;");
  }
});

test("nav-list is self-laid out with grid gap", () => {
  const css = readCss("src/css/components/navbar.css");

  expect(css).toMatch(/\.nav-list\s*\{[\s\S]*display:\s*grid;/);
  expect(css).toMatch(/\.nav-list\s*\{[\s\S]*gap:\s*var\(--gap\);/);
  expect(css).toMatch(/\.nav-list\s+\.nav-link\s*\{[^}]*inline-size:\s*100%/);
});

test("justify-content utilities write the property, never an inherited relay", () => {
  // A --cluster-justify relay inherits into every nested .cluster.
  expect(readCss("src/css/utilities/extra.css")).not.toContain("--cluster-justify");
});

test("docs and demos never compose .nav-list with another layout", () => {
  // .nav-list's vertical grid is its anatomy and wins over any primitive, so
  // `nav-list cluster` rendered a column and `nav-list stack` only taught a
  // composition that does nothing. Horizontal links are a `.cluster`.
  const walk = (dir) =>
    readdirSync(dir).flatMap((entry) => {
      const path = `${dir}/${entry}`;
      if (statSync(path).isDirectory()) return walk(path);
      return /\.(html|md)$/.test(entry) ? [path] : [];
    });
  const offenders = ["demo", "docs/pages", "skills"].flatMap(walk).flatMap((path) =>
    [...readFileSync(path, "utf8").matchAll(/class="([^"]*)"/g)]
      .map((match) => match[1].split(/\s+/))
      .filter((classes) => classes.includes("nav-list"))
      .filter((classes) =>
        classes.some((name) => /^(stack|cluster|grid(-\d+)?|switcher)$/.test(name)),
      )
      .map((classes) => `${path}: ${classes.join(" ")}`),
  );

  expect(offenders).toEqual([]);
});

test("themes set control steps, never the selected control values", () => {
  // --control-size / --control-pad-x are selections that every .sm/.lg and
  // .compact/.spacious boundary rebinds; a theme value there is overwritten
  // and density stops ordering correctly. Themes write the -sm/-md/-lg steps;
  // the one selection they may write is the re-selection from the inherited
  // --control-step-* weights that lets a nested island read its own steps.
  for (const entry of readdirSync("src/css/themes")) {
    if (!entry.endsWith(".css")) continue;
    const css = readRules(`src/css/themes/${entry}`);
    for (const [, token, value] of css.matchAll(/--control-(size|pad-x):([^;]*);/g)) {
      for (const step of ["sm", "md", "lg"]) {
        expect(value, `${entry} --control-${token}`).toContain(
          `var(--control-${token}-${step}) * var(--control-step-${step})`,
        );
      }
    }
  }
});

test("density contexts set rhythm and geometry, never typography", () => {
  // A font-stretch width bonus only showed on typefaces with a wdth axis, so
  // .compact meant something different per OS and font. Size owns typography.
  const css = readCss("src/css/core/variants.css");
  for (const name of ["compact", "spacious"]) {
    const body = css.match(new RegExp(`\\.${name} \\{([^}]*)\\}`))[1];
    expect(body, name).not.toMatch(/font|--control-font-size/);
    expect(body, name).toContain(
      `--density-gap: var(--space-${name === "compact" ? "20" : "50"});`,
    );
  }
});

test("rhythm classes set --gap and nothing else", () => {
  // Rhythm is not density: once .tight/.loose touch padding, control size or
  // font width they become a second .compact/.spacious.
  const css = readCss("src/css/core/variants.css");

  expect(css).toMatch(/\.tight \{\s*--gap: var\(--space-20\);\s*\}/);
  expect(css).toMatch(/\.loose \{\s*--gap: var\(--space-50\);\s*\}/);
});

test("picture bleed clips children", () => {
  const css = readCss("src/css/components/bleed.css");

  expect(css).toMatch(/picture\.bleed\s*\{[\s\S]*overflow:\s*hidden;/);
});

test("bleed reads the relayed inset, and only one level down", () => {
  const css = readCss("src/css/components/bleed.css");

  // The clearing rule must stay above the relay: both are zero-specificity and
  // they overlap on a direct child of a surface nested in another surface,
  // where the inner surface's inset has to win.
  const clear = css.indexOf("> * * {");
  const relay = css.indexOf("--bleed-pad: var(--surface-pad);");
  expect(clear).toBeGreaterThan(-1);
  expect(relay).toBeGreaterThan(clear);

  // A .bleed outside any surface stays inert instead of inheriting a stray inset.
  expect(css).toMatch(/\.bleed\s*\{[^}]*margin-inline:\s*calc\(var\(--bleed-pad,\s*0px\) \* -1\);/);
});

test("card owns bare flow and yields layout to composed primitives", () => {
  const css = readCss("src/css/components/card.css");

  // The box sits at zero specificity so a layout primitive on the same element
  // owns it: components/ loads after layout/, so a plain .card declaration
  // would beat .media on source order and flatten `class="card media"`.
  expect(css).toMatch(
    /:where\(\.card\)\s*\{\s*display:\s*flex;\s*flex-direction:\s*column;\s*gap:\s*var\(--card-gap\);\s*\}/,
  );
  expect(css).not.toMatch(/^\.card\s*\{[^}]*\bdisplay:/m);
  expect(css).toMatch(/:where\(\.card\) > \*\s*\{[^}]*margin-block:\s*0;/);
  expect(css).toMatch(/\.card > footer\s*\{[\s\S]*margin-block-start:\s*auto;/);
});

test("backdrop token remains dark independent from surface-solid", () => {
  const css = readCss("src/css/core/tokens.css");

  expect(css).toContain("--backdrop-color: rgb(0 0 0);");
});

test("switch travel accounts for border width", () => {
  const css = readCss("src/css/forms/switch.css");

  expect(css).toContain("var(--border-width)");
  expect(css).toMatch(/--switch-travel:[\s\S]*var\(--border-width\)/);
});

test("file selector button reflects disabled cursor", () => {
  const css = readCss("src/css/forms/native.css");

  expect(css).toContain(".file:disabled::file-selector-button");
  expect(css).toContain("cursor: not-allowed;");
});

test("file selector button follows the shared control scale", () => {
  const css = readCss("src/css/forms/native.css");

  expect(css).toMatch(
    /\.file::file-selector-button\s*\{[^}]*min-block-size:\s*var\(--control-size\)/s,
  );
  expect(css).toMatch(
    /\.file::file-selector-button\s*\{[^}]*font-size:\s*var\(--control-font-size\)/s,
  );
});

test("generic grid exposes an override and stays space-driven", () => {
  const css = readCss("src/css/layout/grid.css");

  expect(css.replace(/\s+/g, " ")).toContain(
    "grid-template-columns: var( --grid-columns, repeat(auto-fit, minmax(min(100%, var(--grid-min, 16rem)), 1fr)) );",
  );
  expect(css).toContain("--grid-min");
  expect(css).toContain("--grid-columns");
});

test("grid primitives remove the intrinsic child floor", () => {
  const css = readCss("src/css/layout/grid.css");

  expect(css.replace(/\s+/g, " ")).toContain(
    ":where(.grid, .grid-2, .grid-3, .grid-4, .grid-6) > * { min-inline-size: 0; }",
  );
});

test("density presets declare a count and collapse through divisors of it", () => {
  const css = readCss("src/css/layout/grid.css");
  // Anchored on the mechanism, not on a guard: @container is self-guarding,
  // so no @supports wraps these blocks.
  const ENHANCEMENT = "@container actual-container";

  /* Baseline: bounded auto-fill, so a preset is responsive and overflow-safe
     with no wrapper at all. auto-fit would stretch the items of a partial
     final page beyond the width their peers have on a full page. */
  const baseline = css.slice(css.indexOf(":where(.grid-2"), css.indexOf(ENHANCEMENT));
  expect(baseline).toContain("auto-fill");
  for (const [preset, count] of [
    ["grid-2", 2],
    ["grid-3", 3],
    ["grid-4", 4],
    ["grid-6", 6],
  ]) {
    expect(css).toContain(`.${preset} {\n  --grid-count: ${count};`);
  }

  /* --grid-min must not reach the presets. @container thresholds cannot
     resolve a custom property, so honoring the hook in the baseline alone
     would make it fall silent the moment a query container is added. */
  expect(baseline).not.toContain("--grid-min");

  /* Subdivision is an enhancement gated on container queries, and every step
     must land on a divisor of its preset — never 5 + 1, never 4 + 2. It keys
     off the named actual-container context so an incidental query container never
     changes a grid. */
  expect(css).toContain(ENHANCEMENT);
  expect(css).toContain("@container actual-container (min-width:");
  const enhancement = css.slice(css.indexOf(ENHANCEMENT));
  const steps = [
    ...enhancement.matchAll(/@container actual-container \(min-width: (\d+)rem\)([\s\S]*?)\n\}/g),
  ];
  expect(steps.length).toBeGreaterThan(0);
  const seen = [];
  for (const [, threshold, body] of steps) {
    for (const rule of body.matchAll(
      /:where\(([^)]*)\)\s*\{\s*grid-template-columns: repeat\((\d+),/g,
    )) {
      const columns = Number(rule[2]);
      for (const preset of rule[1].matchAll(/\.grid-(\d)/g)) {
        const count = Number(preset[1]);
        seen.push(`grid-${count}@${threshold}`);
        expect(`grid-${count} @${threshold}rem enters ${columns}: ${count % columns}`).toBe(
          `grid-${count} @${threshold}rem enters ${columns}: 0`,
        );
      }
    }
  }
  expect(seen.length).toBeGreaterThanOrEqual(6);
});

test("intrinsic composition primitives do not depend on an ancestor opt-in", () => {
  const clusterCss = readCss("src/css/layout/cluster.css");
  const switcherCss = readCss("src/css/layout/switcher.css");
  const sidebarCss = readCss("src/css/layout/sidebar-layout.css");

  expect(clusterCss).toMatch(/\.cluster\s*\{[\s\S]*display:\s*flex;[\s\S]*flex-direction:\s*row;/);
  expect(switcherCss).toMatch(
    /\.switcher\s*\{[\s\S]*display:\s*flex;[\s\S]*flex-direction:\s*row;[\s\S]*flex-wrap:\s*wrap;/,
  );
  expect(switcherCss).toMatch(
    /\.switcher > \*\s*\{[\s\S]*var\(--switcher-threshold, 40rem\)[\s\S]*flex-grow:\s*1;/,
  );
  expect(sidebarCss).toMatch(
    /\.sidebar-layout\s*\{[\s\S]*display:\s*flex;[\s\S]*flex-direction:\s*row;[\s\S]*flex-wrap:\s*wrap;/,
  );
  // Roles are positional: first is main, last is aside; .reverse (aside-first
  // in the DOM) swaps them so the aside keeps its width and main reclaims.
  expect(sidebarCss).toMatch(
    /\.sidebar-layout > :first-child\s*\{[\s\S]*flex-grow:\s*999;[\s\S]*min-inline-size: min\(100%, var\(--sidebar-content-min, 30rem\)\);/,
  );
  expect(sidebarCss).toMatch(
    /\.sidebar-layout > :last-child\s*\{[\s\S]*flex-basis: var\(--sidebar-layout-size, 18rem\);[\s\S]*min-inline-size: 0;/,
  );
  expect(sidebarCss).toMatch(
    /\.sidebar-layout\.reverse > :last-child\s*\{[\s\S]*flex-grow:\s*999;[\s\S]*min-inline-size: min\(100%, var\(--sidebar-content-min, 30rem\)\);/,
  );
  expect(sidebarCss).toMatch(
    /\.sidebar-layout\.reverse > :first-child\s*\{[\s\S]*flex-basis: var\(--sidebar-layout-size, 18rem\);[\s\S]*min-inline-size: 0;/,
  );
  expect(sidebarCss).not.toContain("order: 2");
  expect(sidebarCss).not.toContain(".container-query .sidebar-layout");

  const topbarCss = readCss("src/css/layout/topbar.css");
  expect(topbarCss).not.toContain(".switcher");
});

test("field-group owns its box, never the distance to its siblings", () => {
  const css = readCss("src/css/forms/form.css");

  expect(css).toContain(".field-group {");
  // A component cannot know whether its siblings are stacked or gridded, so
  // the gap between groups belongs to the composition (.stack on the form).
  expect(css).not.toContain(".field-group + .field-group");
});

test("form-actions is a role on .cluster: policy hooks and sticky, no row, no outer margin", () => {
  const css = readCss("src/css/forms/form-actions.css");
  const base = css.slice(css.indexOf(".form-actions {"));
  const baseRule = base.slice(0, base.indexOf("}"));

  // Relayed into the cluster hooks, which stop at nested clusters: no leak and
  // no import-order dependency (tests/browser/layout-scope.test.js renders it).
  expect(css).toContain("--cluster-align: var(--form-actions-align, center);");
  expect(css).toContain("--cluster-justify: var(--form-actions-justify, flex-start);");
  // .cluster owns the row; a second flex declaration here would be a duplicate.
  expect(baseRule).not.toMatch(/display:|flex-wrap:|gap:/);
  // Like .field-group: the distance to siblings belongs to the parent layout.
  expect(css).not.toContain("margin-block-start");
  expect(css).toContain(".form-actions.sticky {");
  expect(css).toContain("position: sticky;");
});

test("stack resets block margins, cluster resets all margins", () => {
  const stackCss = readCss("src/css/layout/stack.css");
  const clusterCss = readCss("src/css/layout/cluster.css");

  expect(stackCss).toMatch(/\.stack > \* \{\s*margin-block: 0;\s*\}/);
  expect(clusterCss).toMatch(/\.cluster > \* \{\s*margin: 0;\s*\}/);
});

test("center keeps its content-box measure when it participates in flex or grid", () => {
  const css = readCss("src/css/layout/center.css");

  expect(css).toContain("box-sizing: content-box;");
  expect(css).toContain("inline-size: calc(100% - var(--center-pad, 1rem) * 2);");
  expect(css).toContain("max-inline-size: var(--center-size, 72rem);");
});

test("typography is imported before layout so stack/cluster own vertical rhythm inside prose", () => {
  const css = readCss("src/css/actual.full.css");
  const typographyIndex = css.indexOf("./typography/index.css");
  const layoutIndex = css.indexOf("./layout/index.css");

  expect(typographyIndex).toBeGreaterThan(-1);
  expect(layoutIndex).toBeGreaterThan(typographyIndex);
});

test("native color control has normal, disabled, focus, and forced-colors states", () => {
  const css = readCss("src/css/forms/native.css");

  expect(css).toContain(".color {");
  // A control-sized hit area around a smaller swatch that carries the ring.
  expect(css).toContain("inline-size: max(var(--control-size), var(--color-size));");
  expect(css).toContain("block-size: max(var(--control-size), var(--color-size));");
  expect(css).toContain(".color:disabled");
  expect(css).toContain(".color:focus-visible::-webkit-color-swatch");
  expect(css).toContain(".color:focus-visible::-moz-color-swatch");
  expect(css).toContain("@media (forced-colors: active)");
  expect(css).toContain(".color::-webkit-color-swatch-wrapper");
  expect(css).toContain(".color::-moz-color-swatch");
  // The edge is on the swatch, which getComputedStyle cannot read: the
  // border-control browser test covers .color-swatch, this the native one.
  for (const pseudo of ["::-webkit-color-swatch", "::-moz-color-swatch"]) {
    expect(css).toMatch(
      new RegExp(
        `\\.color${pseudo} \\{[^}]*border: var\\(--border-width\\) solid var\\(--border-control\\);`,
      ),
    );
  }
});

test("status bar supports long tokens", () => {
  const statusCss = readCss("src/css/components/status-bar.css");

  expect(statusCss).toContain("overflow-wrap: anywhere;");
});

test("print rules never hide framework content", () => {
  const cssRoot = join(import.meta.dir, "..", "src", "css");
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full);
      } else if (entry.endsWith(".css")) {
        const source = readFileSync(full, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
        for (const body of mediaBodies(source, "print")) {
          expect(body, full).not.toMatch(/display:\s*none\b/);
        }
      }
    }
  };

  walk(cssRoot);
});

test("badge is content-sized and never stretches in a stack", () => {
  const css = readCss("src/css/components/badge.css");

  expect(css).toMatch(/\.badge \{[\s\S]*inline-size: fit-content;/);
  expect(css).toMatch(/\.badge \{[\s\S]*max-inline-size: 100%;/);
});

test("badge decorative children consume the icon scale once", () => {
  const css = readCss("src/css/components/badge.css");

  expect(css).toMatch(/\.badge\s*\{[^}]*--badge-icon-size:\s*1em;/s);
  expect(css).toMatch(
    /\.badge\s*>\s*:where\(svg, img, \[aria-hidden="true"\]:not\(\.dot, \.avatar\)\)\s*\{[^}]*font-size:\s*var\(--badge-icon-size\)/s,
  );
  expect(css).toMatch(
    /\.badge\s*>\s*:where\(svg, img, \[aria-hidden="true"\]:not\(\.dot, \.avatar\)\)\s*\{[^}]*inline-size:\s*1em;\s*block-size:\s*1em;/s,
  );
});

test("no class pretends to invert a subtree", () => {
  // Trap: .inverted remapped a few --ui-* tokens and read as "invert
  // everything", so fields, help text, errors and intent ink kept the page
  // palette on a dark band. A subtree that needs another palette is a
  // data-theme island; a bare contrasting band is application CSS. Do not
  // restore it under this or another name (.contrast) without a real use.
  const cssRoot = join(import.meta.dir, "..", "src", "css");
  const walk = (dir) =>
    readdirSync(dir).flatMap((entry) => {
      const full = join(dir, entry);
      return statSync(full).isDirectory() ? walk(full) : /\.css$/.test(entry) ? [full] : [];
    });
  for (const file of walk(cssRoot)) {
    const rules = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rules, file).not.toMatch(/\.inverted\b/);
  }
});

test("aria-current states name their value, never the attribute's presence", () => {
  // React and Vue serialize a false binding as aria-current="false". A bare
  // [aria-current] painted every inactive link as current; each component
  // names the values it supports ("page", "location", "step").
  const cssRoot = join(import.meta.dir, "..", "src", "css");
  const walk = (dir) =>
    readdirSync(dir).flatMap((entry) => {
      const full = join(dir, entry);
      return statSync(full).isDirectory() ? walk(full) : /\.css$/.test(entry) ? [full] : [];
    });
  for (const file of walk(cssRoot)) {
    const rules = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rules, file).not.toMatch(/\[aria-current\]/);
  }
});

test("card derives contextual tokens from the surface it owns", () => {
  const css = readCss("src/css/components/card.css");

  expect(css).toMatch(/\.card \{[\s\S]*--card-bg: var\(--ui-bg, var\(--surface-raised\)\);/);
  expect(css).toMatch(/\.card \{[\s\S]*--card-fg: var\(--ui-fg, var\(--text\)\);/);
  expect(css).toMatch(/\.card \{[\s\S]*--heading: var\(--card-fg\);/);
  expect(css).toMatch(/\.card \{[\s\S]*--busy-overlay-bg: var\(--card-bg\);/);
});

test("transparent treatments follow currentColor ink, including hover", () => {
  const variants = readCss("src/css/core/variants.css");
  const button = readCss("src/css/components/button.css");
  const badge = readCss("src/css/components/badge.css");

  expect(variants).toMatch(/\.outline \{[\s\S]*--ui-fg: var\(--intent, currentColor\);/);
  expect(variants).toMatch(/\.outline \{[\s\S]*--ui-border: var\(--intent, currentColor\);/);
  // A neutral button outline is the exception: its label identifies it, so its
  // border is the surface --border, not the label's full ink.
  expect(button).toMatch(/\.btn\.outline \{[\s\S]*--ui-border: var\(--intent, var\(--border\)\);/);
  expect(button).toMatch(/\.btn\.ghost \{[\s\S]*--ui-fg: var\(--intent, currentColor\);/);
  expect(button).toMatch(/\.btn\.link \{[\s\S]*--ui-fg: var\(--intent, currentColor\);/);
  expect(button).toContain("color-mix(in oklch, currentColor 10%, transparent)");
  expect(badge).toContain("color-mix(in oklch, currentColor 10%, transparent)");
});

test("surface variant maps theme chrome and stays literal", () => {
  const variants = readCss("src/css/core/variants.css");
  const rule = variants.match(/\n\.surface \{([^}]*)\}/)?.[1] ?? "";

  expect(rule).toContain("--ui-bg: var(--surface);");
  expect(rule).toContain("--ui-fg: var(--intent, var(--text));");
  expect(rule).toContain("--ui-border: var(--border);");
  // The one variant that must read exactly as the theme's own surface: no
  // color-mix enhancement may be added for it, or it becomes a second .soft.
  expect(variants.match(/\.surface \{/g)).toHaveLength(1);
});

test("alert and badge defaults stay behind explicit shared treatments", () => {
  const alert = readCss("src/css/components/alert.css");
  const badge = readCss("src/css/components/badge.css");

  expect(alert).toContain("--alert-bg: var(--ui-bg, var(--alert-default-bg));");
  expect(alert).toContain("--alert-border: var(--ui-border, var(--alert-default-border));");
  expect(alert).not.toMatch(/\.alert \{[\s\S]*--ui-bg: color-mix/);
  expect(badge).toContain("--badge-bg: var(--ui-bg, var(--badge-default-bg));");
  expect(badge).toContain("--badge-fg: var(--ui-fg, var(--badge-default-fg));");
  expect(badge).not.toMatch(/\.badge \{[\s\S]*--badge-bg: color-mix/);
});

test("navbar consumes the shared surface contract with an intent boundary", () => {
  const css = readCss("src/css/components/navbar.css");
  const rules = readRules("src/css/components/navbar.css");

  expect(css).toMatch(/:where\(\.navbar\) \{[\s\S]*--ui-bg: initial;/);
  expect(css).toMatch(/\.navbar \{[\s\S]*background: var\(--ui-bg, var\(--surface-raised\)\);/);
  expect(css).toMatch(/\.navbar \{[\s\S]*color: var\(--ui-fg, var\(--text\)\);/);
  expect(css).toMatch(/\.navbar-brand \{[\s\S]*color: var\(--ui-fg, var\(--text\)\);/);
  expect(css).toMatch(/\.nav-link \{[\s\S]*color: var\(--ui-fg, var\(--text-muted\)\);/);
  // .nav-link works on <button>: UA button chrome is neutralized, and
  // font: inherit precedes the component weight so the shorthand never
  // resets it.
  expect(css).toMatch(/\.nav-link \{[^}]*border:\s*0;/);
  expect(css).toMatch(/\.nav-link \{[^}]*background:\s*transparent;/);
  expect(css).toMatch(/\.nav-link \{[^}]*cursor:\s*pointer;/);
  expect(css).toMatch(/\.nav-link \{[^}]*padding-block:\s*0;/);
  expect(css).toMatch(
    /\.nav-link \{[\s\S]*font: inherit;[\s\S]*font-weight: var\(--font-weight-medium\);/,
  );
  // Hover and current fills tint the link's own ink so they read on any bar.
  // --ui-hover-bg is the bar's own hover (it can equal its fill), so a link
  // reading it could vanish; the rendered result is asserted in
  // tests/browser/surface-context.test.js.
  expect(rules).not.toContain("--ui-hover-bg");
  expect(css).toMatch(
    /\.nav-link:is\(\s*:hover,[^{]*\) \{[^}]*background: color-mix\(in oklch, currentColor 5%, transparent\);/,
  );
  // A row keeps its hover while the pointer is on its .nav-list-actions. The
  // extra match stays in :where() so hover keeps (0,2,0), under current, and
  // in a forgiving :is() list so an engine without :has() keeps plain hover.
  expect(css).toMatch(
    /\.nav-link:is\(\s*:hover,\s*:where\(\s*\.nav-list li:has\(> \.nav-list-actions:hover\) > \*,/,
  );
  // nav-link is deliberately three-valued: page navigation ("page"),
  // scrollspy ("location") and a section holding the page ("true") share the
  // current state.
  // The current link is neutral (--text ink over a tint a step above hover),
  // never the brand accent: on light presets the accent sits at 4.5:1 on the
  // page, so a fill strong enough to carry the state pushed it under.
  expect(css).toMatch(
    new RegExp(
      `\\.nav-link${NAV_CURRENT_RE} \\{[^}]*background: var\\(--nav-current-bg, color-mix\\(in oklch, currentColor 8%, transparent\\)\\);`,
    ),
  );
  expect(css).toMatch(
    new RegExp(
      `\\.nav-link${NAV_CURRENT_RE} \\{[^}]*color: var\\(--nav-current-fg, var\\(--ui-fg, var\\(--text\\)\\)\\);`,
    ),
  );
  expect(css).not.toContain("--state-selected");
  // Selection never changes text metrics.
  expect(css).not.toMatch(/\.nav-link[^{]*aria-current[^{]*\{[^}]*font-weight:/);
  // A hovered current link keeps the selected accent by source order: the
  // current rule follows :hover at equal specificity (0,2,0).
  // The rendered result is asserted in tests/browser/surface-context.test.js.
  // Forced colors drops fill and accent: the trait (vertical) and the
  // underline (horizontal) exist there only (CONTRIBUTING.md "Forced colors
  // invariant").
  const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
  expect(forced).toMatch(
    new RegExp(
      // \s+: the formatter wraps this long selector after `.nav-list`.
      `\\.nav-list\\s+\\.nav-link${NAV_CURRENT_RE}::before \\{[^}]*border-inline-start: 2px solid currentColor;`,
    ),
  );
  expect(forced).toMatch(
    new RegExp(`\\.nav-link${NAV_CURRENT_RE} \\{[^}]*text-decoration: underline;`),
  );
  // Outside forced colors, only .nav-list.rail draws a ::before: its band is
  // the current state by design, not a forced-colors repair.
  const navbarRules = readRules("src/css/components/navbar.css");
  const normal = navbarRules.slice(0, navbarRules.indexOf("@media (forced-colors: active)"));
  for (const selector of normal.match(/[^{}]*::before/g) ?? []) {
    expect(selector).toContain(".nav-list.rail");
  }
  // The positioning context lives on every row link, so becoming current never
  // moves an app-positioned decoration to a new containing block.
  expect(css).toMatch(/\.nav-list \.nav-link \{[^}]*position: relative;/);
  // A long label must wrap inside a narrow pane instead of pushing the grid
  // track wider than its container (stress-test sidebar diagnosis).
  expect(css).toMatch(/\.nav-list \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
});

test("overline is content-sized only on the pill and exposes a radius hook", () => {
  const css = readCss("src/css/typography/overline.css");

  expect(css).not.toMatch(/\.overline \{[\s\S]*align-self: flex-start;/);
  expect(css).toMatch(/\.overline\.pill \{[\s\S]*inline-size: fit-content;/);
  expect(css).toMatch(/\.overline\.pill \{[\s\S]*max-inline-size: 100%;/);
  expect(css).toMatch(/\.overline\.pill \{[\s\S]*--overline-radius: var\(--radius-full\);/);
  expect(css).toMatch(/border-radius: var\(--overline-radius\);/);
});

test("btn.link is intrinsically content-sized", () => {
  const css = readCss("src/css/components/button.css");

  expect(css).toMatch(/\.btn\.link \{[\s\S]*inline-size: fit-content;/);
  // The cap is every button's (a long label wraps inside its container).
  expect(css).toMatch(/\n\.btn \{[^}]*max-inline-size: 100%;/);
});

test("icon-only buttons stay square with icons larger than the text line", () => {
  const css = readCss("src/css/components/button.css");

  const size = String.raw`var\(--btn-min-size, var\(--control-size\)\)`;
  expect(css).toMatch(
    new RegExp(
      String.raw`\.btn\.icon-only\s*\{[\s\S]*?inline-size:\s*${size};[\s\S]*?block-size:\s*${size};[\s\S]*?padding:\s*0;`,
    ),
  );
});

test("--btn-min-size is fallback-only so a container can size its buttons", () => {
  const css = readCss("src/css/components/button.css");

  // A declaration on .btn reset the value a toolbar set for its buttons.
  expect(css).not.toMatch(/^\s*--btn-min-size:/m);
  expect(css).toContain("min-block-size: var(--btn-min-size, var(--control-size));");
});

test("chat hooks are fallback-only so a thread can set them for its rows", () => {
  const css = readCss("src/css/components/chat.css");

  // A declaration on .chat reset the value a thread set for its messages.
  expect(css).not.toMatch(/^\s*--chat-(?:gap|max-size|avatar-align):/m);
  for (const hook of ["gap", "max-size", "avatar-align"]) {
    expect(css).toContain(`var(--chat-${hook}, `);
  }
});

test("joined icon-only buttons release their fixed block size", () => {
  const css = readCss("src/css/components/join.css");

  expect(css).toMatch(/\.join > \.btn\.icon-only\s*\{[^}]*block-size:\s*auto;/);
});

test("busy overlay can inherit local surface background", () => {
  const busyCss = readCss("src/css/components/busy.css");
  const cardCss = readCss("src/css/components/card.css");

  expect(busyCss).toContain("var(--busy-overlay-bg, var(--surface))");
  // A surface-owning component relays its own fill to the overlay.
  expect(cardCss).toContain("--busy-overlay-bg: var(--card-bg);");
});

test("menu item styles include disabled treatment", () => {
  const css = readCss("src/css/components/menu.css");

  expect(css).toContain('[aria-disabled="true"]');
  expect(css).toContain("cursor: not-allowed;");
});

test("rich menu slots and checkable states share the leading column", () => {
  const css = readCss("src/css/components/menu.css");

  expect(css).toContain(".menu-item-icon");
  expect(css).toContain(".menu-item-text");
  expect(css).toContain(".menu-item-end");
  expect(css).toContain('[role="menuitemcheckbox"][aria-checked="true"]');
  expect(css).toContain('[role="menuitemradio"][aria-checked="true"]');
  expect(css).toContain("var(--menu-item-icon-size)");
  expect(css).toContain("mask: var(--icon-check)");
  expect(css).not.toMatch(/content:\s*["'][✓−○●]["']/);
});

test("native flyout and tooltip popovers neutralize conflicting UA geometry", () => {
  const flyout = readCss("src/css/components/flyout.css");
  const tooltip = readCss("src/css/components/tooltip.css");

  expect(flyout).toMatch(/\.flyout\[popover\]\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*auto;/);
  expect(flyout).toMatch(/\.flyout\s*\{[^}]*margin:\s*0;/);
  expect(flyout).toContain(":popover-open");
  // The floating panel owns its ink like modal and drawer do.
  expect(flyout).toMatch(/\.flyout \{[^}]*color: var\(--text\);/);
  expect(tooltip).toMatch(
    /\.tooltip\[popover\]\s*\{[^}]*inset:\s*auto;[^}]*margin:\s*0;[^}]*overflow:\s*visible;/,
  );
  expect(tooltip).toContain(":popover-open");
});

/*
 * State belongs to the primitive, not to a composition. `.step-complete` and
 * `aria-current="step"` mean the same thing in a row and in a column, so they
 * are written once against `.steps` and neither `.steps-horizontal` nor
 * `.steps-vertical` may restate them.
 */
test("steps keep complete and current distinct, and current wins when both apply", () => {
  const css = readCss("src/css/components/steps.css");

  // Equal specificity, so source order decides: current must come last.
  const complete = css.indexOf(".steps > .step-complete {");
  const current = css.indexOf('.steps > [aria-current="step"] {');
  expect(complete).toBeGreaterThan(-1);
  expect(current).toBeGreaterThan(complete);

  // Filled reads as "done", outlined as "you are here" — no glyph required.
  expect(css).toMatch(
    /\n\.steps > \.step-complete \{[^}]*--step-marker-bg: var\(--state-selected\);/,
  );
  expect(css).toMatch(
    /\n\.steps > \[aria-current="step"\] \{[^}]*--step-marker-bg: var\(--surface-opaque\);/,
  );

  // An accented connector means "already walked", so the segment leaving the
  // current step goes back to neutral.
  expect(css).toMatch(/\n\.steps > \[aria-current="step"\] \{[^}]*--step-line: var\(--border\);/);

  // Current wins on every channel, not only on color: the completion glyph is
  // excluded on it too.
  expect(css).not.toContain(".steps > .step-complete::before");
  expect(css).toContain('.steps > .step-complete:not([aria-current="step"])::before');
  expect(css).toContain('.steps > [aria-current="step"]::before');

  /* No state may be painted against a composition: a marker that read
     differently in a sidebar than in a row would be two components. The one
     exception places the scroll, never paint: only the row scrolls, and in a
     vertical list the nearest scroll container would be the page. */
  const rules = readRules("src/css/components/steps.css");
  const composed = [
    ...rules.matchAll(
      /\.steps-(?:horizontal|vertical)[^{,]* > (?:\.step-complete|\[aria-current)[^{]*\{([^}]*)\}/g,
    ),
  ];
  for (const [rule, body] of composed) {
    expect(body.replace(/\s+/g, " ").trim(), rule).toBe(
      "scroll-initial-target: nearest; scroll-snap-align: none end;",
    );
  }
});

test("tabs include vertical orientation styling without spending specificity on it", () => {
  const css = readCss("src/css/components/tab.css");
  const rules = readRules("src/css/components/tab.css");

  expect(css).toContain('.tabs:where([aria-orientation="vertical"])');
  expect(css).toContain("border-inline-end");

  /* Selection must not change text metrics: every tab shares one weight, so
     activating a tab never shifts the strip. */
  expect(css).toMatch(/\.tab\s*\{[^}]*font-weight:\s*var\(--font-weight-semibold\)/s);
  expect(css).not.toMatch(/\.tab\[aria-selected="true"\]\s*\{[^}]*font-weight:/s);

  /* The link variant marks aria-current exactly like the widget state: same
     tint, same underline. "page" on a link, "true" on a flyout trigger whose
     panel holds the current page. */
  expect(css).toMatch(
    /\.tab\[aria-selected="true"\],\s*\.tab:is\(\[aria-current="page"\], \[aria-current="true"\]\)\s*\{/s,
  );
  expect(css).toMatch(
    /\.tab\[aria-selected="true"\]::after,\s*\.tab:is\(\[aria-current="page"\], \[aria-current="true"\]\)::after\s*\{/s,
  );

  /* Keeping aria-orientation out of the cascade is a repo-wide invariant, so
     check:architecture owns the negative assertion for every stylesheet.
     What is specific to this file is that the selected indicator still carries
     its own [aria-selected] weight, because it has to outrank the horizontal
     indicator rule. */
  expect(rules).toMatch(
    /\.tabs:where\(\[aria-orientation="vertical"\]\) \.tab\[aria-selected="true"\]::after/,
  );

  /* A vertical tab is attached along its inline end, so the horizontal
     focus-ring radius would round the wrong corners. */
  expect(css).toMatch(
    /\.tabs:where\(\[aria-orientation="vertical"\]\) \.tab:focus-visible \{[^}]*border-start-start-radius/,
  );
  expect(css).not.toContain("border-top-left-radius");
});

test("--modal-size is a fallback-only hook", () => {
  const css = readCss("src/css/components/modal.css");

  /* The root is :where(dialog).modal (0-1-0), so a single author class can
     set the hook: fallback-only, as choice.css does for
     --choice-control-nudge, so `.my-modal { --modal-size: 58rem }` and an
     inherited override both reach it. */
  expect(css).not.toMatch(/^\s*--modal-size:/m);
  expect(css).toMatch(/var\(\s*--modal-size,\s*32rem\s*\)/);
});

test('breadcrumb marks a single aria-current="page" state', () => {
  const css = readCss("src/css/components/breadcrumb.css");

  expect(css).toContain('.breadcrumb a:not([aria-current="page"]):hover');
  expect(css).toContain('.breadcrumb :where(li, a, span)[aria-current="page"]');
  expect(css).toContain('.breadcrumb > li[aria-current="page"]:not(:has(> *))');
  expect(css.includes("pointer-events: none")).toBe(false);
});

test("breadcrumb stays on one line and truncates instead of scrolling", () => {
  const css = readCss("src/css/components/breadcrumb.css");
  const rules = readRules("src/css/components/breadcrumb.css");

  /* The core invariant: a breadcrumb is one line, never a wrapped second row
     that reads as a nested hierarchy level, and never a scroller that hides
     its root behind a scrollbar. */
  expect(css).toMatch(/\.breadcrumb\s*\{[^}]*flex-wrap:\s*nowrap/s);
  expect(rules).not.toMatch(/\.breadcrumb\s*\{[^}]*flex-wrap:\s*wrap/s);
  expect(rules).not.toMatch(/\.breadcrumb\s*\{[^}]*overflow/s);
  expect(css).toMatch(/\.breadcrumb > li\s*\{[^}]*white-space:\s*nowrap/s);
  /* The ellipsis sits on the label: an overflow-hidden item would clip its
     link's focus line, which is drawn outside the link box. */
  expect(rules).toMatch(/\.breadcrumb > li > :is\(a, span\)[^{]*\{[^}]*text-overflow:\s*ellipsis/s);
  expect(rules).not.toMatch(/\.breadcrumb > li\s*\{[^}]*overflow/s);
});

test("strips reserve their focus line, not a decorative edge", () => {
  /* No shared edge fade: a mask on .scroller dictated every strip's
     scroll-padding and focus geometry for a cue a clipped item and a
     scrollbar already give. */
  for (const path of [
    "src/css/components/pagination.css",
    "src/css/components/steps.css",
    "src/css/layout/scroller.css",
  ]) {
    expect(readRules(path), path).not.toContain("mask-image");
  }
  /* Tabs are the exception: they hide their scrollbar, so the fade is the
     cue. It follows the strip's geometry instead of setting it — one inset
     for scroll-padding and the fade, so a revealed tab stays clear of it. */
  const tabs = readRules("src/css/components/tab.css");
  expect(tabs).toContain("scroll-padding-inline: var(--tab-edge);");
  expect(tabs).toMatch(/mask-image:[^;]*var\(--tab-edge\)/s);
});

test("pagination wraps instead of scrolling", () => {
  /* A scrolling row hid pages behind a scrollbar a click cannot move, since a
     click navigates; wrapping keeps every page visible with no scrollport to
     clip a focus line. */
  const pagination = readRules("src/css/components/pagination.css");
  expect(pagination).toMatch(/\.pagination\s*\{[^}]*flex-wrap:\s*wrap/s);
  expect(pagination).not.toMatch(/overflow|scroll/);
});

test("prose styles native kbd elements", () => {
  const css = readCss("src/css/typography/prose.css");

  expect(css).toContain(".prose :where(kbd)");
  expect(css).toContain("font-family: var(--font-mono);");
});

test("prose keeps contextual colors and low-specificity element recipes", () => {
  const css = readCss("src/css/typography/prose.css");
  const proseBase = css.match(/\.prose \{([\s\S]*?)\n\}/)?.[1] ?? "";

  expect(proseBase).not.toContain("color:");
  expect(css).toContain(".prose :where(a)");
  expect(css).toMatch(
    /\.prose :where\(h1, h2, h3, h4, h5, h6\) \{[\s\S]*color: var\(--heading, var\(--text\)\);/,
  );
  expect(css).toMatch(/\.prose > \*\s*\{\s*margin-block-end:\s*0;\s*\}/);
});

test("scrollspy CSS exposes native target-current enhancement", () => {
  const css = readCss("src/css/components/scrollspy.css");

  expect(css).toContain("scroll-target-group: auto;");
  expect(css).toContain('.scrollspy:not(:has([aria-current="location"])) a:target-current');
});

test("modal uses scrollbar gutter only for measured classic-scrollbar locks", () => {
  const css = readCss("src/css/components/modal.css");
  const resetCss = readCss("src/css/core/reset.css");

  expect(css).toContain("html.has-modal-open.had-scrollbar");
  expect(css).toContain("scrollbar-gutter: stable;");
  expect(resetCss.includes("scrollbar-gutter: stable;")).toBe(false);
});

test("dialog surfaces stay fixed to the viewport", () => {
  const modalCss = readCss("src/css/components/modal.css");
  const drawerCss = readCss("src/css/components/drawer.css");

  expect(modalCss).toMatch(/:where\(dialog\)\.modal\s*\{[^}]*position:\s*fixed;/);
  expect(drawerCss).toMatch(/:where\(dialog\)\.drawer\s*\{[^}]*position:\s*fixed;/);
  expect(drawerCss).toMatch(/inset-block-start:\s*var\(--drawer-gap\);/);
  // The drawer spans the available viewport, so it follows the dynamic token
  // rather than a percentage of the layout viewport, which mobile browsers
  // size as if the URL bar were hidden. The modal pins the small viewport
  // instead: it floats, and a stable height beats one that breathes.
  expect(drawerCss).toMatch(
    /--drawer-available-block:\s*calc\(var\(--viewport-block\) - 2 \* var\(--drawer-gap\)\);/,
  );
  expect(drawerCss).toMatch(
    /:where\(dialog\)\.drawer\s*\{[^}]*max-block-size:\s*var\(--drawer-available-block\);/,
  );
});

test("the drawer body scrolls so its footer is always reachable", () => {
  const css = readCss("src/css/components/drawer.css");

  // A drawer is a full-height shell, so the body region always scrolls —
  // the modal is the one that sizes to content and opts in with .scrollable.
  expect(css).toContain(":where(dialog).drawer > :not(:is(header, footer, form, .close))");
  expect(css).toContain(":where(dialog).drawer > form > :not(:is(header, footer, .close))");
  expect(css).toMatch(/overscroll-behavior:\s*contain;/);
});

test("drawer RTL reverses the slide for both sides", () => {
  const css = readCss("src/css/components/drawer.css");

  expect(css).toContain(":where(dialog).drawer:dir(rtl) {");
  expect(css).toContain(':where(dialog).drawer[data-side="end"]:dir(rtl) {');
});

test("dialog icon well is intent-aware and anchors the heading beside it", () => {
  const css = readCss("src/css/components/modal.css");

  // Confirmation layout is composition (media + .bleed footer + utilities):
  // no dialog variant, and no implicit footer row — markup composes .cluster,
  // and a default row here would fight every composed one.
  expect(css).not.toContain("dialog-confirmation");
  expect(css).not.toMatch(/footer\)?\s*\{[^}]*display:/);
  expect(css).toContain(".media > .dialog-icon + * > :is(h1, h2, h3, h4, h5, h6):first-child {");
  expect(css).toMatch(/\.dialog-icon\s*\{[^}]*place-items:\s*center;/);
  expect(css).toMatch(/\.dialog-icon\s*\{[^}]*border-radius:\s*var\(--radius-full\);/);
  expect(css).toContain("background: var(--ui-bg, var(--surface-subtle));");
  expect(css).toContain("color: var(--ui-fg, var(--intent, var(--text-muted)));");
});

test("alert.callout owns the border geometry and leaves the surface composable", () => {
  const css = readCss("src/css/components/alert.css");
  const callout = css.slice(css.indexOf(".alert.callout {"));

  expect(css).toContain("--alert-bg: var(--ui-bg, var(--alert-default-bg));");
  // A flag treatment, not a surface: writing --alert-bg / --alert-fg here would
  // short-circuit the chain and make .surface/.solid/.outline no-ops.
  expect(callout.slice(0, callout.indexOf("}"))).not.toContain("--alert-bg");
  expect(callout.slice(0, callout.indexOf("}"))).not.toContain("--alert-fg");
  expect(css).toContain("border-inline-start: var(--alert-border-inline-start-width, 4px) solid");
  expect(css).toContain("border: 0");
});

test("alert.admonition neutralizes root padding and gap, and scopes alert-title/alert-body", () => {
  const css = readCss("src/css/components/alert.css");

  expect(css).toContain(".alert.admonition");
  expect(css).toMatch(/\.alert\.admonition\s*\{[\s\S]*padding:\s*0;/);
  expect(css).toContain(".alert.admonition > .alert-title");
  expect(css).toContain(".alert.admonition > .alert-body");
  expect(css).not.toMatch(/(^|\n)\.alert-title\s*\{/);
});

test("alert-title margins are reset inside a scoped alert-body", () => {
  const css = readCss("src/css/components/alert.css");

  expect(css).toContain(".alert.admonition > .alert-body > :first-child");
  expect(css).toContain(".alert.admonition > .alert-body > :last-child");
});

test("theme-derived aliases are declared on :root, [data-theme] so islands recompute them", () => {
  const tokensCss = readCss("src/css/core/tokens.css");
  const themeCss = readCss("src/css/core/theme.css");

  const inThemeBoundary = (source, prop) => {
    const block = source.match(/^:root,\s*\n\[data-theme\]\s*\{([\s\S]*?)\n\}/m)?.[1] ?? "";
    return block.includes(prop);
  };

  // tokens.css aliases. --state-selected-text is reset to the
  // guaranteed-invalid value, not aliased, so each boundary falls back to its
  // own --state-selected instead of inheriting a parent's resolved value.
  for (const prop of [
    "--state-selected",
    "--state-selected-text",
    "--state-disabled",
    "--indicator-ring",
  ]) {
    expect(inThemeBoundary(tokensCss, prop), `${prop} on [data-theme] in tokens.css`).toBe(true);
  }
  expect(tokensCss).toContain("--state-selected-text: initial;");
  // theme.css aliases
  for (const prop of ["--heading", "--selection-bg", "--selection-fg"]) {
    expect(inThemeBoundary(themeCss, prop), `${prop} on [data-theme] in theme.css`).toBe(true);
  }
  // color-mix shadows re-derive from --shadow-color on the theme boundary
  expect(tokensCss).toMatch(
    /@supports \(color: color-mix\(in oklch, red, white\)\)\s*\{\s*:root,\s*\n\s*\[data-theme\]\s*\{[\s\S]*--shadow:/,
  );

  // Forced-colors state remap (see CONTRIBUTING.md "Forced colors invariant"):
  // the only state tokens overridden in forced colors are the disabled pair.
  expect(tokensCss).toMatch(
    /@media \(forced-colors: active\)\s*\{\s*:root,\s*\n\s*\[data-theme\]\s*\{[\s\S]*--state-disabled: GrayText;[\s\S]*--disabled-opacity: 1;/,
  );
  // Selected/current colors are NOT remapped to Highlight/HighlightText — they
  // resolve to their theme value and are forced by the UA. Guard against the
  // old repaint-theme regression.
  expect(tokensCss).not.toMatch(
    /@media \(forced-colors: active\)[\s\S]*--state-selected:\s*Highlight/,
  );
  expect(themeCss).toMatch(
    /@media \(prefers-contrast: more\)\s*\{\s*:root,[\s\S]*\[data-theme\]\[data-theme\]\s*\{[\s\S]*--text-muted:/,
  );
});

test("controls inside a disabled fieldset match :disabled by inheritance", () => {
  const choiceCss = readCss("src/css/forms/choice.css");
  const switchCss = readCss("src/css/forms/switch.css");
  const choiceCardCss = readCss("src/css/forms/choice-card.css");
  const controlCss = readCss("src/css/forms/control.css");

  expect(choiceCss).toContain(".check:disabled");
  expect(choiceCss).toContain(".radio:disabled");
  expect(choiceCss).toContain(".choice:has(> :disabled)");

  expect(switchCss).toContain(".switch:disabled");

  expect(choiceCardCss).toContain(".choice-card:has(:disabled)");

  expect(controlCss).toContain(".input:disabled");
  expect(controlCss).toContain(".textarea:disabled");
  expect(controlCss).toContain(".select:disabled");
});

test("inline choices are sized by typography, not by field density", () => {
  const tokensCss = readCss("src/css/core/tokens.css");
  const choiceCss = readCss("src/css/forms/choice.css");
  const switchCss = readCss("src/css/forms/switch.css");

  expect(tokensCss).toMatch(/--choice-control-size:\s*[\d.]+em;/);
  expect(choiceCss).toContain("inline-size: var(--choice-control-size);");
  expect(choiceCss).toContain("block-size: var(--choice-control-size);");
  expect(switchCss).toMatch(/--switch-block-size:\s*calc\(var\(--choice-control-size\)/);

  // Density must not reach an inline choice: it would resize the control but
  // not its label, which is exactly what the alignment depends on.
  expect(switchCss).not.toContain("var(--control-size)");
  expect(choiceCss).not.toContain("var(--control-size)");
});

test("size and density use separate shared contracts", () => {
  const variantsCss = readCss("src/css/core/variants.css");
  const variantRules = readRules("src/css/core/variants.css");
  const badgeCss = readCss("src/css/components/badge.css");

  expect(variantsCss).toMatch(/\.compact\s*\{[^}]*--control-size:\s*var\(--control-size-sm\)/s);
  expect(variantsCss).toMatch(/\.spacious\s*\{[^}]*--control-size:\s*var\(--control-size-lg\)/s);

  // Size roles are opt-in and local. A bare rule would turn them back into
  // inherited typography contexts and cannot respect each family's baseline.
  expect(variantRules).not.toMatch(/(^|\n)\.sm\s*\{/);
  expect(variantRules).not.toMatch(/(^|\n)\.lg\s*\{/);
  expect(variantsCss).toMatch(
    /:where\([\s\S]*\.btn,[\s\S]*\)\.sm\s*\{[^}]*--control-font-size:\s*var\(--font-size-sm\)/,
  );
  expect(variantsCss).toMatch(
    /:where\([\s\S]*\.btn,[\s\S]*\)\.lg\s*\{[^}]*--control-font-size:\s*var\(--font-size-lg\)/,
  );
  expect(badgeCss).toMatch(/\.badge\.sm\s*\{[^}]*--badge-font-size:\s*var\(--font-size-xs\)/s);
  expect(badgeCss).toMatch(/\.badge\.lg\s*\{[^}]*--badge-font-size:\s*var\(--font-size-sm\)/s);

  // Density never becomes a second size ladder: the badge's optical height is
  // intrinsic and must not depend on a density token.
  expect(variantsCss).not.toContain("--density-compact-size");
  expect(badgeCss).not.toContain("--density-compact-size");
  expect(badgeCss).not.toContain("--density-");
  expect(badgeCss).toMatch(/\.badge\s*\{[^}]*--badge-size:\s*1\.5rem;/s);
});

test("input icon applies its em scale once to SVG geometry", () => {
  const css = readCss("src/css/forms/input-icon.css");

  expect(css).toContain("--input-icon-size: 1.25em;");
  expect(css).toMatch(/\.input-icon\s*\{[^}]*font-size:\s*var\(--control-font-size\)/s);
  expect(css).toMatch(
    /> :where\(:not\(\.input\)\)\s*\{[^}]*font-size:\s*var\(--input-icon-size\)/s,
  );
  expect(css).toMatch(
    /> svg:where\(:not\(\.input\)\)\s*\{[^}]*inline-size:\s*1em;[^}]*block-size:\s*1em;/s,
  );
});

test("sized control wrappers consume their local typography", () => {
  const participants = [
    ["src/css/forms/form.css", ".field"],
    ["src/css/forms/input-icon.css", ".input-icon"],
    ["src/css/forms/otp.css", ".otp"],
  ];

  for (const [path, selector] of participants) {
    expect(readCss(path)).toMatch(
      new RegExp(`\\${selector}\\s*\\{[^}]*font-size:\\s*var\\(--control-font-size\\)`, "s"),
    );
  }

  // Pagination holds .btn page numbers: its ellipsis takes their label size.
  expect(readCss("src/css/components/pagination.css")).toMatch(
    /\.pagination\s*\{[^}]*font-size:\s*var\(--btn-font-size\)/s,
  );
});

test("every inline choice derives its first-line offset from its own height", () => {
  const css = readCss("src/css/forms/choice.css");

  // A per-control constant cannot keep an 18px checkbox and a 20px switch on
  // the same optical line once the line-height or the control size changes,
  // so both run the same formula over their own block size.
  expect(css).toMatch(/\(1lh - var\(--choice-control-size\)\)\s*\/\s*2/);
  expect(css).toMatch(/\(1lh - var\(--switch-block-size\)\)\s*\/\s*2/);

  // Where the cap centre falls inside a line box is a property of the font,
  // so the exact tier measures from the text baseline and the cap height —
  // no constant serves both Segoe UI and Roboto.
  expect(css).toContain("@supports (margin-block-start: 1cap)");
  expect(css).toMatch(/\.choice\s*\{\s*align-items:\s*baseline;/);
  expect(css).toMatch(/\(var\(--choice-control-size\) - 1cap\)\s*\/\s*2/);
  expect(css).toMatch(/\(var\(--switch-block-size\) - 1cap\)\s*\/\s*2/);

  // Fallback-only, so an override anywhere up the tree still reaches the
  // control instead of losing to a declaration on .choice itself. It is an
  // additive nudge now that the derived value is exact rather than tuned.
  expect(css).not.toMatch(/^\s*--choice-control-nudge:/m);
  expect(css).toMatch(/\+\s*var\(--choice-control-nudge, 0px\)/);
});

test("a skeleton placeholder gives its ancestors no width floor", () => {
  const css = readCss("src/css/components/skeleton.css");

  // A rem inline-size capped by a percentage max is the wrong way round: the
  // cap is ignored during intrinsic sizing, so every shrink-to-fit ancestor
  // inherits the preset width as a min-content floor.
  expect(css).toMatch(/\.skeleton\s*\{[^}]*inline-size:\s*100%;/);
  expect(css).toMatch(/\.skeleton\s*\{[^}]*max-inline-size:\s*var\(--skeleton-width\);/);
  expect(css).toMatch(/\.skeleton\s*\{[^}]*--skeleton-width:\s*none;/);

  // The disc is square, so it is the one preset that sizes rather than caps.
  expect(css).toMatch(
    /\.skeleton\[data-shape="avatar"\]\s*\{[^}]*inline-size:\s*var\(--skeleton-size\);/,
  );
});

test("skeleton tints follow the surface they sit on", () => {
  const css = readCss("src/css/components/skeleton.css");

  // A fixed --surface-raised highlight matched cards and light pages, so the
  // shape lost its edges mid-sweep; translucent ink tints never do.
  expect(css).toMatch(/--skeleton-track:\s*color-mix\(in oklab, currentColor \d+%, transparent\)/);
  expect(css).toMatch(
    /--skeleton-highlight:\s*color-mix\(in oklab, currentColor \d+%, transparent\)/,
  );
});

test("the table scroller contains its own absolutely positioned content", () => {
  const css = readCss("src/css/components/table.css");

  // An .sr-only column header resolves against the initial containing block
  // without this, keeps the static position of a cell far along the scrolled
  // row, and extends the document's scrollable width — a phantom horizontal
  // scrollbar on a phone, with nothing painted in the overflow.
  expect(css).toMatch(/\.table-wrap\s*\{[^}]*position:\s*relative;/);
});

test("the switch keeps its knob out of flow so its baseline is its own box", () => {
  const css = readCss("src/css/forms/switch.css");

  // A knob laid out as a grid item becomes the track's baseline, which throws
  // off the cap-height alignment .choice measures from the border box.
  expect(css).toMatch(/\.switch::before\s*\{[^}]*position:\s*absolute;/);
  expect(css).toMatch(
    /\.switch::before\s*\{[^}]*inset-block-start:\s*var\(--switch-knob-margin\);/,
  );
});

test("the switch knob is concentric inside its track", () => {
  const css = readCss("src/css/forms/switch.css");

  // --switch-block-size is a border-box height, so the knob has to clear the
  // borders as well as the inset; deriving from the outer height alone leaves
  // it --border-width closer to the rails than to the ends.
  expect(css).toMatch(
    /--switch-knob-size:\s*calc\([\s\S]*?var\(--border-width\)[\s\S]*?var\(--switch-knob-margin\)/,
  );
});

test("a capsule knob still ends its travel at the track's far inset", () => {
  const css = readCss("src/css/forms/switch.css");

  // The knob's width and the travel must read the same hook, or a widened
  // knob overshoots the end of the track when checked.
  expect(css).toMatch(/\.switch::before\s*\{[^}]*inline-size:\s*var\(--switch-knob-inline-size\);/);
  expect(css).toMatch(
    /--switch-travel:\s*calc\(\s*var\(--switch-width\)\s*-\s*var\(--switch-knob-inline-size\)/,
  );
});

test("checked choices fall back to the selected token, not primary", () => {
  const choiceCss = readCss("src/css/forms/choice.css");
  const switchCss = readCss("src/css/forms/switch.css");
  const choiceCardCss = readCss("src/css/forms/choice-card.css");

  // --state-selected defaults to --primary, so nothing renders differently
  // today; the fallback keeps a future --state-selected override working.
  expect(choiceCss).toContain("--choice-border: var(--intent, var(--state-selected));");
  expect(choiceCss).toContain("--choice-bg: var(--intent, var(--state-selected));");
  expect(choiceCss).toContain("--choice-mark: var(--intent-fg, var(--state-selected-fg));");
  expect(switchCss).toContain("--switch-bg: var(--intent, var(--state-selected));");
  expect(switchCss).toContain(".switch:checked {");
  // The checked edge follows the track through the fallback, so an ancestor's
  // --switch-border still reaches it.
  expect(switchCss).toContain("var(--switch-border, var(--switch-bg))");
  expect(switchCss).toContain("--switch-knob: var(--intent-fg, var(--state-selected-fg));");
  expect(choiceCardCss).toContain("--choice-card-border: var(--intent, var(--state-selected));");
  expect(choiceCardCss).toContain("var(--intent, var(--state-selected))");
  expect(choiceCardCss).toContain("var(--intent-fg, var(--state-selected-fg))");
});

test("optional OTP keeps one native input and covers validation states", () => {
  const css = readCss("src/css/forms/otp.css");

  expect(css).toContain(".otp > input");
  expect(css).toMatch(/\.otp\s*\{[\s\S]*inline-size:\s*fit-content;/);
  expect(css).toMatch(/\.otp\s*\{[\s\S]*border-radius:\s*var\(--radius\);/);
  expect(css).toContain("overflow: clip;");
  expect(css).not.toContain("overflow: hidden;");
  // Focus is carried by the cell edge, never by a ring around the whole group.
  expect(css).not.toContain(".otp:focus-within");
  expect(css).not.toContain(".otp:has(");
  // The input must be the first direct child: state rules select the cells as
  // following siblings, so this contract is asserted on the source text.
  expect(css).toContain(".otp > input:focus ~ span");
  expect(css).toMatch(
    /\.otp > input:focus ~ span[\s\S]*?--otp-cell-border-width:\s*calc\(var\(--border-width\) \* 2\);/,
  );
  expect(css).toMatch(
    /\.otp > span\s*\{[\s\S]*?border:\s*var\(--otp-cell-border-width, var\(--border-width\)\) solid/,
  );
  expect(css).toContain("inline-size: calc(100% + var(--otp-caret-space));");
  expect(css).toContain("padding-inline: calc((var(--otp-cell-size) - 1ch) / 2) 0;");
  expect(css).toContain('input[aria-invalid="true"] ~ span');
  expect(css).toContain(".needs-validation.was-validated .otp > input:invalid ~ span");
  expect(css).toContain("input:user-invalid ~ span");
  expect(css).toContain("input:disabled ~ span");
  // Disabled cells must be visibly distinct — muted gray border over a subtle
  // background at --disabled-opacity, not just the cursor.
  expect(css).toMatch(/input:disabled ~ span[\s\S]*?--otp-cell-border: var\(--state-disabled\);/);
});

test("optional chat bubbles consume shared intents and variants", () => {
  const css = readCss("src/css/components/chat.css");

  expect(css).toContain(":where(.chat-bubble)");
  expect(css).toContain("var(--ui-bg, var(--intent, var(--surface-subtle)))");
  expect(css).toContain("overflow-wrap: anywhere;");
});

test("optional aura only animates when motion is allowed", () => {
  const css = readCss("src/css/effects/aura.css");

  expect(css).toContain("@media (prefers-reduced-motion: no-preference)");
  expect(css).toContain(".aura:not(.aura-glow)");
  // Forced-colors: the transparent border baseline becomes a visible boundary
  // without a repaint block (CONTRIBUTING.md "Forced colors invariant"). The
  // border is the whole frame, so no padding may add a second line inside it.
  expect(css).toContain("border: var(--aura-width) solid transparent;");
  expect(css).not.toMatch(/\.aura\s*\{[^}]*padding:/);
  expect(css).not.toContain("@media (forced-colors: active)");
});

test("shimmer never erases its label and carries no state", () => {
  const css = readCss("src/css/effects/shimmer.css");
  const [base, gated] = css.split("@supports (background-clip: text)");

  // Transparent glyphs are only safe where the clip paints them back.
  expect(base).not.toContain("transparent;");
  expect(gated).toContain("@media (prefers-reduced-motion: no-preference)");
  // The fill, not `color`: a label class setting its own color loads later
  // and would repaint opaque glyphs over the sweep.
  expect(gated).toContain("-webkit-text-fill-color: transparent;");
  expect(gated).not.toMatch(/(?<![-\w])color: transparent/);
  expect(css).not.toContain("aria-");
  // A proportional band lit a whole short label; the sweep follows reading
  // direction.
  expect(gated).toContain("calc(200% + 2 * var(--shimmer-band))");
  expect(gated).toMatch(/\.shimmer:dir\(rtl\)\s*\{\s*animation-direction: reverse;/);
});

test("reveal animates and hides only under allowed motion", () => {
  const rules = readRules("src/css/effects/reveal.css");
  const [base, gated] = rules.split("@media screen and (prefers-reduced-motion: no-preference)");
  const [inside] = gated.split("@keyframes actual-reveal");

  // Reduced motion and print neither animate nor hide: everything that moves
  // or hides sits under the media query, the keyframes alone stay outside.
  expect(base).not.toMatch(/\b(?:animation|transition)\s*:/);
  expect(base).not.toContain("opacity: 0");
  // An animation, never a transition: the transition shorthand replaced the
  // hover motion of the component it sat on.
  expect(rules).not.toMatch(/\btransition\s*:/);
  expect(inside).toMatch(
    /\.reveal,\s*\.reveal-group > \*\s*\{\s*animation: actual-reveal var\(--reveal-duration\) ease-out backwards;/,
  );
  expect(inside).toMatch(
    /calc\(\s*var\(--reveal-delay\) \+\s*min\(sibling-index\(\) - 1, 8\) \*\s*var\(--reveal-stagger\)\s*\)/,
  );
  // Pending removes the animation, so releasing the state starts it afresh.
  expect(inside).toMatch(
    /\.reveal\.is-pending,\s*\.reveal-group\.is-pending > \*\s*\{\s*animation: none;\s*opacity: 0;/,
  );
  // Focus release is the runtime's job: a :focus-within override lapses on
  // blur and replays the entrance.
  expect(rules).not.toContain(":focus-within");
  // Nothing leaves the layer: text stays searchable and focusable.
  expect(rules).not.toMatch(/\b(?:visibility|display|content-visibility)\s*:/);
});

test("mark sweep grows the shared highlight and keeps a forced-colors fallback", () => {
  const css = readRules("src/css/effects/mark-sweep.css");
  const [base, gated] = css.split("@media screen and (prefers-reduced-motion: no-preference)");

  // The shorthand clears base.css's background-color on <mark>, which would
  // otherwise paint the whole highlight while pending.
  expect(base).toContain(
    "background: linear-gradient(var(--mark-bg), var(--mark-bg)) 0 0 / 100% 100% no-repeat;",
  );
  expect(base).toContain("color: var(--mark-fg);");
  expect(base).not.toContain("background-size: 0");
  expect(gated).toContain(".mark-sweep.is-pending");
  expect(gated).toContain("background-size: 0 100%;");
  expect(gated).toContain("transition: background-size var(--mark-sweep-duration) ease-out;");
  // The sweep follows the reading direction.
  expect(css).toMatch(/\.mark-sweep:dir\(rtl\)\s*\{\s*background-position: 100% 0;\s*\}/);
  // A background image is dropped in forced colors: keep the system pair.
  expect(css).toMatch(
    /@media \(forced-colors: active\)[\s\S]*?\.mark-sweep\s*\{\s*background: Mark;\s*color: MarkText;/,
  );
  // Solid intent ink can disappear against the uncovered surface. Guard the
  // tint so engines without color-mix() retain the theme highlight pair.
  expect(css).not.toContain("var(--intent-fg)");
  expect(css).toMatch(
    /@supports \(color: color-mix\(in oklab, red, white\)\)\s*\{\s*\.mark-sweep:is\([^{}]+\)\s*\{\s*--mark-bg: color-mix\(in oklab, var\(--surface\) var\(--soft-bg-mix\), var\(--intent\)\);\s*--mark-fg: var\(--text\);\s*\}\s*\}/,
  );
});

test("mark uses the theme highlight pair and the system pair in forced colors", () => {
  const rules = readRules("src/css/core/base.css");
  expect(rules).toMatch(/\bmark\s*\{\s*background: var\(--mark-bg\);\s*color: var\(--mark-fg\);/);
  expect(rules).toMatch(
    /@media \(forced-colors: active\)\s*\{\s*mark\s*\{\s*background: Mark;\s*color: MarkText;/,
  );

  const theme = readRules("src/css/core/theme.css");
  const guard =
    /@supports \(color: light-dark\(red, blue\)\)\s*\{\s*:root,\s*\[data-theme\]\s*\{\s*--mark-bg: light-dark\([^;]+;\s*--mark-fg: light-dark\([^;]+;\s*\}\s*\}/;
  expect(theme).toMatch(guard);
  // Unknown functions in custom properties override earlier declarations;
  // only the guarded pair may contain light-dark().
  const fallback = theme.replace(guard, "");
  expect(fallback).not.toMatch(/--mark-(?:bg|fg): light-dark\(/);
  expect(fallback).toContain("--mark-bg: hsl(48 95% 68%);");
  expect(fallback).toContain("--mark-fg: hsl(38 45% 12%);");
});

test("optional FAB preserves DOM order", () => {
  const css = readCss("src/css/components/fab.css");

  expect(css).toContain("flex-direction: column;");
  expect(css).not.toContain("column-reverse");
  expect(css).toContain(".fab[open] > .fab-actions");
  // Plus/close toggle markers: the framework owns both speed dial glyphs.
  expect(css).toContain(".fab > summary::before");
  expect(css).toContain(".fab[open] > summary::after");
  expect(css).toContain("mask: var(--icon-plus) center / contain no-repeat;");
  expect(css).toContain("mask: var(--icon-close) center / contain no-repeat;");
  // The old contract is gone: no rotated app icon and no :only-child magic.
  expect(css).not.toContain("rotate(45deg)");
  expect(css).not.toContain('[aria-hidden="true"]:only-child');
  expect(css).toMatch(/\.fab-action\s*\{[\s\S]*inline-size:\s*max-content;/);
  expect(css).toMatch(/\.fab-label\s*\{[\s\S]*box-shadow:\s*var\(--shadow\);/);
  expect(css).not.toContain("@media print");
});

test("FAB speed dial triggers carry no authored icon", () => {
  // The markers are FAB's own: an icon in the summary stacks under the close
  // glyph once open (the kitchen sink kept the old rotated-plus markup).
  const root = join(import.meta.dir, "..");
  const sources = ["demo/templates", "demo/sites", "docs/pages"].flatMap((dir) =>
    [...new Bun.Glob("**/*.{html,md}").scanSync(join(root, dir))].map((path) => join(dir, path)),
  );
  const offenders = [];
  let triggers = 0;
  for (const path of sources) {
    const source = readFileSync(join(root, path), "utf8");
    for (const [, body] of source.matchAll(
      /<details class="fab"[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>/g,
    )) {
      triggers++;
      if (body.trim()) offenders.push(path);
    }
  }
  // Guards the pattern itself: a markup reshape must not make this vacuous.
  expect(triggers).toBeGreaterThan(0);
  expect(offenders).toEqual([]);
});

test("app navigation stays semantic and app-layout owns its adaptive geometry", () => {
  const navCss = readCss("src/css/components/app-nav.css");
  const layoutCss = readCss("src/css/layout/app-layout.css");

  // "true" is section navigation, painted like the page (as on .nav-link).
  const current = '.app-nav > a:is([aria-current="page"], [aria-current="true"])';
  const currentRe = String.raw`\.app-nav > a:is\(\[aria-current="page"\], \[aria-current="true"\]\)`;
  expect(navCss).toContain(current);
  expect(navCss).toContain("env(safe-area-inset-bottom)");
  // A caption hyphenates before the anywhere break, which split
  // "Dashboard/s" in a five-tile bar. Headless engines ship no hyphenation
  // dictionary, so the rendered break cannot be asserted in the browser suite.
  expect(navCss).toMatch(
    /\.app-nav > :is\(a, button\) \{[^}]*hyphens: auto;[^}]*overflow-wrap: anywhere;/,
  );
  // Only the hover is contextual (a tint of the tile's ink, never the bar's
  // own --ui-hover-bg); the current tile keeps the --state-selected /
  // --state-selected-fg contract behind fallback-only hooks. The tinted hover
  // must precede the current rule and stay below it in :where(): a later or
  // stronger hover would repaint the current tile (asserted rendered in
  // tests/browser/app-nav-presentations.test.js).
  expect(navCss).not.toContain("--ui-hover-bg");
  // Labelled side rows lower the share to the .nav-link step (app-layout.css).
  const tintedHover = navCss.indexOf(
    "color-mix(in oklch, currentColor var(--app-nav-hover-mix, 10%), transparent)",
  );
  expect(tintedHover).toBeGreaterThan(-1);
  expect(tintedHover).toBeLessThan(navCss.indexOf(`${current} {`));
  expect(navCss).not.toMatch(/:is\([^)]*\):hover/);
  // States set the fill and ink; the presentation picks what paints them
  // (the icon pill here, the whole row in app-layout's labelled side nav).
  expect(navCss).toMatch(
    new RegExp(
      String.raw`${currentRe} \{[^}]*--app-nav-fill: var\(--app-nav-current-bg, var\(--state-selected\)\);[^}]*--app-nav-ink: var\(--app-nav-current-fg, var\(--state-selected-fg\)\);`,
    ),
  );
  expect(layoutCss).toMatch(
    /\.app-layout:not\(\[data-nav="rail"\]\) > \.app-nav > :is\(a, button\) \{[^}]*background: var\(--app-nav-fill, transparent\);/,
  );
  expect(navCss).toContain("min-block-size: var(--control-size-lg);");
  expect(navCss).toMatch(
    /> :is\(a, button\) > :where\(svg, img, \[aria-hidden="true"\]:not\(\.badge\)\)\s*\{[\s\S]*font-size: var\(--app-nav-icon-size\);[\s\S]*line-height: 1;/,
  );
  // The current tile is a full selected surface at the shared weight —
  // selection never changes text metrics. The positioning context sits on
  // every link so it does not move when one becomes current. In forced colors
  // --state-selected flattens, so a transparent border on a ::before overlay
  // is the structural cue the user agent turns visible (CONTRIBUTING.md
  // "Forced colors invariant"): no repaint into Highlight, no opt-out, and no
  // content-box shift from an element border. The rendered frame is asserted
  // in tests/browser/app-nav.test.js.
  expect(navCss).not.toMatch(/> a:is\(\[aria-current="page"\][^)]*\)\s*\{[^}]*font-weight:/);
  expect(navCss).toMatch(/\.app-nav > :is\(a, button\) \{[^}]*position: relative;/);
  expect(navCss).toMatch(
    new RegExp(
      String.raw`${currentRe}::before \{[^}]*border: var\(--border-width\) solid transparent;`,
    ),
  );
  expect(navCss).not.toContain("@media (forced-colors");
  expect(navCss).not.toMatch(/forced-color-adjust\s*:/);
  expect(navCss).not.toContain(".active");
  expect(navCss).not.toContain("@media (min-width:");

  expect(layoutCss).toContain('"topbar" auto');
  expect(layoutCss).toContain('"nav topbar" auto');
  expect(layoutCss).toContain(".app-layout > .app-nav");
  // The labelled row is scoped off the rail, which keeps the bar's tile: an
  // unscoped row rule would have to be undone there.
  expect(layoutCss).not.toContain(".app-layout > .app-nav > :is(a, button)");
  expect(layoutCss).toContain(".app-layout > .app-main");
  expect(layoutCss).toContain("block-size: var(--viewport-block);");
  expect(layoutCss).toContain(
    "padding-block-start: calc(var(--space-30) + env(safe-area-inset-top));",
  );
  expect(layoutCss).toContain("--app-nav-side-size: 12rem;");
  expect(layoutCss).toMatch(
    /\.app-layout > \.fab\s*\{[\s\S]*position: relative;[\s\S]*grid-area: main;[\s\S]*place-self: end;[\s\S]*inset: auto;[\s\S]*margin: var\(--fab-offset\);/,
  );
  expect(layoutCss).toMatch(
    /@media \(min-width: 48rem\)[\s\S]*\.app-layout > \.fab\s*\{[\s\S]*margin-block-end: max\(var\(--fab-offset\), env\(safe-area-inset-bottom\)\);/,
  );
  // The icon column follows the icon: a fixed 1.5rem left a smaller icon's
  // label adrift, and squeezed the label of a tile without one.
  expect(layoutCss).toContain("grid-template-columns: auto 1fr;");
  // A tile without an icon is not a second anatomy with rules of its own.
  expect(navCss + layoutCss).not.toContain(":not(:has(> :where(svg");
  expect(layoutCss).toContain("align-items: center;");
  expect(layoutCss).toMatch(
    /@media \(min-width: 48rem\)[\s\S]*?\.app-layout > \.app-nav\s*\{[^}]*gap: var\(--space-10\);[^}]*padding-inline: var\(--space-20\);/,
  );
});

test("application lists provide optional regions without owning their controls", () => {
  const css = readCss("src/css/components/list.css");
  const rules = readRules("src/css/components/list.css");

  /* The row is flex, not a three-track grid. A fixed template hands an absent
     region a track and a gap anyway: a row with no leading region put its
     content in the leading track and gave the flexible one to the trailing
     control, which inverts the documented "optional leading and trailing"
     contract. tests/browser/list-item.test.js measures the four shapes. */
  expect(css).toMatch(/\.list \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  expect(css).not.toMatch(/\.list > [^{]*\.list-item \{[^}]*grid-template-columns/);
  expect(css).toMatch(/\.list > li > \.list-item \{[^}]*display: flex;/);
  expect(css).toMatch(/\.list-item-content \{[^}]*flex: 1 1 0;/);
  expect(css).toMatch(/\.list-item-trailing \{[^}]*margin-inline-start: auto;/);
  expect(rules).not.toContain("justify-self");
  // Read through --items-align: a literal value would outrank .items-start.
  expect(css).toContain("align-items: var(--items-align, center);");
  // Row anatomy is fixed unless density or --list-item-gap retunes it; an
  // inherited rhythm class must not become the gap inside every row.
  expect(css).toContain("gap: var(--list-item-gap, var(--density-gap));");
  expect(css).not.toContain("--list-item-gap: var(--gap);");
  expect(css).toContain("min-block-size: var(--list-item-min-size);");
  expect(css).toContain("border-block-start: var(--list-divider);");
  expect(css).not.toContain("border-block: var(--list-divider);");
  // Grouped is opt-in: a bare list leaves the surface to its container, and
  // the grouped shell rounds the first and last row instead of clipping, so a
  // row flyout can still escape it.
  expect(css).not.toMatch(/\.list \{[^}]*background:/);
  expect(css).toMatch(/\.list\.grouped \{[^}]*background: var\(--surface-raised\);/);
  expect(css).toMatch(
    /\.list\.grouped \{[^}]*border: var\(--border-width\) solid var\(--border\);/,
  );
  expect(css).not.toMatch(/\.list\.grouped \{[^}]*overflow:/);
  expect(css).toContain(
    "border-start-start-radius: max(0px, calc(var(--list-radius) - var(--border-width)));",
  );
  expect(css).toContain(".list-item-content");
  // The content keeps its automatic (longest-word) minimum so the row wraps;
  // tests/browser/list-item.test.js measures the narrow cases.
  expect(css).toMatch(/\.list-item-content \{[^}]*max-inline-size: 100%;/);
  expect(css).not.toMatch(/\.list-item-content \{[^}]*min-inline-size/);
  expect(css).toContain("a.list-item");
  // Hover belongs to the row too: an independent overlaid sibling control must
  // not make the link lose its state.
  expect(css).toContain(".list > li:hover > a.list-item");
  // The divider is a real border, so it stays visible in forced colors without
  // a repaint block (CONTRIBUTING.md "Forced colors invariant").
  expect(css).not.toContain("@media (forced-colors: active)");
  expect(css).not.toContain("two-line");
  expect(css).not.toContain("three-line");
  // Long content wraps at words: anywhere would lower the min-content to one
  // character and the row would never wrap. .truncate stays the opt-in line.
  expect(css).toMatch(/\.list-item-title,\s*\.list-item-text \{[^}]*overflow-wrap: break-word;/);
  // Navigational current row ("page", or "true" for a master/detail item):
  // calm surface, normal text, inset selected trait.
  expect(css).toMatch(
    /a\.list-item:is\(\[aria-current="page"\], \[aria-current="true"\]\) \{[^}]*background: var\(--surface-subtle\);/,
  );
  expect(css).toMatch(
    /a\.list-item:is\(\[aria-current="page"\], \[aria-current="true"\]\)::before \{[^}]*border-inline-start: 2px solid var\(--state-selected\);/,
  );
  expect(css).not.toMatch(/a\.list-item\[aria-current[^}]*\{[^}]*font-weight:/);
  // Same containing-block rule as nav-list: every row link owns the context.
  expect(css).toMatch(/a\.list-item \{[^}]*position: relative;/);
});

test("indicator exposes only logical positioning", () => {
  const css = readCss("src/css/components/indicator.css");

  expect(css).toContain(".indicator-item.start");
  expect(css).toContain(".indicator-item.bottom");
  expect(css).toContain(".indicator-item.overlap");
  expect(css).toContain(".indicator-item:dir(rtl)");
  // The item owns no paint or size. Lifting a component's own cap
  // (max-inline-size: none) is not a size.
  expect(css).not.toMatch(
    /\.indicator-item\s*\{[^}]*?(?:background|box-shadow|(?<!max-)inline-size|block-size):/s,
  );
  expect(css).toMatch(/\.indicator \.indicator-item \{\s*max-inline-size: none;/);
});

test("steps derive markers from list order and keep state semantic", () => {
  const css = readCss("src/css/components/steps.css");

  expect(css).toContain("counter-increment: actual-step;");
  expect(css).toContain("content: counter(actual-step);");
  expect(css).toContain('[aria-current="step"]');
  // Intrinsic responsiveness: items fill then scroll, never squish below
  // --step-min. Both live on the horizontal composition, the only one with a
  // width budget to spend.
  expect(css).toMatch(/\n\.steps-horizontal > li \{[^}]*flex: 1 0 var\(--step-min\);/);
  expect(css).toMatch(
    /\n\.steps-horizontal > li \{[^}]*min-inline-size: max\(var\(--step-size\), var\(--step-min\)\);/,
  );
  expect(css).toMatch(/\n\.steps-horizontal \{[^}]*overflow-x: auto;/);
  /* Both axes are stated. `overflow-x: auto` alone computes the block axis to
     `auto` as well, and a row hugs fractional content with no slack, so a
     rounding difference raises a phantom vertical scrollbar. Clipping then
     happens at the padding edge, which is why a navigable row — and only a
     navigable row — reserves the focus ring's own width and offset. */
  expect(css).toMatch(/\n\.steps-horizontal \{[^}]*overflow-y: hidden;/);
  expect(css).toMatch(
    /\n\.steps-horizontal:has\(a\[href\]\) \{[^}]*padding-block: calc\(var\(--focus-outline-offset\) \+ var\(--focus-ring-width\)\);/,
  );

  /* The primitive's own rule carries no orientation. Any of these would put a
     layout decision on the class both compositions share — which is exactly
     what made `.steps` mean two things before, and what forced every horizontal
     rule to carry `:not(.steps-vertical)`. */
  const primitive = css.match(/\n\.steps \{([^}]*)\}/)[1];
  for (const orientation of [
    "flex-direction",
    "overflow",
    "inline-size",
    "grid-template",
    "text-align",
    "--step-min",
    "--step-gap",
    "--step-vertical-gap",
  ]) {
    expect(`${orientation} :: ${primitive.includes(orientation)}`).toBe(`${orientation} :: false`);
  }

  /* A step label may be an `a[href]`, and that is the whole interactive
     surface. A generic `:is(a[href], button, [tabindex])` would be selector
     weight spent on markup the component does not describe: no fixture, demo
     or documented example puts a `<button>` or a `tabindex` in a step. */
  const rules = readRules("src/css/components/steps.css");
  expect(rules).not.toContain("button");
  expect(rules).not.toContain("[tabindex]");

  /* No forced-colors branch. Painting a complete marker
     `Highlight`/`HighlightText` renders its own number or check unreadable, in
     the exact mode the branch would exist to help. Complete and upcoming do
     read alike in a numbered flow there, and `--step-complete-mark` is the
     honest answer — documented as such rather than patched around here. */
  expect(rules).not.toContain("forced-colors");
  expect(css).toContain("overscroll-behavior-inline: contain;");
  expect(css).toContain("content: var(--step-complete-mark, counter(actual-step));");
  // The connector is a whole background so a theme can drop in a gradient, an
  // image or nothing, and the line colour rides inside it as a gradient of the
  // step's own --step-line. A custom property resolves its var() before
  // inheritance, so a default --step-connector on .steps would freeze the
  // parent's colour and a .step-complete connector would never follow its state.
  expect(css).toMatch(
    /background: var\(\s*--step-connector,\s*linear-gradient\(var\(--step-line\), var\(--step-line\)\)/,
  );
  expect(css).not.toMatch(/\n\.steps \{[^}]*--step-connector:/);
});

/*
 * Orientation and labels are independent dimensions, so the whole responsive
 * contract is one container query plus one `:empty` rule per orientation.
 *
 * `>= 60rem` moves a labelled row's marker beside its label. Calibrated on
 * five steps, the widest supported row and therefore the binding case, and
 * pulling it down was measured and rejected — at 48rem that row does render
 * inline, with the connector collapsed to a 15px stub where the representation
 * promises the region a themed chevron lives in. Literal rem, because
 * `@container` cannot read a custom property: overriding `--step-min` moves the
 * scroll budget but not this threshold.
 *
 * `> li:empty` is not responsive at all, and that is the point: an empty step
 * is compact wherever it is put, with no size context, no variant class and
 * nothing hidden. `:empty` rather than `:has()` for two reasons — it says what
 * the markup says, the way `.badge:empty` already does, and it predates
 * `:has()` by a decade, so the compact shape survives the Degraded tier while
 * only the inline bonus depends on a modern selector.
 *
 * The assertions below are mostly negative, and they guard one rule: the
 * component never removes authored content to make a layout fit. The cheap
 * version of that — a narrow query hiding a four- or five-step row's labels,
 * `:has(> :nth-child(4))` to find the count, `:not(:has(a[href]))` so the
 * hiding does not clip a focus target to 1x1 — is a shape to keep out, not a
 * shape to tune.
 */
test("steps sizing follows content, and never hides a label", () => {
  const css = readCss("src/css/components/steps.css");
  /* The formatter wraps long selectors inside :has() and :is(), so match
     against a whitespace-normalised copy rather than the source lines. */
  const flatten = (s) =>
    s.replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")").replace(/, /g, ",");

  const queries = [...css.matchAll(/@container actual-container \(([^)]*)\)/g)].map((m) => m[1]);
  expect(queries).toEqual(["inline-size >= 60rem"]);

  const block = flatten(
    css.slice(css.indexOf("@container actual-container")).match(/\{([\s\S]*?)\n\}/)[1],
  );

  /* Every rule keyed on the row and gated on a label, spelled the same way
     throughout the query. Pinned as text because the formatter owns where these wrap,
     and a break landing outside the parens would turn a compound boundary into
     a descendant combinator — a `.steps-horizontal` inside a
     `.steps-horizontal`, which matches nothing and fails silently. Keying one
     on the shared `.steps` instead would reach a column that never asked to be
     measured. */
  expect([...block.matchAll(/(\.steps[^{}]*)\{/g)].map(([, sel]) => sel.trim())).toEqual([
    ".steps-horizontal:has(.step-label)",
    ".steps-horizontal:has(.step-label) > li",
    ".steps-horizontal:has(.step-label) > li::after",
    ".steps-horizontal:has(.step-label) > li:last-child",
  ]);

  /* It counts nothing and reads no state. One threshold serves 2 to 5, and a
     6+ row is out of contract rather than owed a curated fallback — selector
     weight on every supported row to be polite to one that is already wrong is
     the trade this component declines. */
  expect(block).not.toContain(":nth-child");
  expect(block).not.toContain("aria-current");

  // The inline connector is the only one a theme can repaint separately, and
  // it still falls back to --step-connector before the default line.
  expect(block).toContain("background: var(--step-inline-connector,var(--step-connector,");

  /* The compact form, asked of the item's own content, and small in both
     orientations: a marker's width instead of a reading width, aligned to the
     start of its share so the track runs edge to edge, and a final step with
     no share to fill. The connector must keep full shares even when mobile
     labelled end cells shrink to half shares. */
  expect(css).toMatch(
    /\n\.steps-horizontal > li:empty \{\n {2}flex: 1 1 0;\n {2}justify-items: start;\n {2}min-inline-size: var\(--step-size\);\n\}/,
  );
  const emptyConnector = readRules("src/css/components/steps.css").match(
    /\.steps-horizontal > li:empty::after \{([^}]*)\}/,
  )[1];
  expect(emptyConnector).toContain("inset-inline-start: var(--step-size);");
  expect(emptyConnector).toContain("inline-size: calc(100% - var(--step-size) + var(--step-gap));");
  expect(css).toMatch(/\n\.steps-horizontal > li:empty:last-child \{\n {2}flex: 0 0 auto;\n\}/);
  expect(css).toMatch(
    /\n\.steps-vertical > li:empty \{\n {2}grid-template-columns: var\(--step-size\);\n\}/,
  );
  /* Never `:has()`: that puts the compact form above the Degraded tier, and
     per item it hands bare text a marker floor while its wrapped peers keep
     `--step-min`. Read from the comment-free copy — the prose right above
     those rules names both spellings in order to reject them. */
  expect(readRules("src/css/components/steps.css")).not.toMatch(/> li:not\(:has|> li:has/);

  /* Why the row's rule is that small: its template declares the marker's row
     only, so a label creates the second one implicitly and an empty step gets
     neither an empty track nor the gap that comes with it. The column cannot
     do the same — `grid-auto-flow` is `row`, so an auto-placed label lands
     under its marker — so its second track is explicit and its `:empty` rule
     takes that one back. */
  expect(css).toMatch(/\n\.steps-horizontal > li \{[^}]*grid-template-rows: var\(--step-size\);\n/);
  expect(css).toMatch(
    /\n\.steps-vertical > li \{[^}]*grid-template-columns: var\(--step-size\) minmax\(0, 1fr\);/,
  );

  /* Nothing in the file hides a label, in any representation: no `.sr-only`
     clone, and no variant class asking an author to write content only to have
     it removed again. */
  expect(css).not.toContain("clip-path");
  expect(css).not.toContain("steps-markers");

  /* The one `a[href]` left is the focus-ring reservation, which exists because
     the row clips at its padding edge — not a guard deciding whether hiding a
     label is allowed. */
  expect([...css.matchAll(/^\.steps[^{}\n]*a\[href\][^{}\n]*\{/gm)].map(([sel]) => sel)).toEqual([
    ".steps-horizontal:has(a[href]) {",
  ]);
});

/*
 * The two orientations are peers on a shared primitive, not a base and a
 * variant: `<ol class="steps steps-horizontal">` and
 * `<ol class="steps steps-vertical">`. Neither is the default, so neither has
 * to be excluded from the other and neither inherits layout it must undo.
 *
 * The payoff is measurable in what is absent. The column resets no overflow, no
 * overscroll-behavior, no flex basis, no grid-template-rows, no min-inline-size
 * and no text-align — six declarations that existed only while `.steps` meant
 * "the component" and "horizontal" at once. The row, in turn, carries no
 * `:not(.steps-vertical)`.
 */
test("steps keep the two orientations as peers on a shared primitive", () => {
  const css = readCss("src/css/components/steps.css");
  const rules = readRules("src/css/components/steps.css");

  // Not `.vertical`: the orientation is part of the component's own namespace.
  expect(css).not.toContain(".steps.vertical");
  expect(css).toContain("\n.steps-vertical {");
  expect(css).toContain("\n.steps-horizontal {");

  /* Both compositions are opt-in and neither excludes the other.
     `.steps.steps-vertical` would be the old variant spelling — the primitive
     doubling as the horizontal default — and `:not(.steps-vertical)` is the
     guard that spelling forced onto every horizontal rule. */
  expect(rules).not.toContain(".steps.steps-vertical");
  expect(rules).not.toContain(":not(.steps-vertical)");
  expect(rules).not.toContain(":not(.steps-horizontal)");
  expect(rules).not.toContain(":is(.steps,");

  expect(css).toMatch(/\n\.steps-vertical \{[^}]*flex-direction: column;/);

  /* Nothing here undoes the row, because the row never applied. The column is
     not a scroll container, so it has no overflow to restore; its items are not
     row items, so they have no flex or min-inline-size to unset. Each of these
     was a declaration in the variant version. */
  const vertical = css.slice(css.indexOf("\n.steps-vertical {"));
  for (const undo of [
    "overflow: visible",
    "overscroll-behavior: auto",
    "flex: none",
    "grid-template-rows: auto",
    "min-inline-size: 0",
    "text-align: start",
  ]) {
    expect(`${undo} :: ${vertical.includes(undo)}`).toBe(`${undo} :: false`);
  }

  // Marker column then label, with the connector running down the track.
  expect(css).toMatch(
    /\n\.steps-vertical > li \{[^}]*grid-template-columns: var\(--step-size\) minmax\(0, 1fr\);/,
  );
  expect(css).toMatch(
    /\n\.steps-vertical > li::after \{[\s\S]*?inline-size: var\(--step-line-size\);/,
  );

  /* `justify-items` is the one declaration that survived the audit rather than
     the copy: grid items blockify, so without it an `a.step-label` stretches
     across the whole 1fr track — measured at 264px against 75px — giving a
     vertical link a full-width focus ring where the row gives the same link a
     box that hugs its text. */
  expect(css).toMatch(/\n\.steps-vertical > li \{[^}]*justify-items: start;/);

  /* No --step-vertical-connector hook. The horizontal --step-connector cannot
     transpose onto this geometry, but nothing has asked for a vertical one and
     .steps-vertical > li::after is a perfectly reachable override — API a real
     design has not requested is API not worth publishing. The track still
     follows each step's own --step-line. */
  expect(css).not.toMatch(/var\(--step-vertical-connector|--step-vertical-connector:/);
  expect(css).toMatch(
    /\n\.steps-vertical > li::after \{[\s\S]*?linear-gradient\(var\(--step-line\), var\(--step-line\)\)/,
  );

  /* The connector's geometry is per composition, so the primitive may not set
     `content` on `> li::after` and then take it back on `:last-child`: that
     pits two rules against each other and makes the outcome a specificity
     question. The primitive states the condition instead, and a pseudo-element
     with no content generates no box, so neither composition can trail a line
     past the final step however it writes its geometry. */
  expect(css).toContain(".steps > li:not(:last-child)::after");
  expect(rules).not.toContain("content: none");
  expect(rules).not.toMatch(/\n\.steps-(horizontal|vertical) > li::after \{[^}]*content:/);
});

/*
 * The label is the quiet half of the anatomy: the marker carries the state, so
 * the text sits a notch below it and only the current step earns extra weight.
 *
 * The size in particular belongs to the component and not to a representation.
 * Scoped inside a container block it would resize the text as the reader
 * dragged a window, on top of the layout move the threshold already makes —
 * and it would have to be repeated once per supported step count.
 */
test("steps keep the label a notch below the marker, at one size throughout", () => {
  const css = readCss("src/css/components/steps.css");
  const enhancement = css.indexOf("@container actual-container");

  const label = css.match(/\n\.steps \.step-label \{([^}]*)\}/);
  expect(label).not.toBeNull();
  expect(label[1]).toContain("font-size: var(--font-size-sm);");
  expect(label[1]).toContain("line-height: var(--line-height-tight);");
  // Declared on the component, above the container blocks, so no threshold can
  // change it — and no representation may set a font-size of its own.
  expect(css.indexOf(label[0])).toBeLessThan(enhancement);
  expect(css.slice(enhancement)).not.toContain("font-size:");

  // Selection never changes text metrics: current already owns an accented
  // marker with a doubled border, complete its filled disc. Neither sets a
  // label weight.
  expect(css).not.toMatch(/> \[aria-current="step"\] \.step-label \{[^}]*font-weight/);
  expect(css).not.toMatch(/> \.step-complete[^{]*\.step-label \{[^}]*font-weight/);

  /* Combinators say what they mean. `> li` and `> [aria-current="step"]` are
     the sequence's own items, so a nested list is not swept in; the label
     inside one is then reached as a plain descendant, because the framework
     owns that structure and restating it protects nothing. No `.step-label`
     rule may re-state `> li >` to reach a property that does not need it. */
  expect(css).not.toMatch(/> li > \.step-label \{[^}]*(font-|position|color)/);

  /* --link is a theme hook, so a navigable label must not inherit a link colour
     that would read ahead of the marker states. The underline is untouched:
     that is what still signals the link. `color: inherit` rides in the label
     rule rather than in a separate `a.step-label` one — a span inherits its ink
     anyway, so the extra rule only ever served the link. */
  expect(label[1]).toContain("color: inherit;");
  expect(readRules("src/css/components/steps.css")).not.toContain("a.step-label");
  expect(label[1]).not.toContain("text-decoration");

  /* And it stays scoped, unlike `.menu-item-text` and the other sub-part
     classes in this framework. A bare `.step-label` weighs (0,1,0) — exactly
     `.prose :where(a)` — so a stepper inside prose would be decided by the
     order the bundle happens to concatenate two files in. */
  expect(css).not.toMatch(/\n\.step-label \{/);

  /* Vertical puts the label beside a taller marker: centre a single line on it,
     and let a wrapped one fall back to the row's start alignment. This is the
     one label rule that keeps `> li >` — `align-self` is a grid-item property,
     so the declaration is meaningless on anything but a direct child. */
  expect(css).toMatch(/\n\.steps-vertical > li > \.step-label \{[^}]*align-self: center;/);
});

test("rating keeps radio order and cumulative fill progressive", () => {
  const css = readCss("src/css/components/rating.css");

  expect(css).toContain('.rating > input[type="radio"]');
  expect(css).toContain("@supports selector(:has(*))");
  expect(css).toContain(':has(~ input[type="radio"]:checked)');
  expect(css).toContain(':hover ~ input[type="radio"]');
  expect(css).toMatch(/\.rating\s*\{[^}]*?gap:\s*0;/s);
  expect(css).toContain("inline-size: calc(var(--rating-size) + var(--rating-gap));");
  // An unfilled radio draws the empty shape; each of the four fill rules
  // (checked, focus, before-checked, hover preview) swaps in the filled one
  // through --rating-shape, never mask-image: a state rule outranks the
  // forced-colors mask: none, and its mask-image clipped the native radio.
  expect(css).toMatch(/\bmask:\s*var\(--rating-shape, var\(--rating-star-empty\)\) center/);
  expect(css.match(/--rating-shape: var\(--rating-star\);/g)).toHaveLength(4);
  expect(css).not.toMatch(/^\s*(-webkit-)?mask-image:/m);
  // The read-only display's composite mask holds var(): unguarded, an engine
  // without composite keywords invalidates it at computed time (no mask).
  expect(css).toMatch(/@supports \(mask-composite: intersect\) \{\s*\.rating\[role="img"\]/);
  expect(css).toContain("background: var(--rating-empty);");
  expect(css).toContain("background: var(--rating-color);");
  expect(css).not.toContain("opacity: 0.25");
  // A declaration, not the clip-path attribute inside the outline star's SVG.
  expect(css).not.toMatch(/^\s*clip-path:/m);
  expect(css).not.toContain("row-reverse");
  // The empty fill holds color-mix() in a custom property: unguarded, an
  // engine without it invalidates the fill instead of keeping --border.
  expect(css).toMatch(
    /@supports \(color: color-mix\(in oklab, red, white\)\) \{\s*\.rating \{\s*--rating-empty: color-mix/,
  );
  expect(css).toContain("@media (forced-colors: active)");
  expect(css).toMatch(/@media \(forced-colors: active\)[\s\S]*?appearance:\s*auto;/);
});

const FIELD_INSET_OUTLINE =
  /outline:\s*var\(--focus-ring-width\) solid var\(--form-invalid-border, var\(--focus\)\);\s*outline-offset:\s*calc\(var\(--focus-ring-width\) \* -1\);/;

test("controls never zero the outline in their base style", () => {
  const css = readCss("src/css/forms/control.css").replace(/\/\*[\s\S]*?\*\//g, "");

  expect(css).toContain(".input:focus-visible");
  // Text controls paint an inset outline, so the indicator never depends on a
  // box-shadow halo. Offset = -width is what keeps it inside: any smaller
  // offset bleeds outward (-1px on a 3px outline paints 2px outside).
  expect(css).toMatch(
    new RegExp(
      String.raw`\.select:focus-visible:not\(:disabled\)\s*\{[^}]*` +
        FIELD_INSET_OUTLINE.source +
        String.raw`[^}]*box-shadow:\s*var\(--control-shadow, var\(--shadow-inset, none\)\);`,
    ),
  );
  expect(css).not.toMatch(/outline\s*:\s*(none|0)\b/);
});

test("text controls keep per-control inset focus, even joined or themed", () => {
  const joinCss = readCss("src/css/components/join.css");
  const customCss = readCss("src/css/forms/custom-select.css");
  const gradientCss = readCss("src/css/themes/gradient.css");

  // No group ring to extend: the join never moves focus onto itself.
  // (comment-free: the prose above names the removed treatment explicitly.)
  expect(readRules("src/css/components/join.css")).not.toContain(":focus-visible");
  expect(joinCss).not.toContain("box-shadow: none;");
  // One wrapper level is supported generically: corners inherit, the flex
  // item wrapper carries the primary-edge z-index, and the outline action's
  // own variant supplies the composite border.
  expect(joinCss).toContain(".join > * > :is(.input, .textarea, .select)");
  expect(joinCss).toMatch(/border-radius:\s*inherit;/);
  expect(joinCss).toContain(".join > :has(> :is(.input, .textarea, .select))");
  // The outline's own --border-control edge makes the old field-join override
  // redundant, and without it a pressed outline keeps its state border.
  expect(joinCss).not.toContain("--btn-border-color: var(--intent, var(--border-control))");
  expect(joinCss).not.toContain("combo-box");
  // The custom-select open state follows the same inset recipe.
  expect(customCss).toMatch(new RegExp(String.raw`&:open \{[^}]*` + FIELD_INSET_OUTLINE.source));
  // gradient keeps the outer halo as the demo of the other style.
  expect(gradientCss).toMatch(
    // The halo follows validation like the border does.
    /\[data-theme="gradient"\] :is\(\.input, \.textarea, \.select\):is\(:focus-visible, :open\):not\(:disabled\) \{[^}]*--control-border: var\(--focus\);[^}]*outline: 2px solid transparent;[^}]*box-shadow: 0 0 0 var\(--focus-ring-width\)\s*color-mix\(in oklch, var\(--form-invalid-border, var\(--focus\)\)/,
  );
});

test("action focus is a solid --focus line with the shared offset", () => {
  const cssRoot = join(import.meta.dir, "..", "src", "css");
  const cssFiles = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.css$/.test(entry)) cssFiles.push(readFileSync(full, "utf8"));
    }
  };
  walk(cssRoot);
  const source = cssFiles.join("\n").replace(/\/\*[\s\S]*?\*\//g, "");

  // Trap: a ring derived from the intent or re-declared by a context (the old
  // --focus-ring / --btn-focus-color) fell to 1.1:1 on a dark band and to
  // 1.0:1 on a card nested in it. One theme-guaranteed token needs no tracking.
  expect(source).not.toMatch(/--focus-ring(?!-width)/);
  expect(source).not.toContain("--btn-focus");

  // Both ring colors, or a segment's ring escapes the offset check below.
  const actionRules = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , body]) =>
    /outline:\s*var\(--focus-ring-width\) solid var\((--focus|--segment-focus, var\(--focus\))\);/.test(
      body,
    ),
  );
  expect(actionRules.length).toBeGreaterThan(0);
  const segmentRules = actionRules.filter(([, , body]) => body.includes("--segment-focus"));
  expect(segmentRules.length).toBeGreaterThan(0);

  for (const [, rawSelector, body] of actionRules) {
    const selector = rawSelector.trim();
    if (body.includes("--segment-focus")) {
      expect(selector, "--segment-focus is the segment's ring only").toMatch(/^\.segment:/);
    }
    if (selector === ".tab:focus-visible") {
      // A tab's ring is inset so it remains attached to the tab strip.
      expect(body, selector).toMatch(/outline-offset:\s*-2px;/);
    } else if (selector.startsWith(".segment:")) {
      // Inset: the track's padding is narrower than an offset ring, which
      // would cover the neighbouring segment (focus.css).
      expect(body, selector).toMatch(/outline-offset:\s*calc\(var\(--focus-ring-width\) \* -1\);/);
    } else {
      expect(body, selector).toMatch(/outline-offset:\s*var\(--focus-outline-offset\);/);
    }
  }
});

/*
 * Generic and component outlines share the themed color and width; only the
 * generic line exposes author replacement hooks. Keep component geometry
 * independent without introducing hard-coded widths or intent colors.
 */
test("every framework outline is one of the two focus contracts", () => {
  const cssRoot = join(import.meta.dir, "..", "src", "css");
  const ALLOWED = new Set([
    // Boxed-component ring; fields swap in the invalid color (the exception).
    "var(--focus-ring-width) solid var(--focus)",
    "var(--focus-ring-width) solid var(--form-invalid-border, var(--focus))",
    // Generic fallback and its pointer-focus removal.
    "var(--focus-outline, var(--focus-ring-width) solid var(--focus-outline-color, var(--focus)))",
    "0",
    // Forced-colors carriers: the ring itself is a shadow or a Canvas gap.
    "2px solid transparent",
    "2px solid Canvas",
  ]);
  // File-scoped exceptions, never a precedent for --card-focus and the like.
  // A segment's ring is inset on its own fill, not on --surface where --focus
  // holds 3:1, so a custom selected fill lends it its foreground (internal).
  const SCOPED = {
    "segmented.css": ["var(--focus-ring-width) solid var(--segment-focus, var(--focus))"],
  };
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        // Demo themes restyle focus on purpose (gradient's halo).
        if (entry !== "themes") walk(full);
      } else if (entry.endsWith(".css")) {
        const source = readFileSync(full, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
        for (const [, prop, value] of source.matchAll(
          /(?<![\w-])(outline(?:-color)?)\s*:\s*([^;]+);/g,
        )) {
          found.push({ file: entry, prop, value: value.trim() });
        }
      }
    }
  };
  walk(cssRoot);

  expect(found.length).toBeGreaterThan(0);
  for (const { file, prop, value } of found) {
    expect(prop, `${file}: ${prop}: ${value}`).toBe("outline");
    expect(
      [...ALLOWED, ...(SCOPED[file] ?? [])].some(
        (allowed) => allowed.replace(/\s+/g, "") === value.replace(/\s+/g, ""),
      ),
      `${file}: outline: ${value}`,
    ).toBe(true);
  }
  // Only the baseline reads the fallback hook.
  expect(found.filter((f) => f.value.includes("--focus-outline,")).map((f) => f.file)).toEqual([
    "focus.css",
  ]);
});

/*
 * .column-layout places each child from two hooks. The geometry is asserted
 * in tests/browser/column-layout.test.js; the source keeps the two invariants
 * that geometry alone would not explain.
 */
test("column-layout keeps auto-placement and local coordinates", () => {
  const css = readCss("src/css/layout/column-layout.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const child = css.match(/:where\(\.column-layout\) > \*\s*\{([^}]*)\}/)?.[1] ?? "";

  /* The start defaults to auto, never to a line: a definite start on every
     child disables auto-placement, so an 8 + 4 pair would stack. */
  expect(child).toContain("grid-column-start: var(--column-start, auto);");
  expect(child).not.toMatch(/grid-column:\s*1 \/ -1;/);

  /* The hooks are reset on each child, not on the canvas: a nested canvas
     needs its own coordinates for its placement in the parent. */
  expect(child).toContain("--column-start: initial;");
  expect(child).toContain("--column-span: initial;");
  expect(css).not.toMatch(/\.column-layout\s*\{[^}]*--column-(start|span)/);

  /* Twelve tracks, fixed, with no min-content floor. */
  expect(css).toContain("grid-template-columns: repeat(12, minmax(0, 1fr));");
  expect(css).not.toContain("--column-count");
});

test("motion tokens: presence pair exists, no generic easing leaks, exceptions hold", () => {
  const tokensCss = readCss("src/css/core/tokens.css");
  const cssRoot = join(import.meta.dir, "..", "src", "css");

  const cssFiles = new Map();
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.css$/.test(entry)) cssFiles.set(entry, readFileSync(full, "utf8"));
    }
  };
  walk(cssRoot);

  const source = [...cssFiles.values()].join("\n").replace(/\/\*[\s\S]*?\*\//g, "");

  /* Generic `--ease` stays gone: state/interaction motion uses the CSS
     default `ease`, shake and View Transitions included. The presence pair
     `--ease-enter` / `--ease-exit` is the dedicated vocabulary; the exact
     patterns below never match those prefixed names. */
  expect(tokensCss).not.toMatch(/--ease\s*:/);
  expect(source).not.toMatch(/var\(--ease\)/);
  expect(tokensCss).toContain("--ease-enter: cubic-bezier(0.2, 0, 0, 1);");
  expect(tokensCss).toContain("--ease-exit: cubic-bezier(0.4, 0, 1, 1);");

  /* Presence semantics spread only where open and closed states own separate
     easing values (status-bar, modal, drawer). */
  for (const file of ["status-bar.css", "modal.css", "drawer.css"]) {
    expect(cssFiles.get(file)).toContain("var(--ease-enter)");
    expect(cssFiles.get(file)).toContain("var(--ease-exit)");
  }

  /* Shared-single-transition toggles stay on neutral `ease`; their exclusion
     is documented in tokens.md, not an oversight. */
  for (const file of ["tooltip.css", "flyout.css"]) {
    expect(cssFiles.get(file)).not.toMatch(/var\(--ease-(enter|exit)\)/);
  }
});

/*
 * The z-index scale is a public token table, and the docs are the only place
 * that says what each layer orders. Nothing else fails when a token is added
 * or removed: --z-tooltip could be deleted from tokens.css and the table would
 * keep advertising it, which is exactly how it would have outlived the
 * tooltip's move to the top layer.
 *
 * Scoped to --z-* on purpose. Synchronising every custom property with its
 * documentation would turn the token docs into generated output; this is one
 * small closed set whose whole point is to be read as an ordering, so a stale
 * row is a wrong ordering rather than a stale description.
 */
test("the documented z-index scale matches the tokens", () => {
  const declared = new Map(
    [...readCss("src/css/core/tokens.css").matchAll(/^\s*(--z-[\w-]+):\s*([^;]+);/gm)].map(
      ([, name, value]) => [name, value.trim()],
    ),
  );
  const documented = new Map(
    [
      ...readCss("docs/pages/foundations/tokens.md").matchAll(
        /^\|\s*`(--z-[\w-]+)`\s*\|\s*([^|]+?)\s*\|/gm,
      ),
    ].map(([, name, value]) => [name, value]),
  );

  expect(declared.size).toBeGreaterThan(0);
  expect([...documented.keys()].sort()).toEqual([...declared.keys()].sort());
  for (const [name, value] of declared) {
    expect(documented.get(name)).toBe(value);
  }
});

/*
 * --surface is painted material and may be translucent. Ink and rings read
 * the opaque roles (--surface-solid-fg, --surface-opaque): a glass palette
 * turned tooltip text and the range-thumb separator 10% opaque when they
 * borrowed --surface. tests/browser/translucent-surface.test.js checks the
 * rendered result; this also covers what a browser cannot read back, such as
 * slider-thumb shadows.
 */
test("ink and rings never read the translucent-capable --surface", () => {
  const cssRoot = join(import.meta.dir, "..", "src", "css");
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith(".css")) {
        const source = readFileSync(full, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
        for (const [, prop] of source.matchAll(
          /(?<![\w-])(color|box-shadow|--[\w-]+-(?:fg|ring))\s*:\s*[^;{}]*var\(--surface\)[^;{}]*;/g,
        )) {
          found.push(`${entry}: ${prop}`);
        }
      }
    }
  };
  walk(cssRoot);
  // The role defaults themselves, equal to --surface on an opaque palette.
  expect(found).toEqual(["theme.css: --surface-solid-fg"]);
});
