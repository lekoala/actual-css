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

Bun's CSS bundler stays out. Any target, even with `minify: false`, parses and
reprints every declaration; that is a compatibility decision, not a size one.
The traps below are why.

## Bun CSS traps

Last checked on 1.4.5 (`a7733435c`) and 1.4.6 canary (`b4928cbc2`).

### Any target, even with `minify: false`

Bun parses and reprints every declaration; there is no pass-through mode.

- **Media features are upgraded to range syntax**: `(min-width: 48rem)`
  becomes `(width >= 48rem)`. Range syntax needs Chrome 104 and Safari 16.4,
  so on older browsers the query stops matching. This is the trap that breaks a
  support floor silently.
- **Static `color-mix()` is folded** to a literal (`oklch()` for `in oklch`),
  custom properties included. Mixes using `var()` or `currentColor` stay
  (Actual's 79 `color-mix()` all survive). 1.4.5 folds some with a wrong hue.
- **Values are normalized**: `blue` → `#00f`, `0px` → `0`, a `0s` in a
  `transition` shorthand dropped; 1.4.5 also turns `rotate: 0deg` into `none`.
- **Rules and declarations move**: adjacent rules with the same body are
  merged, declarations are reordered within a block.
- **No per-browser target**: there is no `--css-target`, and
  `Bun.build({ cssTarget })` is accepted and ignored.
- **Parser gap in 1.4.5**: `@supports selector([attr="x"]:has(> .a))` fails —
  an attribute selector followed by a pseudo-class, pseudo-element or
  combinator inside `selector()`. Canary parses it.

`@supports` conditions and selectors are left as written.

### `target: "browser"` also lowers

The browser target lowers against a fixed, old browser set:

- `oklch()` becomes hex, `display-p3` and `lab` fallbacks;
- media ranges go back to `min-width`/`max-width` (`width < 64rem` becomes
  `max-width: calc(64rem - .02px)`);
- `inset-inline` becomes `left`/`right`;
- nesting is flattened, a nested selector list becoming `:is()`;
- `:is()` rules gain `:-webkit-any()` copies (207 on Actual; 1.4.5 adds
  `:-moz-any()` too);
- `light-dark()` is polyfilled with `--buncss-light`/`--buncss-dark` in 1.4.5,
  kept in canary.

Use `target: "bun"` for CSS that already handles degradation with `@supports`.
