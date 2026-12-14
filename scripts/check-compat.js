/*
 * Capability floor audit. Run with bun run check:compat.
 *
 * Answers: which capabilities above the CSS floor are used on a path that does
 * not degrade? Two kinds of above-floor use are acceptable:
 *
 *   - safe-drop: an unknown declaration/value is ignored and the previous
 *     declaration or default wins — the component keeps working, only an
 *     enhancement is lost. No gate required.
 *   - structural: the rule changes which elements get styles or how a layout
 *     behaves. Must be inside @supports (or have a comment on the preceding
 *     lines explaining why the fallback keeps the base functional).
 *
 * @supports is the simplest machine-readable boundary, not an architectural
 * requirement in itself. When an unsupported selector already drops the
 * enhancement cleanly and the base stays fully functional, a documented
 * justification (isJustified below) or a ledger entry is equally valid. A
 * behaviorally redundant @supports wrapper kept only to satisfy this checker is
 * a simplification candidate (docs/design-notes/browser-support.md): improve
 * the checker/ledger rather than let the wrapper harden into a convention.
 * Encoded hierarchy: architecture > readability > tooling.
 *
 * Violations fail the pipeline. Tier controls how a use is *reported*, not
 * whether it needs a gate: kind says what happens on an engine that lacks the
 * capability, and only kind can excuse a use.
 *
 * Selector lists get a separate audit: an above-floor pseudo-class sharing a
 * comma-separated rule with baseline selectors discards the whole rule on an
 * engine that lacks it, taking the baseline styling down with it. Split such
 * rules so each selector's degradation stays its own.
 *
 * The floor here is the Degraded tier, not Minimal. Minimal is the JavaScript
 * baseline; a Degraded browser runs no supported runtime but still receives
 * every stylesheet, so CSS owes its fallbacks that far down. Raising Minimal
 * therefore does not turn a CSS capability into baseline — it only moves the
 * tier label a capability is reported under.
 *
 * Tier says which Actual tier first guarantees the capability: "minimal" is
 * lost only on Degraded, "recommended" is lost across part of Minimal too, and
 * "optional" is guaranteed by no tier — either because it lands above
 * Recommended on some engine, or because it is capability-shaped rather than
 * version-shaped.
 *
 * An optional structural capability needs a machine-checkable escape hatch
 * rather than a prose one: a comment explaining why a capability needs a gate
 * reads, to a keyword matcher, exactly like a comment excusing its absence, so
 * isJustified() would wave through a rule whose @supports had been deleted.
 * Mark it `supportsOnly`: only an enclosing @supports excuses it.
 *
 * CSS floor (Degraded): Firefox 78 / Safari 14 / Chromium 88.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const SRC = join(ROOT, "src");

const FEATURES = [
  { name: "color-mix()", pattern: /color-mix\(/gi, kind: "safe-drop", tier: "minimal" },
  {
    name: "oklch()/oklab()",
    pattern: /\bokl(?:ch|ab)\(/gi,
    kind: "safe-drop",
    tier: "minimal",
  },
  {
    name: "dvh/svh/lvh units",
    pattern: /\b(?:d|l|s)vh\b/gi,
    kind: "safe-drop",
    tier: "minimal",
  },
  /* Scrollbar styling lands in Chromium 121 and Safari 18.2, so it is above
     Recommended on WebKit and belongs to no tier. An engine that knows none of
     the three draws its native scrollbar, which is the intended fallback. */
  {
    name: "scrollbar-gutter",
    pattern: /scrollbar-gutter\b/gi,
    kind: "safe-drop",
    tier: "optional",
  },
  {
    name: "scrollbar-width",
    pattern: /scrollbar-width\b/gi,
    kind: "safe-drop",
    tier: "optional",
  },
  {
    name: "scrollbar-color",
    pattern: /scrollbar-color\b/gi,
    kind: "safe-drop",
    tier: "optional",
  },
  { name: "light-dark()", pattern: /light-dark\(/gi, kind: "safe-drop", tier: "recommended" },
  {
    name: "text-wrap: balance",
    pattern: /text-wrap:\s*balance/gi,
    kind: "safe-drop",
    tier: "recommended",
  },
  { name: "field-sizing", pattern: /field-sizing\b/gi, kind: "safe-drop", tier: "recommended" },
  /* :has() and @container are guaranteed from Minimal up, so a Minimal browser
     never needs their fallbacks — Degraded does, which is why they stay
     tracked as structural rather than being dropped when Minimal rose. */
  { name: ":has()", pattern: /:has\(/gi, kind: "structural", tier: "minimal" },
  /* Firefox 78 supports :is()/ :where(), but direct :not() lists need 84.
     Inspect argument depth so compatible :not(:is(...)) stays baseline. */
  {
    name: ":not() selector lists",
    pattern: /:not\(/gi,
    matches: (css, match) =>
      splitSelectorList(css.slice(match.index + match[0].length), true).length > 1,
    kind: "structural",
    tier: "minimal",
  },
  {
    name: "@container queries",
    pattern: /@container\b/gi,
    kind: "structural",
    tier: "minimal",
  },
  { name: "subgrid", pattern: /subgrid/gi, kind: "structural", tier: "minimal" },
  /* RTL is :dir() only (Chromium 120, Safari 16.4); Degraded keeps the
     logical layout but not the physical mirroring. */
  { name: ":dir()", pattern: /:dir\(/gi, kind: "safe-drop", tier: "minimal" },
  {
    name: "anchor positioning",
    pattern: /(?:position-anchor|position-area|anchor-name|anchor-size)\b/gi,
    kind: "safe-drop",
    tier: "optional",
  },
  /* Chromium-only for now; every use follows a plain declaration of the same
     property, which the engines without it keep. */
  { name: "calc-size()", pattern: /calc-size\(/gi, kind: "safe-drop", tier: "optional" },
  /* Baseline 2026. Used only as a stagger index: an engine without it drops
     the declaration and the group reveals together. */
  { name: "sibling-index()", pattern: /sibling-index\(/gi, kind: "safe-drop", tier: "optional" },
  /* Chromium-only: an engine without it starts the strip at its first item. */
  {
    name: "scroll-initial-target",
    pattern: /scroll-initial-target\b/gi,
    kind: "safe-drop",
    tier: "optional",
  },
  /* Not a safe drop: the `animation` beside it would run on time instead,
     end at once and pin its last keyframe. supportsOnly: only an @supports
     excuses it, never prose — "without" in a file header would. */
  {
    name: "scroll-driven animations",
    pattern: /animation-timeline\b/gi,
    kind: "structural",
    tier: "optional",
    supportsOnly: true,
  },
];

const JUSTIFIED =
  /(?:progressive|minimal|enhancement|fallback|unsupported|without|retain|degrade|optional|justif|why|browsers)/i;

/*
 * Grandfathered progressive decisions: features used above the CSS floor with
 * an explicitly documented fallback (see the cited source comments). Any use
 * outside these files still needs a local why comment. This ledger is the
 * "degrading below the floor is an explicit decision" record — extend it in
 * the same commit as the source comment that documents the fallback.
 */
const PROGRESSIVE = {
  "src/css/components/alert.css": [":has()", ":not() selector lists"],
  "src/css/forms/validation.css": [":has()"],
  "src/css/components/join.css": [":has()"],
  "src/css/effects/aura.css": [":has()"],
  "src/css/components/modal.css": [":has()"],
  "src/css/forms/choice-card.css": [":has()"],
  "src/css/forms/choice.css": [":has()"],
  "src/css/components/segmented.css": [":has()"],
  "src/css/forms/color-swatch.css": [":has()"],
  "src/css/layout/grid.css": ["@container queries"],
  "src/css/layout/container-query.css": ["@container queries"],
};

function walkCss(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walkCss(full));
    else if (entry.name.endsWith(".css")) files.push(full);
  }
  return files;
}

/* Ranges of top-level @supports blocks, so a match inside one counts as guarded. */
function supportsRanges(css) {
  const ranges = [];
  for (const m of css.matchAll(/@supports/gi)) {
    let i = m.index + m[0].length;
    let parens = 0;
    while (i < css.length) {
      const ch = css[i];
      if (ch === "(") parens++;
      else if (ch === ")") parens--;
      else if (ch === "{" && parens === 0) break;
      i++;
    }
    if (i >= css.length) continue;
    let depth = 1;
    let j = i + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") depth--;
      j++;
    }
    ranges.push([m.index, j]);
  }
  return ranges;
}

function isGuarded(index, ranges) {
  return ranges.some(([start, end]) => index > start && index < end);
}

/* The comment attached to the rule (back to the previous rule boundary) or the
   file header justifies an unguarded structural use. */
function isJustified(css, index) {
  const lineStart = css.lastIndexOf("\n", index - 1) + 1;
  const ruleStart = css.lastIndexOf("}", lineStart - 1) + 1;
  const segment = css.slice(ruleStart, lineStart);
  if (JUSTIFIED.test(segment)) return true;
  const header = css.match(/^\/\*[\s\S]*?\*\//);
  return Boolean(header && JUSTIFIED.test(header[0]));
}

function rel(file) {
  return relative(ROOT, file).replaceAll(sep, "/");
}

function splitSelectorList(prelude, stopAtClosingParen = false) {
  const selectors = [];
  let start = 0;
  let depth = 0;
  let quote = null;
  let escaped = false;

  for (let index = 0; index < prelude.length; index++) {
    const char = prelude[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (stopAtClosingParen && char === ")" && depth === 0) {
      selectors.push(prelude.slice(start, index).trim());
      return selectors.filter(Boolean);
    }
    if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (char === "," && depth === 0) {
      selectors.push(prelude.slice(start, index).trim());
      start = index + 1;
    }
  }

  selectors.push(prelude.slice(start).trim());
  return selectors.filter(Boolean);
}

function vendorSignature(selector) {
  const prefixes = new Set(
    [...selector.matchAll(/::-(moz|webkit)-/gi)].map((match) => match[1].toLowerCase()),
  );
  return prefixes.size === 0 ? "standard" : [...prefixes].sort().join("+");
}

/* Pseudo-classes above the floor that discard their whole rule when the
   engine does not know them. Only a mixed list is a violation: alone in a
   rule the drop is the intended degradation, but sharing a rule with a
   baseline selector takes that styling down with it. :has() is not listed —
   FEATURES already flags every unguarded use as structural, mixed or not. */
const LIST_BREAKING_PSEUDOS =
  /:(?:focus-visible|user-valid|user-invalid|target-current|popover-open|modal|autofill|fullscreen|dir)\b/i;

/* :is()/:where() arguments are a forgiving selector list: an unsupported
   selector inside them is dropped alone and cannot take the rule down. */
function stripForgivingSelectorArgs(selector) {
  let result = "";
  let cursor = 0;
  for (const match of selector.matchAll(/:(?:is|where)\(/gi)) {
    // A nested :is()/:where() already consumed by its enclosing call sits
    // before the cursor; honoring it would rewind the cursor and re-expose
    // the enclosing list's tail to the audit.
    if (match.index < cursor) continue;
    let depth = 0;
    let end = match.index + match[0].length - 1;
    for (; end < selector.length; end++) {
      if (selector[end] === "(") depth++;
      else if (selector[end] === ")") {
        depth--;
        if (depth === 0) {
          end++;
          break;
        }
      }
    }
    result += selector.slice(cursor, match.index);
    cursor = end;
  }
  return result + selector.slice(cursor);
}

export function mixedBreakingSelectorLists(css) {
  const violations = [];
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => " ".repeat(comment.length));

  for (const match of withoutComments.matchAll(/([^{}]+)\{/g)) {
    const prelude = match[1].trim();
    if (prelude.startsWith("@") || !prelude.includes(",")) continue;

    const breaking = splitSelectorList(prelude).map((selector) =>
      LIST_BREAKING_PSEUDOS.test(stripForgivingSelectorArgs(selector)),
    );
    if (!breaking.some(Boolean) || breaking.every(Boolean)) continue;

    const selectorOffset = match[1].search(/\S/);
    violations.push({
      line: lineNo(css, match.index + Math.max(selectorOffset, 0)),
      selector: prelude,
    });
  }

  return violations;
}

export function mixedVendorSelectorLists(css) {
  const violations = [];
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => " ".repeat(comment.length));

  for (const match of withoutComments.matchAll(/([^{}]+)\{/g)) {
    const prelude = match[1].trim();
    if (prelude.startsWith("@") || !prelude.includes("::-")) continue;

    const signatures = new Set(splitSelectorList(prelude).map(vendorSignature));
    const signature = [...signatures].join(", ");
    if (signatures.size === 1 && !signature.includes("+")) continue;

    const selectorOffset = match[1].search(/\S/);
    violations.push({
      line: lineNo(css, match.index + Math.max(selectorOffset, 0)),
      selector: prelude,
    });
  }

  return violations;
}

/*
 * Unprefixed appearance is Safari 15.4: below it a rating radio kept its native
 * blue ring under the star mask. The prefix is the only fix, so neither a
 * comment nor @supports excuses a declaration block that lacks it. Only none
 * and auto have a prefixed twin; base-select exists unprefixed only.
 */
export function unprefixedAppearance(css) {
  const masked = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => " ".repeat(comment.length));
  const found = [];
  for (const m of masked.matchAll(/(?<![-\w])appearance\s*:\s*(?:none|auto)\b/gi)) {
    const block = masked.slice(masked.lastIndexOf("{", m.index) + 1, masked.indexOf("}", m.index));
    if (!/-webkit-appearance\s*:/i.test(block)) found.push({ line: lineNo(css, m.index) });
  }
  return found;
}

/*
 * Classify every above-floor capability in one stylesheet. Exported so the
 * guard's own rules can be tested on a CSS string instead of on the tree.
 * `name` only feeds the entry labels and the PROGRESSIVE ledger lookup.
 */
export function auditCss(css, name = "test.css") {
  const violations = [];
  const progressive = [];
  const optional = [];

  // Comments must not trigger feature detection, but indices must stay in
  // sync with the real source so line numbers and justification checks line up.
  const masked = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => " ".repeat(comment.length));
  const guarded = supportsRanges(masked);

  for (const feature of FEATURES) {
    const grandfathered = (PROGRESSIVE[name] ?? []).includes(feature.name);
    for (const m of masked.matchAll(feature.pattern)) {
      if (feature.matches && !feature.matches(masked, m)) continue;
      const entry = `${name}:${lineNo(css, m.index)}  ${feature.name}`;
      // Excuse on kind and guarding only; tier then decides which bucket an
      // excused use is reported in.
      const excused =
        feature.kind === "safe-drop" ||
        isGuarded(m.index, guarded) ||
        (!feature.supportsOnly && (grandfathered || isJustified(css, m.index)));
      if (!excused) violations.push(entry);
      else if (feature.tier === "optional") optional.push(entry);
      else progressive.push(entry);
    }
  }

  return { violations, progressive, optional };
}

function main() {
  const files = walkCss(SRC);
  const violations = [];
  const progressive = [];
  const optional = [];
  const vendorViolations = [];
  const breakingViolations = [];
  const appearanceViolations = [];

  for (const file of files) {
    const css = readFileSync(file, "utf8");
    vendorViolations.push(
      ...mixedVendorSelectorLists(css).map(
        ({ line, selector }) => `${rel(file)}:${line}  mixed vendor pseudo-elements: ${selector}`,
      ),
    );
    breakingViolations.push(
      ...mixedBreakingSelectorLists(css).map(
        ({ line, selector }) =>
          `${rel(file)}:${line}  above-floor pseudo shares a rule with baseline selectors: ${selector}`,
      ),
    );

    appearanceViolations.push(
      ...unprefixedAppearance(css).map(
        ({ line }) => `${rel(file)}:${line}  appearance without -webkit-appearance`,
      ),
    );

    const audit = auditCss(css, rel(file));
    violations.push(...audit.violations);
    progressive.push(...audit.progressive);
    optional.push(...audit.optional);
  }

  console.log("CSS compatibility audit");
  console.log("────────────────────────────────────────────");
  console.log("CSS floor (Degraded): Firefox 78 / Safari 14 / Chromium 88");
  console.log(`Progressive/safe-drop: ${progressive.length}`);
  console.log(`Optional enhancements: ${optional.length}`);
  console.log(`Unguarded structural above floor: ${violations.length}`);
  for (const line of violations) console.log(`  ✗ ${line}`);
  console.log(`Mixed vendor selector lists: ${vendorViolations.length}`);
  for (const line of vendorViolations) console.log(`  ✗ ${line}`);
  console.log(
    `Selector lists mixing above-floor and baseline pseudos: ${breakingViolations.length}`,
  );
  for (const line of breakingViolations) console.log(`  ✗ ${line}`);
  console.log(`Unprefixed appearance: ${appearanceViolations.length}`);
  for (const line of appearanceViolations) console.log(`  ✗ ${line}`);

  if (
    violations.length > 0 ||
    vendorViolations.length > 0 ||
    breakingViolations.length > 0 ||
    appearanceViolations.length > 0
  ) {
    console.error("\ncheck:compat failed — structural capabilities need a guarded fallback, and");
    console.error("selector lists must not mix browser-specific pseudo-elements or let an");
    console.error("above-floor pseudo-class share a rule with baseline selectors.");
    console.error("appearance needs its -webkit-appearance twin in the same rule.");
    process.exit(1);
  }
  console.log("\ncheck:compat passed.");
}

function lineNo(css, index) {
  return css.slice(0, index).split("\n").length;
}

if (import.meta.main) main();
