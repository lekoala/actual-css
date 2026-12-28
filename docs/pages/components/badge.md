# Badge

> Compact label for counts, status, or category tags, with shared intents and variants.

A badge is **information, never a control**: counts, status, categories. It is
non-interactive by nature — for a selectable option use
[`.choice-card.chip`](../forms/choice-cards.md#chips); for a value produced by
a widget that can be removed (combobox multi-value), the widget owns the
removable tag (see [combobox](../forms/combobox.md)).

- Supports intent colors.
- Soft by default. Use `.solid` for counters and notification badges, or `.outline` for quieter emphasis.
- Empty badges are solid status dots: visual variants such as `.soft` and `.outline` do not change their fill.
- Use `.sm` or `.lg` to scale the badge locally.
- Use `.compact` or `.spacious` on a context to change geometry without changing the label or icon size.
- Can be used inline in headings.
- Add `.count` for a numeric counter, see [Counter](#counter).
- Can be used as a stable dot badge when empty and given an accessible name.
- Empty badges render as dots. The element must be truly empty: no text and no whitespace.

A badge is **content-sized**: it never stretches to fill its container, even as a
direct child of `.stack` (where flex children otherwise stretch), and a flex
parent never compresses it (`flex: none`). Use `inline-size: 100%` — or the
optional `.inline-size-full` utility — when a full-width badge is intentional.

**Related terms:** chip, tag, pill, removable tag, user chip, mention, assignee.

## Basic usage

```html demo
<span class="badge">Default</span>
<span class="badge secondary">Secondary</span>
<span class="badge success">Success</span>
<span class="badge warning">Warning</span>
<span class="badge danger">Danger</span>
<span class="badge success outline">Outline success</span>
<span class="badge warning soft">Soft warning</span>
<span class="badge primary solid">Solid primary</span>
<span class="badge success solid">Solid success</span>
<span class="badge danger solid">Solid danger</span>
```

## Class reference

| Class           | Kind        | Description                               |
| --------------- | ----------- | ----------------------------------------- |
| `.badge`        | Component   | Compact label; soft by default.           |
| `.badge:empty`  | Composition | Truly-empty badge renders as a solid dot. |
| `.count`        | Modifier    | Numeric counter: a disc that grows.       |
| `.dot`          | Composition | Status dot inside a badge.                |
| `.avatar`       | Composition | Leading avatar sized to the badge.        |
| Shared intents  | Intent      | `.primary`, `.secondary`, `.success`, …   |
| Shared variants | Variant     | `.solid`, `.outline`, `.surface`.         |
| `.sm` / `.lg`   | Size        | Smaller or larger optical scale.          |

The shared intents are `.primary`, `.secondary`, `.success`, `.warning` and
`.danger`. The variants set emphasis: `.solid` is filled, `.outline` bordered,
`.surface` untinted.

## In a title

```html demo
<h2>New features <span class="badge success soft">New</span></h2>
```

## Composed

```html demo
<button type="button" class="btn ghost" aria-label="Notifications, 12 unread">
  <i class="ti ti-bell" aria-hidden="true"></i>
  <span class="badge danger solid count">12</span>
</button>

<button type="button" class="btn secondary soft" aria-label="Notifications, with errors">
  <i class="ti ti-bell" aria-hidden="true"></i>
  <span class="badge danger"></span>
</button>
```

The button's `aria-label` replaces its content for assistive technology, so it
includes the count or the state the badge shows.

## Counter

`.count` tightens the padding for a number (unread, notifications, items in a
cart): one or two digits fill a disc, and a longer value such as `99+` grows
into a pill. It works with every variant and size. A count holds text only;
put an icon in a plain badge.

Place a count directly inside a `.btn` to keep the button height stable as the
count appears. An [indicator](indicator.md#on-an-icon) keeps its compact overlay
size. An explicit `.sm` or `.lg` on the badge overrides either sizing rule.

```html demo
<span class="badge primary count">8</span>
<span class="badge primary count">12</span>
<span class="badge primary count">99+</span>
<span class="badge danger solid sm count">4</span>
<span class="badge outline lg count">42</span>
<button class="btn outline" type="button">Topics <span class="badge primary count">2</span></button>
```

## Status dot

```html demo
<span class="badge success" role="img" aria-label="Online"></span>
```

An autonomous dot conveys state without visible text, so give it
`role="img"` and an accessible name.

For a dot beside a label, put the shared `.dot` utility inside the badge. It
paints with `currentColor`, so it follows the badge ink instead of needing the
intent class repeated on it.

```html demo
<span class="badge warning">
  <span class="dot" aria-hidden="true"></span>
  In progress
</span>
<span class="badge danger">
  <span class="dot" aria-hidden="true"></span>
  Blocked
</span>
<span class="badge success">
  <span class="dot" aria-hidden="true"></span>
  Completed
</span>
```

Custom status or category dots define a custom intent (`--intent` /
`--intent-fg`); `--ui-*` controls treatment, while empty dots intentionally
remain solid.

## Color marker

Use an empty badge as a compact intent-colored marker in legends and status
labels. When adjacent text carries the same information, keep the marker
decorative.

```html demo
<span class="badge primary" aria-hidden="true"></span>
Regular
```

## Size variants

```html demo
<span class="badge success sm">Small</span>
<span class="badge success">Default</span>
<span class="badge success lg">Large</span>
```

A badge keeps its size inside a `.compact` or `.spacious` context: its
geometry is intrinsic to its label. Use `.sm` / `.lg` for a smaller or larger
badge.

## With an icon

Decorative SVG, image, or `[aria-hidden="true"]` children follow
`--badge-icon-size`. An `.avatar` keeps its own sizing (see below).

```html demo
<span class="badge success">
  <i class="ti ti-rosette-discount-check" aria-hidden="true"></i>
  Verified
</span>
<span class="badge warning">
  <i class="ti ti-clock" aria-hidden="true"></i>
  Pending
</span>
<span class="badge danger solid">
  <i class="ti ti-alert-circle" aria-hidden="true"></i>
  Failed
</span>
```

## With an avatar

Put an [`.avatar`](avatar.md) first in the badge for a person chip: mention,
assignee, contributor, author. The avatar follows the badge size, so the pill
keeps its height and `.sm` / `.lg` scale both together. Wrap the chips in a
[`.cluster`](../layout/cluster.md) to let them wrap.

```html demo
<div class="cluster tight">
  <a href="#" class="badge lg">
    <span class="avatar">
      <img src="https://mockmind-api.uifaces.co/content/human/219.jpg" alt="" />
    </span>
    @jane-doe
  </a>
  <a href="#" class="badge lg">
    <span class="avatar success"><abbr>RM</abbr></span>
    @rin-moreau
  </a>
  <span class="badge primary">
    <span class="avatar"><abbr title="Ada Morgan">A</abbr></span>
    Ada Morgan
    <button class="close" type="button" aria-label="Remove Ada Morgan"></button>
  </span>
</div>
```

Keep `alt=""` when the handle or name sits next to the image. On the default
and `.sm` badges, prefer a photo or a single initial; two-letter initials need
`.lg` to stay legible.

## Loading status

A decorative spinner follows the badge color and optical size.

```html demo
<span class="badge danger sm">
  <span class="spinner" aria-hidden="true"></span>
  Deleting
</span>
<span class="badge sm">
  Generating
  <span class="spinner" aria-hidden="true"></span>
</span>
```

## Custom sizing

Override the existing hooks when the three-step scale does not fit the content.

```html demo
<span class="badge primary" style="--badge-size: 2rem; --badge-font-size: var(--font-size-md);">
  Prominent
</span>
```

## Removable tag pattern

Use `.badge soft` for tag visuals. Add a direct [`.close`](close.md) button only when the tag can actually be removed. There is no separate chip component.
For a compact action or filter, use `.btn.sm` instead; badges describe content
and must not be turned into toggle controls merely to obtain a compact shape.
Never put a `.close` inside a `.choice-card.chip` label: the label is already
an interactive target driving its checkbox/radio, and a nested button would mix
two interactive targets. A removable tag next to a selectable chip is a sibling
(a widget tag or a `.badge` + `.close`), never a child of the label.

Put the close last. It mirrors a leading avatar: a disc inside the pill at the
same inset, so a fill or the hover wash never leaves the pill. On small badges
the disc is small; an invisible hit area keeps the pointer target at 24px.

```html demo
<span class="badge primary soft sm">
  Design
  <button class="close" type="button" aria-label="Remove Design"></button>
</span>
<span class="badge primary soft">
  Design
  <button class="close" type="button" aria-label="Remove Design"></button>
</span>
<span class="badge primary soft lg">
  Design
  <button class="close" type="button" aria-label="Remove Design"></button>
</span>
```

## CSS hooks

- `--badge-radius` — corner radius; set it on a theme or region to reach every badge inside.
- `--badge-size` — minimum block size; also the square size of an `:empty` dot badge.
- `--badge-dot-size` — size of an `:empty` dot badge.
- `--badge-font-size` — label font size.
- `--badge-icon-size` — decorative child size; `1em` follows the label by default.
- `--badge-pad-x` — inline padding. Derived from `--badge-size`, so it stays proportional to the pill; set it to opt out.
- `--close-size` / `--close-icon-size` — the badge declares them for its `.close`; set them on the badge to change them.
