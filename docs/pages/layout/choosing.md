# Choosing a layout

Choose a primitive from the relationship between its children, not from the
number of children visible in one mockup.

## Page and application shells

| Situation                                       | Recipe                                      |
| ----------------------------------------------- | ------------------------------------------- |
| A normally scrolling page                       | Semantic landmarks, optionally `.app-shell` |
| Full-width bands over a centered content column | `.center` inside each landmark              |
| Persistent sidebar + main, drawer on a phone    | `.sidebar-shell`                            |
| Topbar + scrolling main + adaptive nav          | `.app-layout`                               |
| Sidebar that collapses to an icon rail          | `.app-layout` with `data-nav="rail"`        |

For public, marketing, and editorial pages, use semantic landmarks and add
`.navbar` for site navigation.

When a band must paint edge to edge, keep the landmark a plain page-level box
and put `.center` inside it: the content column keeps its measure while the
background reaches the viewport edge. A page wrapped in one `.center` cannot
paint such a band, and a `.center` inside `.stack` sizes to its content measure
rather than the row (see
[stack](stack.md#dont-wrap-full-width-regions-with-stack)).
[Marketing](../../demo/templates/marketing.html) and
[Blog](../../demo/templates/blog.html) compose bands this way.

Use `.sidebar-shell` for an admin or dashboard whose sidebar stays beside the
content on a wide screen and moves to a drawer on a phone, where the document
scrolls normally. See [Sidebar Shell](sidebar-shell.md).

Use `.app-layout` for a viewport-sized shell where the main region scrolls
independently and navigation moves from bottom to side. Follow its
[required structure](app-layout.md). For other arrangements, compose the
primitives below.

## Content relationships

| Situation                                                    | Primitive         |
| ------------------------------------------------------------ | ----------------- |
| Vertical flow                                                | `.stack`          |
| Inline actions, tags, or navigation that may wrap            | `.cluster`        |
| Responsive collection; an incomplete final row is acceptable | `.grid`           |
| Known structural density, at most N columns                  | `.grid-N`         |
| Peer regions that must switch together                       | `.switcher`       |
| Main content followed by a secondary region                  | `.sidebar-layout` |
| Fixed media followed by flexible content                     | `.media`          |
| Explicit region placement on a shared 12-column canvas       | `.column-layout`  |

For cards, products, and galleries, use [`.grid`](grid.md) when the minimum
card width determines how many fit. Use a preset such as `.grid-4` to cap
the row at four columns. Both adapt to the available width.

If all peers should switch from one row to a single column together, use
[`.switcher`](switcher.md).

Use `.column-layout` for deliberate placement on a shared 12-column canvas:
an inset article, aligned sections, or an editorial composition. It keeps
twelve columns at every width; add application CSS to rearrange it in narrow
containers.

For an exact count such as seven calendar days, set
[`--grid-columns` on `.grid`](grid.md#exact-templates). This replaces the
automatic sizing, so define how the tracks should fit narrow containers.

`.measure` caps a single block at a readable width without centering it, for
content inside a wider region. When the reading column is the page column, use
`.center` instead. See [Measure](../utilities/list.md#measure).

For four cards that should wrap into two pairs, put `.container-query` on
an ancestor of `.grid-4`. This enables [balanced subdivision](grid.md#balanced-subdivision)
so the grid skips the three-column layout. The same named container can
also control [step labels](../components/steps.md).
