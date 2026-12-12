# Drawer

> Modal side or bottom sheet that overlays the page for navigation, filters or actions.

**Related terms:** off-canvas, side panel, side sheet, navigation drawer, bottom sheet, action sheet, floating drawer.

```html demo
<button class="btn ghost"
        type="button"
        command="show-modal"
        commandfor="main-drawer"
        aria-haspopup="dialog"
        aria-controls="main-drawer"
        aria-label="Open navigation">
  <i class="ti ti-menu-2" aria-hidden="true"></i>
</button>

<dialog class="drawer"
        id="main-drawer"
        aria-label="Main navigation"
        closedby="any"
        data-dialog-dismissible>
  <header>
    <strong>Menu</strong>

    <form method="dialog">
      <button class="close" type="submit" aria-label="Close navigation"></button>
    </form>
  </header>

  <nav>
    <ul class="nav-list">
      <li><a href="#" aria-current="page">Home</a></li>
      <li><a href="#">Users</a></li>
      <li><a href="#">Settings</a></li>
      <li><a href="#">Logout</a></li>
    </ul>
  </nav>
</dialog>
```

## Usage

A drawer is a native `<dialog class="drawer">`. It shares the
[opening and closing controls](dialog.md#usage) of a centered modal.

- Set `command="show-modal"` and `commandfor="<id>"` on the opener.
  Load `actual-css/js/dialog` or the full runtime for browsers without
  native invoker commands.
- For a navigation drawer, pair `closedby="any"` with `data-dialog-dismissible`
  so a backdrop click can close it with the runtime or native `closedby` support.
- For a close button inside the drawer, use a small `<form method="dialog">`.
  Inside an existing form, use a `type="button"` with `command="request-close"`
  and `commandfor` pointing to the drawer.
- Use `data-side="end"` for the inline end (right in LTR), `data-side="bottom"` for
  a [bottom sheet](#bottom-sheet).
- Put the body between a `header` and a `footer`: the panel is a three-row grid
  whose middle region scrolls, so the footer stays reachable however long the
  content gets.
- For a permanent desktop sidebar, see [Sidebar shell](../layout/sidebar-shell.md).

The side panel uses `--viewport-block`, so it follows the space a mobile browser
actually leaves on screen as its URL bar collapses. A shell that fakes a
viewport (an embedded preview) overrides that token rather than the drawer.

The body region is a scroll container, and browsers make one keyboard-focusable
so it can be scrolled without a pointer — it takes a focus ring like any other
focusable element. `showModal()` focuses the first focusable thing in the
drawer, so put the close button in the `header` (as both examples do) or mark
your intended target `autofocus`; otherwise the body claims initial focus.

## Class reference

| Class     | Kind        | Description                                           |
| --------- | ----------- | ----------------------------------------------------- |
| `.drawer` | Component   | Modal side or bottom sheet on the native `<dialog>`.  |
| `.inset`  | Variant     | Detached panel with a full frame and rounded corners. |
| `.close`  | Composition | Icon-only close button, at the top end.               |

## Non-dismissible drawer

To require a button press, set `closedby="none"` and leave off
`data-dialog-dismissible`. This blocks Escape and backdrop dismissal
with the runtime or native `closedby` support. Keep a visible way to exit.

```html demo
<button class="btn"
        type="button"
        command="show-modal"
        commandfor="settings-drawer"
        aria-haspopup="dialog"
        aria-controls="settings-drawer">
  Edit settings
</button>

<dialog class="drawer"
        id="settings-drawer"
        aria-label="Settings"
        data-side="end"
        closedby="none">
  <form method="dialog">
    <header>
      <strong>Settings</strong>
      <button class="close" type="submit" aria-label="Close settings"></button>
    </header>

    <div class="stack">
      <p>Unsaved changes will be lost if you close without saving.</p>
    </div>

    <footer class="cluster justify-content-end">
      <button class="btn" value="save">Save</button>
    </footer>
  </form>
</dialog>
```

Here, Save closes the drawer and sets `returnValue` to `"save"`. Your
application still needs to persist the settings. See [Closing a dialog](dialog.md#closing-a-dialog)
for the other dismissal options.

## Bottom sheet

`data-side="bottom"` puts the drawer on the bottom edge: full width, as tall as
its content up to `--drawer-size` or 85% of the viewport, with rounded top
corners. The header, scrolling body and footer work as on a side drawer, and
the bottom padding clears the iOS home indicator. Use it for filters, pickers
and contextual actions on a phone.

```html demo
<button class="btn"
        type="button"
        command="show-modal"
        commandfor="sort-sheet"
        aria-haspopup="dialog"
        aria-controls="sort-sheet">
  Sort
</button>

<dialog class="drawer" id="sort-sheet" data-side="bottom" aria-labelledby="sort-sheet-title" closedby="any">
  <form method="dialog">
    <header>
      <strong id="sort-sheet-title">Sort by</strong>
      <button class="close" type="submit" aria-label="Close"></button>
    </header>

    <fieldset class="field-group flush stack">
      <legend class="sr-only">Sort by</legend>
      <label class="choice"><input class="radio" type="radio" name="sort" value="relevance" checked><span>Relevance</span></label>
      <label class="choice"><input class="radio" type="radio" name="sort" value="date"><span>Soonest date</span></label>
      <label class="choice"><input class="radio" type="radio" name="sort" value="price"><span>Lowest price</span></label>
    </fieldset>

    <footer class="cluster justify-content-end">
      <button class="btn primary" value="apply">Apply</button>
    </footer>
  </form>
</dialog>
```

No drag handle and no swipe to close: those are gestures, not layout. When the
same task is a flyout on a desktop and a sheet on a phone, the page picks the
surface; see [Adaptive filter surface](../../demo/templates/adaptive-surface.html).

## Inset drawers

Add `.inset` for a floating drawer with a viewport gap, a full border and
rounded corners. It works with `start`, `end` and `bottom`.

```html demo
<button class="btn outline" type="button" command="show-modal" commandfor="inset-filters"
        aria-haspopup="dialog" aria-controls="inset-filters">
  Filters
</button>
<dialog class="drawer inset" data-side="end" id="inset-filters"
        aria-labelledby="inset-filters-title" closedby="any" data-dialog-dismissible>
  <form method="dialog">
    <header>
      <strong id="inset-filters-title">Filters</strong>
      <button class="close" type="submit" aria-label="Close"></button>
    </header>
    <div class="stack">
      <label class="field">
        <span class="field-label">Service</span>
        <select class="select"><option>All services</option><option>API</option></select>
      </label>
    </div>
    <footer><button class="btn primary" type="submit">Apply</button></footer>
  </form>
</dialog>
```

Set `--drawer-inset` and `--drawer-radius` on a theme or region to apply
the geometry to its drawers, including plain `.drawer` elements.

## CSS hooks

- `--drawer-size` — panel width; the maximum height of a bottom sheet.
- `--drawer-pad` — panel padding.
- `--drawer-inset` — viewport gap as a length. A positive gap frames the panel on every side.
- `--drawer-radius` — radius for all four corners, independent of the gap.
- `--close-size` / `--close-icon-size` — size of the corner [`.close`](close.md)
  and of its X. The header reserves the close size plus `--space-30` on its
  inline end so the title never runs under it.
