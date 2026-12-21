# Navbar

> Horizontal top-level navigation bar with a brand, an inline `.cluster` link list, and a vertical `.nav-list` for drawers.

- Use `.navbar` for the horizontal bar shell.
- `.navbar-brand` is the brand link at the inline start.
- Horizontal links live in a `.cluster`; its items are `.nav-link`.
- `.nav-list` is the shared vertical navigation list, reused by `.drawer` for stacked links.
- Mark the current page with `aria-current="page"` on the active `.nav-link`,
  the current section of the page with `aria-current="location"` (what
  scrollspy sets), or a section link whose section holds the current page with
  `aria-current="true"` (a top bar of site sections). Any other value is inert.
  Mark one current item per navigation; a header and a sidebar are two
  navigations, so each has its own — "Components" (`true`) in the header and
  "Rating" (`page`) in the sidebar.

For a public or normally scrolling page, `.navbar` belongs inside the semantic
site header. Do not use `.topbar` or `.app-layout` unless the page actually has
the specialized persistent application-shell behavior those APIs describe.

Horizontal navbar links use a `.cluster`. Use `.nav-list` when the navigation
becomes a full-width vertical list. The two are distinct contracts, so pick one
per container.

`.navbar` stays the horizontal bar for a site or webapp header with a brand and
normal document scrolling. `.app-nav` is not merely a stacked-icon flavour of it:
reach for that component only when the destinations are part of a persistent
application shell — bottom navigation or labelled side navigation via
`.app-layout`. The choice follows the shell contract, not a preference for
icons. See [App navigation](app-navigation.md).

## Basic usage

```html demo
<nav class="navbar" aria-label="Main">
  <a class="navbar-brand" href="/">Actual CSS</a>
  <ul class="cluster">
    <li><a class="nav-link" href="/docs" aria-current="page">Docs</a></li>
    <li><a class="nav-link" href="/components">Components</a></li>
    <li><a class="nav-link" href="/examples">Examples</a></li>
  </ul>
</nav>
```

For a vertical sidebar nav, use `.nav-list` inside the drawer or sidebar.
Links inside `.nav-list` stretch to the available inline size, providing a
full-row hit target for vertical navigation. The [Workspaces example](../examples/overview.md#page-shapes)
shows the sectioned-sidebar composition: grouped `.nav-list` blocks with
section titles, a pinned account footer, and the native current state.

## Class reference

| Class               | Kind        | Description                                           |
| ------------------- | ----------- | ----------------------------------------------------- |
| `.navbar`           | Component   | Horizontal bar shell.                                 |
| `.navbar-brand`     | Composition | Brand link at the inline start.                       |
| `.nav-link`         | Component   | A link item; current page via `aria-current="page"`.  |
| `.nav-list`         | Component   | Shared vertical navigation list, reused by `.drawer`. |
| `.rail`             | Modifier    | `.nav-list` as a table of contents on one rail.       |
| `.nav-list-actions` | Slot        | A row's own buttons, beside its link.                 |

## Current link

The current link (active page, selected item, highlighted menu entry) takes
full text ink on a neutral fill, one step stronger than hover, in a bar and in
a `.nav-list` alike. Forced colors adds a shape: an underline on horizontal
links, an inline-start trait in `.nav-list`.

Restyle it with `--nav-current-bg` and `--nav-current-fg`, for example as a
solid selected pill:

```css
.app-sidebar {
  --nav-current-bg: var(--state-selected);
  --nav-current-fg: var(--state-selected-fg);
}
```

Keep the pair's contrast: a brand-colored ink on a tinted fill falls under
4.5:1 on several light themes.

## Rail / table of contents / on this page

`.nav-list.rail` hangs the links on one rail, for a table of contents, docs
navigation or a settings panel. The current link is a band on the rail
instead of a fill, and the keyboard focus outline lands its leading edge on
the same band: focus on the current link continues the band into a frame,
focus elsewhere draws its own segment, and the band stays where it is.

```html demo
<nav aria-label="On this page">
  <ul class="nav-list rail">
    <li><a class="nav-link" href="#live-demo" aria-current="location">Live demo</a></li>
    <li><a class="nav-link" href="#overview">Overview</a>
      <ul class="nav-list">
        <li><a class="nav-link" href="#formatting">Formatting</a></li>
        <li><a class="nav-link" href="#content">Content</a></li>
      </ul>
    </li>
    <li><a class="nav-link" href="#behaviors">Behaviors</a></li>
  </ul>
</nav>
```

- The rail, the band and the focus line share `--focus-ring-width`, so they
  thicken together under `prefers-contrast: more`.
- A nested `.nav-list` joins the outer rail and indents one step; deeper
  levels share that indent.
- The band takes `--focus`; `--nav-list-rail-color` sets the rail. In forced
  colors the band widens past the rail, since both take the same system color.
- Pair it with Scrollspy to move the band while the page scrolls.

## Row actions

**Related terms:** hover actions, row menu, more button, add button, sidebar item actions.

`.nav-list-actions` holds a row's own buttons, such as "+" and a "⋯" menu,
at the end of its first line. It is a sibling of the row's link, or of the
`<details>` of a collapsible group, in the `li`: never inside the link or the
`summary`, which would nest one control in another.

```html demo
<nav aria-label="Projects" style="max-inline-size: 16rem">
  <ul class="nav-list">
    <li>
      <details open>
        <summary class="nav-link">Web Platform</summary>
        <ul class="nav-list">
          <li><a class="nav-link" href="#board" aria-current="page">Board</a></li>
          <li><a class="nav-link" href="#backlog">Backlog</a></li>
        </ul>
      </details>
      <div class="nav-list-actions">
        <button class="btn ghost sm icon-only" type="button" aria-label="Create issue in Web Platform">
          <i class="ti ti-plus" aria-hidden="true"></i>
        </button>
        <button class="btn ghost sm icon-only" type="button" aria-label="Web Platform actions">
          <i class="ti ti-dots" aria-hidden="true"></i>
        </button>
      </div>
    </li>
    <li><a class="nav-link" href="#ideas">Platform Ideas</a></li>
  </ul>
</nav>
```

- A pointer reveals the actions on the row it is over, and the row keeps its
  hover while the pointer is on them. Keyboard focus reveals them too, and a
  button with `aria-expanded="true"` keeps them shown. Touch screens show them
  always.
- The link reserves room for up to three actions, so its label never runs
  under them and does not reflow when they appear.
- Give each button an `aria-label` that names the row, such as "Create issue
  in Web Platform". For a menu, wrap the "⋯" button in a `.flyout-trigger`;
  [Flyout](../enhancements/flyout.md) owns the wiring.
- `--nav-list-actions-size` sets the side of each button.

## Responsive: navbar + drawer

There is no collapse/toggler mechanism. For a responsive navigation, keep the
horizontal `.navbar` for the desktop bar and compose the mobile experience from
a `.drawer` with a vertical `.nav-list`, opened by a `command="show-modal"` /
`commandfor` trigger. Keep that trigger in the bar but outside the `<nav>`
subtree you hide at narrow widths, or hiding the nav hides the control that
opens it: the bar is then the `<header>`, and the links get their own `<nav>`.

When the compact layout drops labels, keep that text in the DOM and hide it
visually instead of replacing it with `aria-label` strings: one source for the
accessible name.

```html demo
<header class="navbar">
  <a class="navbar-brand" href="/">Actual CSS</a>
  <div class="cluster">
    <nav class="site-links" aria-label="Main">
      <ul class="cluster">
        <li><a class="nav-link" href="/" aria-current="page">Home</a></li>
        <li><a class="nav-link" href="/docs">Docs</a></li>
      </ul>
    </nav>

    <button class="btn ghost site-menu"
            type="button"
            command="show-modal"
            commandfor="site-nav"
            aria-haspopup="dialog"
            aria-controls="site-nav"
            aria-label="Open menu">
      <i class="ti ti-menu-2" aria-hidden="true"></i>
    </button>
  </div>
</header>

<dialog class="drawer"
        id="site-nav"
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
      <li><a class="nav-link" href="#" aria-current="page">Home</a></li>
      <li><a class="nav-link" href="#">Docs</a></li>
      <li><a class="nav-link" href="#">Components</a></li>
    </ul>
  </nav>
</dialog>
```

The demo shows both controls; the application picks one per width:

```css
@media (width < 40rem) {
  .site-links {
    display: none;
  }
}

@media (width >= 40rem) {
  .site-menu {
    display: none;
  }
}
```

The drawer can be hidden until opened: give the `dialog` the `hidden` attribute
in the HTML and let the command runtime manage it, or rely on the drawer being
rendered only on the mobile layout. `command` and `commandfor` work without
JavaScript, and the drawer follows the same `closedby` / `data-dialog-dismissible`
rules as the [Drawer component](drawer.md).
