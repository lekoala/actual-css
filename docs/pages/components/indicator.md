# Indicator

> Attach any component to one of a container's four corners.

`.indicator` creates the positioning context and `.indicator-item` positions
its child at the top-end corner. The primitive does not add a background,
size, border, or contrast ring: compose it with `.badge` or another component
that owns its appearance.

```html demo
<div class="cluster" style="padding: var(--space-40);">
  <button class="btn indicator" type="button">
    Inbox
    <span class="indicator-item badge danger solid">3</span>
  </button>

  <article class="card indicator" style="max-inline-size: 18rem;">
    <span class="indicator-item start badge success">New</span>
    <h2>Quarterly report</h2>
    <p>The latest figures are ready to review.</p>
  </article>
</div>
```

## Class reference

| Class             | Kind      | Description                                     |
| ----------------- | --------- | ----------------------------------------------- |
| `.indicator`      | Component | Positioning context for an overlaid child.      |
| `.indicator-item` | Part      | Item attached to the top-end corner by default. |
| `.start`          | Placement | Moves the item to the inline-start corner.      |
| `.bottom`         | Placement | Moves the item to the bottom corner.            |
| `.overlap`        | Placement | Starts the item at the middle, over an icon.    |

Combine `.bottom.start` for bottom-start. Logical inline placement follows the
document direction automatically.

## Four corners

```html demo
<div class="indicator card" style="inline-size: 12rem; min-block-size: 7rem; margin: var(--space-40);">
  <span class="indicator-item badge solid" aria-label="Top end">TE</span>
  <span class="indicator-item start badge solid" aria-label="Top start">TS</span>
  <span class="indicator-item bottom badge solid" aria-label="Bottom end">BE</span>
  <span class="indicator-item bottom start badge solid" aria-label="Bottom start">BS</span>
  <p class="muted">Four logical corners</p>
</div>
```

The item extends beyond the container edge. An ancestor with clipped overflow
can cut it off; leave overflow visible or provide enough inset space in that
composition. Avatar status dots keep their dedicated circle-aware placement
and contrast ring; continue to use `.avatar > .badge:empty` for that pattern.

## On an icon

A notification bell, an inbox or a cart icon carries its counter on the
glyph. Put `.indicator` on a wrapper around the glyph, not on the ghost
button around it: that button's corner is invisible, so a counter there
floats away from the icon. `.overlap` starts the item at the glyph's middle,
over its top, and a `.count` badge is compact there.

```html demo
<div class="cluster" style="padding: var(--space-40);">
  <button class="btn ghost icon-only" type="button" aria-label="Notifications, 12 unread">
    <span class="indicator">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
        stroke-linecap="round" stroke-linejoin="round">
        <path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6" />
        <path d="M9 17v1a3 3 0 0 0 6 0v-1" />
      </svg>
      <span class="indicator-item overlap badge danger solid count" aria-hidden="true">9+</span>
    </span>
  </button>
  <button class="btn ghost icon-only" type="button" aria-label="Cart, 3 items">
    <span class="indicator">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
        stroke-linecap="round" stroke-linejoin="round">
        <path d="M6 19m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" />
        <path d="M17 19m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" />
        <path d="M17 17h-11v-14h-2" />
        <path d="M6 5l14 1l-1 7h-13" />
      </svg>
      <span class="indicator-item overlap badge primary solid count" aria-hidden="true">3</span>
    </span>
  </button>
</div>
```

The button's label carries the count; the badge is `aria-hidden`.
