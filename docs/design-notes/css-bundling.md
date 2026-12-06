# CSS bundling

When Actual can replace its own CSS flattener with Bun, and what Bun's CSS
bundler does to a stylesheet — a reference for any project that compiles CSS
with Bun.

## Decision

Keep `src/tooling/css-bundle.js`: `inlineImports()` resolves `@import` and
rebases `url()`, `minifyCss()` strips comments and whitespace, and neither
parses or reprints CSS. `tests/css-bundle.test.js` holds that pass-through
contract. Bun's `target: "bun"` output is more compact — 11 % smaller raw,
1.5 % after Brotli — from merged rules and shorter values; the switch would
also drop custom code.

| Full bundle, minified |   Current | Bun `target: "bun"` | Bun `target: "browser"` |
| --------------------- | --------: | ------------------: | ----------------------: |
| Raw                   | 169,512 B |           151,612 B |               229,511 B |
| Brotli                |  23,523 B |            23,181 B |                25,215 B |
| Rule blocks           |     1,256 |               1,241 |                   1,558 |

Switch to `Bun.build({ target: "bun" })` when all of these hold:

1. A stable release parses the full framework (1.4.5 fails, canary passes; see
   the `selector()` trap below).
2. Bun keeps `min-width`/`max-width` media features, or Actual authors those
   queries as ranges on purpose.
3. The build passes the browser suite and the visual checks.
4. The CLI's layer imports and `url()` rebasing are covered by Bun or accepted
   as a regression.
5. The pass-through tests are rewritten deliberately, not deleted to make the
   switch pass.

To re-check, run `Bun.build({ entrypoints: ["src/css/actual.full.css"], target:
"bun", write: false })` under `bunx bun@canary`; `write: false` keeps `dist/`
untouched.

## Bun CSS traps

Last checked on 1.4.5 (`a7733435c`) and 1.4.6 canary (`b4928cbc2`),
2026-12-06.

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
