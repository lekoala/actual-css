# Upgrading

Each step below is a search for a removed class or hook and its replacement.
The [changelog](https://github.com/lekoala/actual-css/blob/master/CHANGELOG.md)
lists every change; this page keeps the ones that need an edit. Apply the
sections in order when skipping a release.

**Related terms:** migration, breaking changes, update, version.

## 0.25 to 0.26

### Ajax start means accepted, not sent

`actual:ajax-start` fires when a submission is accepted, with `aria-busy`. A
targeted submission can still wait behind an earlier one; no event marks the
request leaving the queue. Code that needs the outcome belongs on
`actual:ajax-response` or `actual:ajax-error`; unsaved-change snapshots can
stay on `actual:ajax-start`, which fires before any wait.

### The list item gap hook has no default value

`--list-item-gap` is no longer declared on `.list`. Search application CSS for
it read without a fallback and give it the density rhythm:

```css
.record-row-main {
  gap: var(--list-item-gap, var(--density-gap));
}
```

A list inside `.compact` or `.spacious` now follows that density rhythm, while
`.tight` and `.loose` stay outside the row's anatomy. To keep the former
parent-rhythm behavior on a chosen list, set `--list-item-gap: var(--gap)` on
that list.

## 0.24 to 0.25

### Ajax redirects that stay in place

A `data-enhance="ajax"` form with `data-ajax-target` no longer navigates after
a redirect when the final page contains an element with the target's `id`: that
element's content replaces the target's, and the URL does not change. To keep
the navigation, answer with a 2xx and an `Actual-Location` header instead of a
redirect, or select a target that has no `id`. See [Ajax submission](../forms/ajax.md).

### Button and chat hooks have no default value

`--btn-min-size`, `--chat-gap`, `--chat-max-size` and `--chat-avatar-align`
are no longer declared on their component. Search application CSS for them read
without a fallback and give it the component's default:

```css
.toolbar .btn.square {
  inline-size: var(--btn-min-size, var(--control-size));
}
```

The chat defaults are `--space-30` for the gap, `min(85%, 40rem)` for the
bubble size and `end` for the avatar alignment.

### App navigation tiles and sections

- Give every `.app-nav` tile an icon: without one, the bottom bar and the rail
  no longer fill the current tile.
- A `section` that is a direct child of `.app-nav` shows only in labelled side
  navigation. Use another element for content the bottom bar or the rail must
  keep.

### Count badges hold text only

`.badge.count` is no longer a flex container where the browser supports
`text-box`. Remove `.count` from a badge that also holds an icon.

### Rendering changes without an edit

- The button and chat hooks above, set on a container, now reach every
  component inside it; they used to be ignored there.
- A `.btn` is never wider than its container.
- `.alert` drops the block margins of its direct children, including an
  `.alert-title` on a heading or paragraph.
- A `.badge.count` on an `.indicator-item` is compact. Add `.sm` or `.lg` for a
  larger one.
- Labelled `.app-nav` side rows follow the density through `--control-size`, so
  they are shorter by default. `.spacious` on the nav restores the touch height.
- An `.app-nav` link with `aria-current="true"` is painted as current.
- `.input` and `.select` in a `.join` share the free space, and a `.select`
  fits its options.
- A whole page answered to an ajax target is reduced to the content of the
  element with the target's `id`, or of its `<body>` without a match.

## 0.23 to 0.24

### Switch knob transition

The `.switch` knob moves on `inset-inline-start`, no longer on `transform`. A
theme that sets the knob's `transition` names the new property, or the knob
jumps instead of sliding:

```css
[data-theme="mine"] .switch::before {
  transition: inset-inline-start var(--duration), background-color var(--duration);
}
```

### Rendering changes without an edit

- The Minimal tier starts at Chromium 120. Right-to-left styling relies on
  `:dir()`, so Chromium before 120 and Safari before 16.4 keep the logical
  layout but no longer mirror arrows, fills or slide directions. There, a
  dropdown `.select` shows the native arrow.
- `.avatar` is a treatment boundary: an avatar inside a `.card.soft` or a
  `.badge.solid` no longer takes that treatment. To tint one, put the class on
  the avatar: `.avatar.primary.soft`.
- The resting `.avatar` disc and the `.segmented` track are a translucent
  neutral tint instead of `--surface-subtle`, so they stay visible on a soft
  card or a subtle region. To keep the opaque fill, redeclare the hooks on the
  components in application CSS; the avatar keeps its variant chain:

  ```css
  .avatar { --avatar-bg: var(--ui-bg, var(--intent, var(--surface-subtle))); }
  .segmented { --segmented-bg: var(--surface-subtle); }
  ```
- A `.badge` is never narrower than `--badge-size`: a one-character label
  becomes a disc.

## 0.22 to 0.23

### `actual-css bundle` keeps remote imports in place

The CLI bundler no longer moves a remote or absolute `@import` above the
rules. It stays where it is written, and the bundle is refused when a local
import flattened above it would leave it after a rule. Put remote imports at
the top of the entry; only a bare `@layer` order statement may precede them:

```css
@layer base, theme;
@import "https://fonts.example/inter.css";
@import "./app.css";
```

### `actual-css bundle` refuses what it cannot rebase

The bundle fails, naming the file and the reference, for:

- `layer()` with empty parentheses: write `layer`, or name the layer;
- a relative `url()` that resolves into `node_modules`, not only one authored
  there: copy the asset into the published tree;
- a relative `url()` in an untyped custom property when stylesheets merge or
  the output moves: write the `url()` in the property that uses it, or make
  it root-relative.

### Rendering changes without an edit

- The dialog corner `.close` has no resting fill; set `--close-bg` where a
  band needs one.
- `.close` follows `--btn-radius`, so it is round in the Plush and Material
  themes.
- A bare-query `url(?v=1)` is rebased with the stylesheet that declares it.

## 0.21 to 0.22

### Radius and edge hooks have no default value

`--btn-radius`, `--card-radius`, `--badge-radius`, `--segmented-radius`,
`--join-radius`, `--choice-card-radius`, `--range-thumb-radius` and
`--switch-border` are no longer declared on their component. Search
application CSS for them read without a fallback and give it the component's
default:

```css
.card > .list > li:first-child > .list-item {
  border-start-start-radius: calc(var(--card-radius, var(--radius-lg)) - var(--border-width));
}
```

The defaults are `--radius` for buttons, segmented tracks, joined groups and
choice cards, `--radius-lg` for cards, `--radius-full` for badges, chips and
range thumbs, and `--switch-bg` for `--switch-border`.

### Rendering changes without an edit

- These hooks set on a container, a section or a theme root now reach every
  component inside it; they used to be ignored there.
- A radius set on `.btn` or `.choice-card` now also reaches `.btn.link` and
  `.choice-card.chip`, which kept their own corner before. To keep it, set the
  hook on them: `.btn.link { --btn-radius: var(--radius-sm); }`.

## 0.20 to 0.21

### Field borders

`.input`, `.textarea`, `.select`, `.join-addon` and `.otp` cells rest on the
quiet `--border` edge, and on `--border-control` only under
`prefers-contrast: more`. On a fill identical to the surface, the quiet edge
does not meet the 3:1 of WCAG 1.4.11. To keep the strong edge everywhere:

```css
:root {
  --control-default-border: var(--border-control);
}
```

[Theming](../foundations/theming.md) lists the other field treatments that
keep a 3:1 cue.

### Button gradients

`.btn` paints `--btn-bg` with `background-color`. A gradient in `--ui-bg`,
`--btn-bg` or `--btn-default-bg` no longer renders: keep a color there and
move the image to `--finish`.

### Named JavaScript exports

`actual-css/js/parse-config`, `actual-css/js/status` and
`actual-css/js/validation` have no default export:

```js
import { parseConfig } from "actual-css/js/parse-config";
import { status } from "actual-css/js/status";
import { FormValidator } from "actual-css/js/validation";
```

`nextItem()` from `actual-css/js/keys` stops at the first and last item. Pass
`{ wrap: true }` where focus should cycle.

### App layout topbar

On wide screens, an `.app-layout` without an `.app-nav > header` lets its
`.topbar` span the side navigation. To keep the navigation at full height,
move the brand into an `.app-nav > header`.

### Select

- A hovered `.select` no longer fills with `--surface-subtle`; set
  `--control-hover-bg` to restore a hover fill on every field.
- The chevron sits `--select-icon-inset` from the edge, so the default
  glyph's ink lines up with `--control-pad-x`. Set the offset for a
  replacement `--icon-chevron` whose ink fills more or less of its box.

## 0.16 to 0.17

### Current nav link

The current `.nav-link` is neutral: `--text` ink on a fill one step above
hover, no inline-start trait outside forced colors. `--state-selected-text`
no longer reaches it.

- To keep a colored current link, set `--nav-current-fg` (and
  `--nav-current-bg`) on the nav; check the pair with `actual-css contrast`.
- Rules that removed the trait (`.nav-list .nav-link[aria-current]::before {
  content: none }`) now only remove the forced-colors cue: delete them.

## 0.14 to 0.15

No class or hook is removed: markup and application CSS keep working.

### Rendering changes without an edit

- `.badge > .close` is a disc inside the pill instead of overhanging its end;
  a transparent hit area keeps the 24px target. Check CSS that overrides it or
  sets `--close-size` on a badge.
- `.card.solid` links take the card's text color at rest, hover and focus,
  even when a theme sets `--link`.
- `.skeleton` tracks and highlights are translucent ink tints.
- A selected `.choice-card.chip` paints its check with `--state-selected-text`
  even when it carries an intent class.
- The `bootstrap-v6` demo theme is gone. Demo themes are not part of the
  package, so this only affects a copy of it: keep the copy, or drop it since
  the core focus line and fields now match it.
- The combobox, date picker and data grid recipes target
  `@lekoala/combobox` 0.8.0, `@lekoala/date-picker` 0.6.1 and
  `data-grid-component` 3.10.0. Compare a copied bridge with the current one in
  [Combobox](../forms/combobox.md) and [Date picker](../forms/date-picker.md).

## 0.13 to 0.14

### Soft border mix

`--soft-border-mix` has no default. Search application CSS for
`var(--soft-border-mix)` without a fallback and give it the one its treatment
needs: `var(--soft-border-mix, 100%)` beside the translucent soft tint,
`var(--soft-border-mix, 65%)` beside the opaque `.soft` mix. A theme that sets the property still drives both treatments.

### Selected ink in themes

`--state-selected-text` colors selected ink on a regular surface (current
`.nav-link`, selected `.tab`, current step) and falls back to
`--state-selected`. A theme whose primary is too light to read as text sets it
to a darker ink; `actual-css contrast` reports the pair.

### Placement values

An unknown `data-tooltip-placement` or `data-flyout-placement` value logs a
console warning and falls back to the default placement. Replace the values
the console names.

### Building from a clone

`dist/`, `site/` and `demo/assets/` are no longer committed: run
`bun run build:all` after cloning. npm and GitHub release downloads are
unaffected.

### Rendering changes without an edit

- `.badge`, `.alert` and `.btn.soft` paint a translucent intent tint with no
  rim; the shared `.soft` on `.card`, `.navbar`, `.app-nav` and `.chat-bubble`
  stays opaque. Check custom themes on `--surface`, `--surface-raised` and
  `--surface-subtle`.
- `.alert.admonition` follows `.solid`, `.surface` and `.outline`; a solid
  admonition frames its body with `--border`.
- A `.list-item` moves its trailing region to a new line instead of breaking
  the title mid-word.
- `.topbar` and `.form-actions.sticky` turn opaque under
  `prefers-reduced-transparency: reduce`.

## 0.12 to 0.13

### Layout hooks stop at each layout

`--cluster-justify`, `--cluster-align` and `--cluster-wrap` are reset on every
`.cluster`, and `--grid-columns` and `--grid-min` on every `.grid`. A value set
on an ancestor, including an outer cluster or grid, no longer reaches the
layout inside it. Search application CSS and inline styles for these hooks on
anything but the layout itself, then set them on the row or grid, or select it:

```css
.toolbar > .cluster {
  --cluster-justify: space-between;
}
```

`--gap` still inherits, so a density context keeps reaching every nested
layout.

### Avatar stacks

`.avatar-stack` no longer takes its size from a child `.avatar.sm` or
`.avatar.lg`. Move the size class to the stack and drop it from its avatars:

```html
<div class="avatar-stack sm" role="group" aria-label="Team members">
  <div class="avatar" role="img" aria-label="John Doe">…</div>
</div>
```

### Focus outline

`--focus-outline` has no default value any more. Search application CSS for
`var(--focus-outline)` and write the generic line instead:

```css
outline: var(--focus-ring-width) solid var(--focus-outline-color, var(--focus));
```

Setting `--focus-outline` still replaces the generic line.

### List rows

`.list-item` regions center on the row. For rows with long supporting text,
add `.items-start` to the row or to the `.list` to keep them top-aligned.

### Step rows

`.steps-horizontal` budgets each step from its marker instead of `7rem`, so a
row fits narrower widths before it scrolls. To keep the previous budget on a
row, set `--step-min: 7rem` on it.

### Current links and rows

`.nav-link` shows its current state only for `aria-current="page"`,
`aria-current="location"` or `aria-current="true"`, and `a.list-item` only for `aria-current="page"` or
`aria-current="true"`. Search markup for other values on these classes and
use the matching one.

### Tabs

`data-enhance="tabs"` only wires an element that also carries
`role="tablist"`. Search markup for the token and add the role where it is
missing; the console names each list it skipped.

### Rendering changes without an edit

- A horizontal `.tabs` strip never wraps: a strip that does not fit scrolls
  horizontally, with no scrollbar and faded edges.
- `.breadcrumb` never wraps either: a trail that does not fit truncates its
  labels with an ellipsis, ancestors first. Ancestor labels need an `<a>` or
  `<span>`.
- The focus reserve of a scrolling dialog or drawer body no longer grows with
  `--border-width`: 1px narrower under `prefers-contrast: more`.

## 0.11 to 0.12

### Action rows

`.actions`, `.navbar-nav` and the layout of `.form-actions` are gone. A row of
actions is a `.cluster`; a vertical list is `stack list-reset`. Replace
`class="actions"` and `class="navbar-nav"` with `class="cluster"`, and
`class="form-actions"` with `class="cluster form-actions"`:

```html
<menu class="cluster">…</menu>
<ul class="cluster">…</ul>
<div class="cluster form-actions">…</div>
<ul class="stack list-reset">…</ul>
```

- The row takes the framework `--gap` (0.75rem). The former `.actions` used
  0.5rem: add `.tight` to keep it.
- The former `.navbar-nav` used `--space-10` (0.25rem), which no utility
  reproduces. If the tighter navbar rhythm matters, set
  `gap: var(--space-10)` on that row in application CSS.
- `.form-actions` has no top margin and no `--form-actions-margin-block-start`:
  put `.stack` on the form. `--form-actions-justify` and `--form-actions-align`
  still apply. In a modular build, also import `layout/cluster`.
- `.justify-content-*` aligns only its own element and no longer reaches a
  nested `.cluster`. Put the utility on the row it should align.

### Dialogs

- `.dialog-confirmation` is removed. Compose `.media` with `.dialog-icon`, then
  a `<footer class="bleed background-subtle cluster justify-content-space-between">`;
  the recipe is in [Dialog](../components/dialog.md).
- A `dialog.modal` body `<footer>` has no layout of its own: write
  `<footer class="cluster justify-content-end">`.
- `--modal-header-bg` is removed: put a `.background-*` utility on the
  `dialog.modal > header` band. Only that default fill has zero specificity;
  the header's layout keeps its structural rule.
- The confirmation recipe uses the regular 1rem modal inset where the former
  `.dialog-confirmation` used 1.5rem. Set `--modal-pad: var(--space-50)` on
  the dialog to keep the roomier treatment.

### Cards

The layout of a `.card` header or footer row is a zero-specificity default: any
author rule that targets the slot replaces it, not only a `.media`, `.cluster`,
`.form-actions` or `.justify-content-*` class. Check application CSS for bare
element rules such as `header { … }` or `footer { … }`, which now win over the
card's slot row.

### Themes and density

- A theme sets `--control-pad-x-sm`, `--control-pad-x-md` and
  `--control-pad-x-lg` instead of `--control-pad-x`. Used as a nested island,
  it re-selects them in its own block; see
  [Tokens](../foundations/tokens.md).
- `--font-width-dense` is removed, and `.compact` no longer condenses type: set
  `font-stretch` on the element that should render condensed.

### Rendering changes without an edit

These need no markup change; compare the affected screens.

- `.sm` controls have 13px of inline padding instead of 14px.
- `.compact` and `.spacious` controls get narrower or wider, not only shorter
  or taller.
- `.nav-list` rows sit `--space-10` apart instead of `--space-20`.
- `.card.compact` lowers the gap between its children to `--space-20`.
