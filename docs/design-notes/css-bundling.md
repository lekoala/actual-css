# CSS bundling

Why Actual's CSS artifacts come from `@lekoala/web-utils`, and how its
pass-through guarantees meet Actual's deployment policy.

## Decision

Actual uses `bundleCss()` and `minifyCss()` from `@lekoala/web-utils`.
Both are pass-through: a tokenizer finds top-level rules, the bundler inlines
import graphs and rebases URLs, and the minifier collapses comments and
whitespace. Neither parses declarations or reprints values, so authored
selectors, media queries, fallback declaration order, native nesting, modern
color functions and custom property values survive verbatim.
`tests/css-bundle.test.js` holds that contract.

The CLI adds Actual's deployment policy through the bundler's public
`validateUrl` option: a relative `url()` asset reference authored in, or
resolving into, `node_modules` is refused before any output is written. CSS
`@import` targets are resolved and inlined by the bundler and never reach that
callback. `build-dist.js`
flattens Full once and minifies that same string, so the two artifacts cannot
drift. `build-themes.js` reuses the engine for the demo palette bundle. Both
builds pass `allowExternalImports: false`: a distribution artifact has no
upstream resolver, so a surviving external import is an error rather than a
preserved statement. Size and composition reports use the same minifier as
distribution, so both sides of a comparison are measured alike.

The alternative — a hand-written minifier per consumer of the report scripts —
was rejected: a second engine means two answers to "what does the bundle
weigh", and the tokens that tooling reads (`stripComments`) only need to be
string-aware, not a parser.

Bun's CSS bundler stays out. Every `cssTarget`, `esnext` and `minify: false`
included, parses and reprints every declaration; that is a compatibility
decision, not a size one. The traps below are why.

## Bun CSS traps

Last checked on 1.5.0 (`9749a871a`).

### Every target, `esnext` included

`cssTarget: "esnext"` lowers nothing, but there is still no pass-through mode.

- **Static `color-mix()` is folded** to a literal (`oklch()` for `in oklch`),
  custom properties included. Mixes using `var()` or `currentColor` stay.
- **Values are normalized**: `blue` → `#00f`, `0px` → `0`, a `0s` in a
  `transition` shorthand dropped.
- **Rules move**: adjacent rules with the same body are merged.
- **Container queries are rewritten to range syntax** at every target,
  including the Degraded floor.

`@supports` conditions and selectors are left as written.

### Media queries follow `cssTarget`

The default target (Chrome 111, Firefox 114, Safari 16.4) and `esnext` upgrade
`(min-width: 48rem)` to `(width >= 48rem)`. Range syntax needs Chrome 104 and
Safari 16.4, so below that the query silently stops matching: the trap that
breaks a support floor. `target: "browser"` uses the same default.

An explicit floor (`cssTarget: "chrome88,safari15.4,firefox78"`) keeps media
queries matching, and also lowers:

- `oklch()` gains hex and `lab()` fallbacks;
- `width < 64rem` becomes `max-width: calc(64rem - .02px)`;
- nesting is flattened, and a few `:is()` rules gain `:-webkit-any()` copies.

`light-dark()` is never polyfilled, whatever the target.
