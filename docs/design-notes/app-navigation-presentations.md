# One app navigation, three presentations

Parts 1 to 4 of the direction are implemented and asserted in
`tests/browser/app-nav-presentations.test.js`, with the side-only section,
the density and the counters in the implementation notes; the `tasks` demo
uses them. The "Still open" questions are not settled.

## Problem

`.app-layout` gives one `.app-nav` landmark two presentations chosen by the
viewport: a bottom bar, then labelled side navigation from `48rem`. A real
product asks for more. A medical-practice application prototype built on
Actual CSS (the source of the `tasks` demo) needs:

- a brand at the head of the side navigation, wordmark or compact mark;
- a primary action in the side navigation ("+ Rendez-vous");
- an account block and a collapse toggle at its foot;
- a collapsed icon rail, chosen by the user, not by the viewport;
- a bottom bar with a "More" button that opens a drawer holding the rest;
- a soft current tint instead of the full `--state-selected` fill;
- a counter beside a side label that becomes a dot on the rail icon.

None of these fit `.app-nav`, which styles `> a` only. So the prototype skipped
`.app-layout` altogether: `.sidebar-shell` with a stack of `.btn.ghost` links,
a second hand-rolled `.mobile-navigation` with the same destinations, JavaScript
that keeps `aria-current` in sync across both, and `placeNavigation()`, which
moves the nav between hosts on a `matchMedia` change. That is roughly 120 lines
of shell CSS, two landmarks for one navigation, and a sync bug waiting to
happen. The `tasks` demo copied the shape until it was migrated to
`.app-layout`; the brief itself prescribed `.sidebar-shell`.

The cost of the gap is not the missing CSS. It is that the product falls back
to two competing navigation systems.

## Prior decision

[app-ui.md](app-ui.md) rejects "a collapsible icon rail (an application state)"
for `.sidebar-shell`. That holds there: the shell's side region takes any
content, so the framework cannot know what an icon-only form of it would be.
`.app-nav` is different: its tiles have a fixed icon + label anatomy, so the
icon-only form is defined by the component.

## Responsibilities

- Actual CSS: the responsive switch between bottom bar and side navigation,
  the geometry of all three presentations, the current-state paint.
- Application: the sidebar or rail preference and its persistence, routes,
  which destinations are primary, opening the "More" drawer.

The bottom bar ignores the desktop preference: below `48rem` both settings
produce the same bar.

## Direction

Each part stands alone and can ship separately.

### 1. Current tint hooks

`--app-nav-current-bg` and `--app-nav-current-fg`, fallback-only, read by
`a[aria-current="page"]` with the present `--state-selected` pair as fallback.
Same shape as `--nav-current-bg` / `--nav-current-fg` on `.nav-link`, so the two
navigations theme alike. Not coupled to the focus color: the `.segmented`
exception exists because its ring is inset on the selected fill, and an
`.app-nav` ring is not.

A pale tint must still identify the current tile, and the shared medium weight
never marks it. The fill is the cue, so its contrast against the nav surface is
the theme's responsibility; the docs say so beside the hooks.

### 2. Buttons as tiles

`.app-nav > :is(a, button)` share the tile anatomy. A button is how "More"
opens a drawer, and how a disabled destination renders.

### 3. Side-only regions: `header` and `footer`

At most one direct-child `header` (brand, primary action) and one `footer`
(account, rail toggle) per `.app-nav`. That limit is the component's contract,
not an HTML rule, and the docs state it.

- Side presentation: `header` first, `footer` pinned to the block end, links
  between them.
- Bottom bar: both hidden. The bar has room for destinations only; the topbar
  carries identity, `.fab` the primary action, the drawer the account. Anything
  in these regions needs a second home on a phone.

Element selectors rather than classes keep the anatomy out of the class
namespace. The primary action sits in `header`, before the links, as in
compose buttons; that needs no third region. What the compact brand mark and
the account block show on the rail is application CSS: Actual cannot know which
part of a logo survives.

### 4. Rail preference: `data-nav="rail"`

```html
<div class="app-layout">                  <!-- sidebar on desktop -->
<div class="app-layout" data-nav="rail">  <!-- rail on desktop -->
```

`rail` names the presentation; `collapsed` would name a transition. Only this
one value is public: no `sidebar` or `bottom`, no forcing the bar on desktop.
An application that wants the rail on tablets sets the attribute from
`matchMedia` itself.

In the side presentation only:

- the side track shrinks to `--app-nav-rail-size`;
- each tile keeps its label as an xs caption under the icon: the bottom bar's
  tile turned upright, as in Material's navigation rail. A visible caption
  names the tile for everyone, so the rail needs no tooltip.

The first version hid the label with the `.sr-only` technique, after the
prototype's `font-size: 0`. Both keep the accessible name, but a sighted user
lost it, and restoring it meant a tooltip that duplicated the name while the
sidebar showed it. The caption removes that question. Measured at the xs size
(13px), single words reach 76px ("Notifications"); the 5.5rem track, with the
nav's inline padding narrowed to `--space-10` and none on the tile, leaves
80px. Two words wrap onto a second line.

### Implementation notes

- The side presentation is a flex column, not grid rows: `margin-block-start:
  auto` pins the footer, and `overflow-y: auto` lets a long list scroll with
  the footer after the last link instead of over it.
- The nav spans both layout rows, so its header cannot read the topbar's
  height: the brand sat 6px above the topbar's line and the first destination
  12px above the main region. `--app-layout-bar-size` gives both one band.
  Only the header's first row takes it, because a primary action stacked under
  the brand would otherwise grow the header and push the brand off the line.
  Subgrid was the alternative and fails here: the nav would need every
  destination wrapped to keep them out of the band row.
- A topbar earns its band with global actions. Three compositions were
  compared on the `tasks` demo: a global topbar holding only the brand and
  the theme picker (a band for nothing), no desktop topbar, and a toolbar
  inside the workspace. Fieldwork has no global action, so it hides the
  topbar from `48rem`; a product with global search (patient lookup) keeps it
  as a workspace toolbar. Hiding works with no framework change, since the
  empty row collapses; no `.no-topbar` variant. The cost is one copy of the
  `48rem` literal, the same friction as distributing destinations.
- A global topbar over the navigation (identity, search, active practice,
  account) suits a product with application-wide functions; the brand in the
  nav header suits a small standalone app. Building the global bar in
  application CSS meant restating the layout's area names, the rail columns
  and the `48rem` literal, so the layout owns it. The structure chooses: no
  nav `header`, and the topbar spans. No attribute, since moving the brand is
  already the decision. `:not(:has())` sets areas only: at its weight a full
  `grid-template` would override the rail's columns.
- The fill hugs what it marks. A full-tile fill under a caption read as a
  segmented control: the bottom bar and the rail now paint a pill around the
  icon, as Material 3 does, and the label keeps the bar's ink, since
  `--state-selected-fg` is made for the fill and vanished on the bar. A
  labelled side row is its own target and fills whole. States set
  `--app-nav-fill` and `--app-nav-ink`; each presentation picks what reads
  them, so no state rule is written twice. The icon is part of the tile's
  contract: filling a tile without one took four `:not(:has())` rules for a
  case no demo has. Such a tile keeps the label color and the forced-colors
  frame as its cue. Inside a work surface, a band from edge to edge was tried for the
  secondary list column and dropped: next to the canvas pill it read as a
  third treatment rather than a shared one.
- On a phone the account sits behind an "Account" button tile opening a
  bottom sheet with the same items: the first use of button tiles, and the
  duplication this note accepts. The demo hides the tile from `48rem` in the
  same media block that hides its topbar, so the literal is still copied once.
- `aria-current="true"` on a link tile is section navigation, as on `.nav-link`
  and `.tab`. The `issue-board` demo found the need: its current board lives
  in a side-only project tree, which the rail hides, so no tile showed where
  the user was. On the rail and in the bar it paints like the page, the only
  cue left. In labelled side navigation the page is in view below it, and the
  selected fill outshouted it: there the tile takes the `.nav-link` tint and
  hooks, and hover the `.nav-link` step under it. Set current hooks still
  win. Links only: whether "More" can take it stays open below.
- A direct-child `section` is the third region: labelled side navigation
  alone, since a tree has no icon-only form. The layout hides it in the other
  two rather than showing it in one, so a `.stack` or `.nav-list` on it keeps
  its display. The demo had copied the `48rem` literal three times to place a
  tree, a counter and denser rows; the component owns all three now.
- Labelled side rows take the `.nav-link` geometry (gap, inline padding) and
  follow the density through `--control-size`. The bar's `--control-size-lg`
  was a phone's touch target carried to the desktop; the bar and the rail
  keep it. A `.nav-list` in a section then lines up with the rows.
- A counter is a `.badge` as a direct child of the tile. Under a caption it
  shares the icon's grid cell rather than an absolute position, so it follows
  the icon however the tile centres or pads its content; the icon is placed
  on both axes for that, since a placed item is laid out before the flowed
  ones. In a labelled row, column flow gives it a column of its own that
  exists only when it does. It keeps the compact `.indicator-item` size in
  every presentation.
- Bar tiles align their content to the start: they stretch to the bar's row,
  and centring raised the icon of a tile whose caption wraps.
- Hover is in `:where(a, button:enabled)`. `:is()` takes its strongest
  argument, so `button:enabled` raised hover over `a[aria-current]` and
  repainted the current tile.
- In the `tasks` demo, an `aria-label` swap ("Collapse" / "Expand
  navigation") replaced `aria-pressed` on the toggle: a pressed `.btn` paints a
  selected fill that competes with the current destination. Aligning the
  header and footer content with the tile icons is application CSS there;
  a primary action spanning the tile width would want the opposite.

## Still open

### Distribution between the bar and the drawer

Desktop shows six destinations; the phone shows four, then "More", whose drawer
holds the other two plus the account. Three ways to decide who goes where:

- automatic overflow from available space: unpredictable, and a layout engine
  in CSS;
- moving links in the DOM by viewport: the original problem again;
- the application declares primary and secondary destinations: preferred.

The secondary destinations are then rendered twice, once as side-only tiles and
once in the drawer, from the same server-side definition. That is a small
markup duplication, not a second navigation system or a second source of
truth. Zero duplication is not the goal.

The friction to watch: hiding secondary tiles in the bar and "More" on desktop
means application media queries that copy the `48rem` literal, twice. Document
the composition first. If the `tasks` migration and the prototype both show that
copy, one presentation marker on tiles is the smallest framework answer.

### Current state behind "More"

`aria-current="page"` belongs on the link in the drawer, not on the button:
"More" opens a group of destinations and is not a page. The button keeps
`aria-expanded` and `aria-controls`, and may take an accessible description
naming the current section. Visually it should look current. Actual has no
visual-only state attribute today (`data-current` would be the first), so the
marker is decided at implementation, against the existing conventions.

## Rejected

- **Two navigations, one per presentation.** The prototype's shape and the
  debt this note removes.
- **A separate `.app-rail` component.** The rail is a presentation of the same
  landmark, not a second navigation.
- **Viewport-driven collapse by default.** A breakpoint cannot be a hook, and
  an application can set `data-nav="rail"` from `matchMedia`.
- **An inset, floating or desktop variant of `.app-layout`.** The inset is
  composition and paint: the topbar and nav drop their surface, `.app-main`
  carries a raised one. It lives in the `tasks` demo. Revisit only if a third
  use shows the `.topbar` overrides (border, background, `backdrop-filter`)
  are the friction, and then as a paint default at zero specificity.

## Verification

The `tasks` migration is the integration test, the prototype the second real
case. Beyond unit browser tests of each part:

- an existing `.app-nav` without the new elements renders unchanged;
- many destinations on a short viewport: the nav scrolls, the footer never
  covers the last links;
- header or footer content wider than the rail;
- resize with the "More" drawer open, and with focus on an element about to
  disappear;
- switch sidebar and rail without losing the current state;
- notification counters in all three presentations, including their
  accessible text;
- long labels, RTL, zoom;
- current-state and focus contrast in light, dark and forced colors.
