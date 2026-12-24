# List

> Repeated application rows with optional leading and trailing regions.

Use `.list` when a collection repeatedly needs leading content, flexible text,
and trailing metadata or controls. Use `.media` for a single two-part
media/content relationship, `.nav-list` for navigation structure, and native
list markers when order or bullets carry meaning.

A bare `.list` is intentionally surface-less: it draws the leading and
inter-row dividers and lets a card, drawer, or page section own the background.
Add `.grouped` when the rows stand on their own.

## Grouped

`.list.grouped` paints the raised surface, border, and rounded shell, adds the
inline gutter a standalone list needs, and rounds the first and last rows so a
hover or current fill stays inside the shell. Keep the bare `.list` when an
existing surface already frames the rows.

```html demo
<ul class="list grouped" style="max-inline-size: 34rem">
  <li class="list-item">
    <i class="ti ti-device-laptop muted" aria-hidden="true"></i>
    <span class="list-item-content">
      <strong class="list-item-title">Work laptop · Firefox</strong>
      <span class="list-item-text">Brussels, BE · 12 minutes ago</span>
    </span>
    <span class="badge success">Current session</span>
  </li>
  <li class="list-item">
    <i class="ti ti-device-mobile muted" aria-hidden="true"></i>
    <span class="list-item-content">
      <strong class="list-item-title">Phone · Safari</strong>
      <span class="list-item-text">Ghent, BE · 3 hours ago</span>
    </span>
    <button class="btn surface sm"
            type="button"
            style="--btn-radius: var(--radius-full)">End session</button>
  </li>
  <li class="list-item">
    <i class="ti ti-device-tablet muted" aria-hidden="true"></i>
    <span class="list-item-content">
      <strong class="list-item-title">Tablet · Safari</strong>
      <span class="list-item-text">Antwerp, BE · yesterday</span>
    </span>
    <button class="btn surface sm"
            type="button"
            style="--btn-radius: var(--radius-full)">End session</button>
  </li>
</ul>
```

The end-session actions are `.btn surface sm` with
`--btn-radius: var(--radius-full)`: a neutral pill with the theme's muted border
and the normal text color, rather than `.outline`'s transparent fill and control
edge.

Leading and trailing content are unconstrained: avatars, native choices,
badges, text, switches, and buttons retain their own component sizing. In a
narrow row, the trailing region moves under the content rather than breaking a
word of the title; supporting text still wraps beside it, and a token longer
than the row breaks instead of widening the page. A `.truncate` line inside
`.list-item-content` gives up its width, so it ellipsizes next to the trailing
region (wrap, responsive row, overflow).

Both outer regions are optional, and an absent one costs neither space nor a
gap: `.list-item-content` always takes the row's free space and
`.list-item-trailing` always sits on the end edge, whether the row has a
leading region or not. A settings row — a label, a description, and one
control on the end edge — is the two-region form.

```html demo
<ul class="list grouped" style="max-inline-size: 34rem">
  <li class="list-item">
    <label class="list-item-content" for="row-memory">
      <span class="list-item-title">Memory</span>
      <span class="list-item-text">Remember details across conversations.</span>
    </label>
    <span class="list-item-trailing">
      <input class="switch" type="checkbox" role="switch" id="row-memory" checked>
    </span>
  </li>
  <li class="list-item">
    <label class="list-item-content list-item-title" for="row-theme">Theme</label>
    <span class="list-item-trailing">
      <select class="select sm fit" id="row-theme">
        <option>System</option>
        <option>Light</option>
        <option>Dark</option>
      </select>
    </span>
  </li>
</ul>
```

Regions center on the row. When supporting text runs to three lines or more,
add `.items-start` to the row, or to the `.list` for every row, so the leading
avatar and the trailing control stay on the title line instead of floating
mid-paragraph (top-align, align to first line).

## Slots

A `.dashed` row is a slot among the rows: a free time in a schedule, an
invitation to send, a step to add (placeholder row, empty slot, availability).
It draws its own frame, so the dividers around it drop. In `.grouped` the
frame sits inside the gutter and the content stays aligned with the other
rows. An add action that closes the list is a `.btn.dashed` after it.

```html demo
<div class="stack" style="max-inline-size: 34rem">
  <ul class="list grouped">
    <li class="list-item">
      <time datetime="09:00">09:00</time>
      <span class="list-item-content">
        <strong class="list-item-title">Design review</strong>
        <span class="list-item-text">45 min · Room 2</span>
      </span>
    </li>
    <li class="list-item dashed">
      <time class="muted" datetime="10:00">10:00</time>
      <span class="list-item-content muted">Free slot</span>
      <button class="btn soft primary sm" type="button">Book</button>
    </li>
    <li class="list-item">
      <time datetime="10:30">10:30</time>
      <span class="list-item-content">
        <strong class="list-item-title">Customer call</strong>
        <span class="list-item-text">30 min · Video</span>
      </span>
    </li>
  </ul>
  <button class="btn outline dashed" type="button">
    <i class="ti ti-plus" aria-hidden="true"></i> Add meeting
  </button>
</div>
```

## Row actions

Do not attach click JavaScript to the entire row. Use a link for navigation and
a button or native control for actions. Put row actions in the trailing region:
a single control, or a `.flyout-trigger` around a `⋯` button when the row has
several. The trigger stays a normal button and the menu keeps the
`.menu > li > .menu-item` anatomy; [Flyout](../enhancements/flyout.md) owns the
wiring. A sidebar `.nav-list` row takes its actions in
[`.nav-list-actions`](navbar.md#row-actions).

```html demo
<ul class="list grouped" style="max-inline-size: 34rem">
  <li class="list-item">
    <span class="avatar sm"><abbr>NL</abbr></span>
    <span class="list-item-content">
      <strong class="list-item-title">Nadia Laurent</strong>
      <span class="list-item-text">nadia@example.com</span>
    </span>
    <div class="list-item-trailing cluster">
      <span class="badge soft primary">Owner</span>
      <div class="flyout-trigger">
        <button class="btn ghost sm"
                type="button"
                data-enhance="flyout"
                aria-expanded="false"
                aria-controls="member-actions"
                aria-label="Actions for Nadia Laurent">
          <i class="ti ti-dots" aria-hidden="true"></i>
        </button>
        <menu class="flyout sm menu" id="member-actions" hidden>
          <li><button class="menu-item" type="button">Manage access</button></li>
          <li><button class="menu-item" type="button">Copy invite link</button></li>
          <li class="menu-separator" aria-hidden="true"></li>
          <li><button class="menu-item danger" type="button">Remove member</button></li>
        </menu>
      </div>
    </div>
  </li>
  <li class="list-item">
    <span class="avatar sm"><abbr>TR</abbr></span>
    <span class="list-item-content">
      <strong class="list-item-title">Tomás Rivera</strong>
      <span class="list-item-text">tomas@example.com</span>
    </span>
    <span class="badge">Editor</span>
  </li>
  <li class="list-item">
    <span class="avatar sm"><abbr>IO</abbr></span>
    <span class="list-item-content">
      <strong class="list-item-title">Ines Okafor</strong>
      <span class="list-item-text">ines@example.com</span>
    </span>
    <span class="badge">Viewer</span>
  </li>
</ul>
```

## Navigation

For a navigable row, keep the list semantics and put `.list-item` on the link:

```html demo
<ul class="list grouped" style="max-inline-size: 34rem">
  <li>
    <a class="list-item" href="#notifications">
      <span class="avatar sm" aria-hidden="true"><i class="ti ti-bell" aria-hidden="true"></i></span>
      <span class="list-item-content">
        <strong class="list-item-title">Notifications</strong>
        <span class="list-item-text">Email, push, and digest settings</span>
      </span>
      <i class="ti ti-chevron-right list-item-trailing" aria-hidden="true"></i>
    </a>
  </li>
</ul>
```

Mark the current row on its link with `aria-current="page"` when the row opens
a page, or `aria-current="true"` when it is the current item of a master/detail
view (a conversation, a thread, a record) that is not a page of its own. Any
other value is inert. The [Workspaces example](../examples/overview.md) shows a
current row with trailing actions and a flyout. Navigable rows usually want a
non-zero `--list-item-pad-inline`: without that gutter, the current indicator
touches the leading region and the trailing touches the row edge. `.grouped`
sets that gutter already.

### Trailing action beside a navigable row

**Related terms:** clickable row with button, stretched link, row opens record,
mark as read, remove row.

A row can open its record and still carry an independent trailing action. Do
not put the button inside the link, and do not stretch a pseudo-element from a
smaller title link over the row. Keep `.list-item` on the row link and make the
`li` a two-track grid: the action sizes the second track, while the link spans
both tracks and lays its content out on them with subgrid. The link keeps the
row's hover, current, focus and forced-colors states.

```html demo
<style>
  .list > .record-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .record-row-main {
    display: flex;
    align-items: center;
    gap: var(--list-item-gap, var(--density-gap));
    min-inline-size: 0;
  }

  .record-row-action {
    grid-area: 1 / 2;
    z-index: 1;
    align-self: center;
    margin-inline: var(--list-item-gap, var(--density-gap)) var(--list-item-pad-inline);
    white-space: nowrap;
    pointer-events: none;
  }

  .record-row-action .btn {
    pointer-events: auto;
  }

  /* The link runs under the action and reserves its real width. */
  @supports (grid-template-columns: subgrid) {
    .list > .record-row > .list-item {
      display: grid;
      grid-area: 1 / 1 / 2 / -1;
      grid-template-columns: subgrid;
      column-gap: 0;
    }
  }
</style>

<ul class="list grouped" style="max-inline-size: 34rem">
  <li class="record-row">
    <a class="list-item" href="#message-nadia">
      <span class="record-row-main">
        <span class="avatar sm"><abbr>NL</abbr></span>
        <span class="list-item-content">
          <strong class="list-item-title">Nadia Laurent</strong>
          <span class="list-item-text">New message</span>
        </span>
      </span>
    </a>
    <span class="record-row-action">
      <button class="btn sm outline" type="button">Mark as read</button>
    </span>
  </li>
</ul>
```

The second track sizes itself to the action, so a translated text label needs
no fixed width. Keep the leading regions inside `.record-row-main`: direct
children of the link would become separate subgrid items. `pointer-events`
keeps the gutter around the button on the row link instead of making the
invisible overlay swallow those clicks. Without subgrid support the link stays
in the first track — its fill stops before the action, but nothing overlaps.
On a narrow row, a long text label can take much of the inline space; prefer an
icon-only button with an accessible name there. Rows of navigation links can
use the fixed-size [`.nav-list-actions`](navbar.md#row-actions) primitive instead.

### Completion beside a navigable row

A task row both opens its record and completes it: two controls that must not
nest. Keep the link as the row and overlay a `label` holding the checkbox on
the link's leading gutter, positioned against the `li`. The link keeps the
whole row's hover, current, focus and forced-colors states, so the selection
and the completion stay independent. The
[Tasks template](../../demo/templates/tasks.html) has the recipe (checkbox,
done task, todo item, check off).

## Hooks

- `--list-item-min-size` controls the row's minimum touch height.
- `--list-item-pad-block` and `--list-item-pad-inline` control row padding.
  `.grouped` raises the inline padding to a standalone surface's gutter; set
  the hook on the list to choose another.
- `--list-current-inset-block` controls the inset at both ends of the current
  row's indicator. It follows `--list-item-pad-block` by default. Set it to
  `0` for a full-height indicator that follows the corners of a grouped row.
- `--list-item-gap` controls spacing between the regions a row actually has.
  Unset, it follows `--density-gap`: `.compact` and `.spacious` retune it,
  while `.tight` and `.loose` stay outside the row's own anatomy.
- `--list-divider` controls the inter-row dividers, and the leading divider on
  a bare list. `.grouped` replaces that leading divider with its shell border.
  The final row deliberately has no trailing divider.
- `--list-radius` controls the corner radius of the `.grouped` shell.
- `--ui-border-style` on a `.dashed` row sets another stroke, such as `dotted`.
