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

- Use `dialog.drawer` for modal side-sheets that overlay the page.
- Use `command="show-modal"` and `commandfor="<id>"` to open the drawer without JavaScript.
- Use `form method="dialog"` for close buttons inside the drawer.
- Use `data-dialog-dismissible` when backdrop click should close the drawer. It
  only gates backdrop click: Escape and the close button always close.
- Use `closedby="none"` when the drawer must not be dismissed by the user at all
  (e.g. a form with unsaved changes): no backdrop close and no Escape close.
- Use `[data-side="end"]` for a right-side drawer, `[data-side="bottom"]` for
  a [bottom sheet](#bottom-sheet).
- Put the body between a `header` and a `footer`: the panel is a three-row grid
  whose middle region scrolls, so the footer stays reachable however long the
  content gets.
- Permanent desktop sidebars belong in layout, not here.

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

For drawers with unsaved settings or critical actions, use `closedby="none"` so
the user cannot dismiss the drawer by accident: backdrop click shows a static
indicator instead of closing, and Escape does nothing. Only the explicit footer
actions and the close button can close the drawer.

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

Backdrop click dismissal and Escape come from the native dialog element and
follow its `closedby` value. Add `data-dialog-dismissible` when you want the
optional runtime to take over backdrop click and close with the drawer's
transition; the runtime rewrites `closedby="any"` to `closedby="closerequest"`
so the two never double-handle. Without `data-dialog-dismissible`, a native
`closedby="any"` dialog keeps its own light dismiss, and dialogs without
light dismiss briefly flash instead of closing when the backdrop is clicked —
useful for drawers that should not be dismissed accidentally.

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
