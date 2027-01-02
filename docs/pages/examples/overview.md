# Examples

> Real pages built with Actual CSS to see the primitives, components, and patterns composed the way they are meant to be used.

The examples live in the repository under `demo/` and load `actual.full.css`
and `actual.full.js` from `dist/`, plus the theme palettes bundle from
`demo/assets/`. Both are build output: in a clone, run `bun run build:dist`,
`bun run build:js` and `bun run build:themes` before opening a page.

For copy-paste blocks (marketing sections, application screens, navigation)
with their HTML and CSS, see [Actual Blocks](https://github.com/lekoala/actual-blocks).

## Templates

`demo/templates/` are standalone pages. The first three explain the system; the
rest show it composed, isolated, or under stress.

### Start here

- [Visual guide](../../demo/templates/visual-guide.html) - twenty illustrated figures on the spacing scale, the layout primitives, and rhythm versus density versus local size
- [Color guide](../../demo/templates/color-guide.html) - theming principles measured live on `ocean` and `sunset`, in light and dark, as `data-theme` islands
- [Kitchen sink](../../demo/templates/kitchen-sink.html) - one-screen test bed for themes, scopes, variants and interactions

### Page shapes

Whole pages, composed the way a real product would.

- [Dashboard](../../demo/templates/dashboard.html) - data-heavy overview page
- [Order management](../../demo/templates/order-management.html) - one state at three levels (a badge in a selectable list, a message in context, a notification with its own action) composed on the `admin-neutral` business-interface theme
- [App](../../demo/templates/app.html) - application shell with sidebar
- [Workspaces](../../demo/templates/workspaces.html) - sectioned sidebar, master/detail list with native current state, and workspace cards
- [Tasks](../../demo/templates/tasks.html) - inset workspace with one divided surface, a `.measure` editor, and a single-pane task flow on mobile. Edits apply immediately and reset on reload.
- [Issue board](../../demo/templates/issue-board.html) - issue tracker under a global topbar: search combobox, project tree that folds into the rail, kanban columns, and a two-pane issue dialog whose status menu moves the card
- [TodoMVC](../../demo/templates/todomvc.html) - a buildless task list with hash routing, local persistence, and presentation derived from HTML state. See the [implementation notes](#todomvc).
- [Marketing](../../demo/templates/marketing.html) - landing page with typography and fluid type
- [Blog](../../demo/templates/blog.html) - article page with prose
- [Changelog](../../demo/templates/changelog.html) - release notes on a `.timeline`: version and date beside the rail on wide containers, and a light on the rail that runs from the first release to the last as the page scrolls
- [Settings modal](../../demo/templates/settings-modal.html) - two-pane preferences dialog opening on load with `data-dialog-open`, with the local CSS it needs audited rule by rule
- [Modal patterns](../../demo/templates/modal-patterns.html) - nine application modals, including a confirmation with detached actions
- [Workspace settings](../../demo/templates/settings-pricing.html) - plans with visible native choices, preferences and segmented tabs
- [iOS-style settings](../../demo/templates/settings-ios.html) - iOS-like controls and grouped settings from unchanged framework markup, a local theme, and its findings listed rule by rule
- [Surface form](../../demo/templates/surface-form.html) - workshop booking with flat, outlined, inset-shadow and lower-edge fields on a blue surface, with visible keyboard focus and validation
- [Card compositions](../../demo/templates/card-compositions.html) - editorial, team, sign-in and horizontal cards composed from existing primitives
- [Neo-brutalist](../../demo/templates/neo-brutalist.html) - a risograph print studio on the `neo-brutalist` theme (order alerts, plus-marker FAQ, ruled testimonial grid, docked cookie banner) with the page loading its own fonts
- [Cyberdeck](../../demo/templates/cyberdeck.html) - a relay station console on the `cyberdeck` theme (bevelled frames, segmented gauges, diamond markers, printed switch states, link-card reticle) with page-level micro-print
- [Register form](../../demo/templates/register-form.html) - registration page with choice cards, conditional company fields, masks, the password toggle, `tel-prefix` validation, an OTP verification dialog, and status feedback

### Layout references

One mechanism at a time, with its contract and its pitfalls.

- [Layout reference](../../demo/templates/layouts.html) - canonical compositions built only with the layout primitives
- [Blocks](../../demo/templates/blocks.html) - layout building blocks
- [Grid density](../../demo/templates/grid.html) - the grid contracts on resizable stages, with the pitfalls called out
- [Column layout](../../demo/templates/column-layout.html) - the twelve-column canvas: spans, starts, and the narrow-container recomposition the framework leaves to the application
- [Density](../../demo/templates/density.html) - compact control density
- [Alert icon alignment](../../demo/templates/alerts.html) - the leading icon against the first line box: icon sources, icon sets, text fonts, text sizes, line heights, icon sizes, message shapes, variants and the neo-brutalist tile, with optional box guides

### System benches

Contracts you cannot read off a static screenshot: state, motion, focus, contrast,
and extension points.

- [Contrast contexts](../../demo/templates/contrast-contexts.html) - the page, `data-theme` islands, a card island, a named theme and an application-painted band side by side, with every intent variant, a full form (combobox and date picker included) and focus line measured live, plus joined fields that need no focus adaptation
- [Presence motion](../../demo/templates/motion.html) - status bar, tooltip, flyout, modal and drawer replayed side by side, with easing swaps and a reduced-motion simulation
- [Appearance effects](../../demo/templates/appearance.html) - scroll reveals, staggered groups, highlight sweeps, and site-defined transitions with replay, slow motion, and source recipes
- [Keyboard controls](../../demo/templates/keyboard-controls.html) - hands-on keyboard support matrix and focus test bench
- [Focus bench](../../demo/templates/focus-bench.html) - library focus on links, cards, button variants and validation alternatives, with surface and theme-island switches and a live data-grid inspector
- [Border contrast lab](../../demo/templates/border-contrast.html) - `--border-control` at 25, 35 and 45 % of ink in both schemes and on two surfaces, with the edge measured live against the control fill and the panel, the theme-boundary trap, and how to soften the result
- [Adaptive filter surface](../../demo/templates/adaptive-surface.html) - app-level flyout/drawer composition with one synchronized filter state
- [Select intents](../../demo/templates/select-intents.html) - extending the enhancer with a project's own `data-enhance` behavior, injected markup included, with no framework change
- [Popover transport probe](../../demo/templates/popover-transport.html) - self-scoring bench for the native popover transport go/no-go
- [Card rail](../../demo/templates/card-rail.html) - one list as a 3-column grid in a wide container and a scroll-snap rail with a peek and CSS scroll markers in a narrow one
- [Carousel](../../demo/templates/carousel.html) - a hero carousel from one scroll-snap list: full-width slides, native scroll buttons for previous and next, and scroll markers as dots, with a swipe fallback
- [Lightbox](../../demo/templates/lightbox.html) - links to images opened full screen in one `.modal` whose `.scroll-snap` rail gives the swipe, with arrow keys, captions, a zoom from the thumbnail and a plain-link fallback
- [Filter popover](../../demo/templates/filter-popover.html) - a workshop catalog with a checkbox dropdown and popovers for budget, availability and searchable topics
- [Action toolbar](../../demo/templates/action-toolbar.html) - a responsive application toolbar with search, counted filters, secondary actions and one-instance overflow in a full page and a narrow panel
- [Tour](../../demo/templates/tour.html) - a guided tour written as one `.modal`, its panel and spotlight placed on each target by CSS anchor positioning, with skipped steps and a finished or skipped result
- [Playful FAQ](../../demo/templates/playful-faq.html) - the separated accordion with an application palette, a pill plus/close marker and an animated open/close through `::details-content`, no JavaScript
- [Tooltips](../../demo/templates/tooltips.html) - generated text is a snapshot at show time: what updates, what stays, and the explicit-tip way for dynamic content

### Third-party components on Actual tokens

- [Data grid](../../demo/templates/data-grid.html) - an external data grid component themed with Actual tokens (sort, filter, search, selection)
- [Combobox](../../demo/templates/combobox.html) - an external combobox themed with Actual tokens (search, tags, autocomplete)
- [Date fields](../../demo/templates/date-fields.html) - a native date input, a masked text field and an external date picker on Actual tokens, side by side
- [Rich text](../../demo/templates/rich-text.html) - an external editor on Actual tokens, including a rich composer
- [Widget form](../../demo/templates/widget-form.html) - combobox, date picker and rich text in one realistic form: validation, conditional fields, dirty tracking, drafts, ajax replacement, theme islands and dialog panels
- [File upload](../../demo/templates/file-upload.html) - the native file input, Dropzone rendering its file rows as Actual components, and FilePond on Actual tokens
- [Diagrams](../../demo/templates/diagrams.html) - Mermaid timelines, Gantt charts and flowcharts drawn by Pele through a small web component, on Actual tokens

## TodoMVC

[Open the demo](../../demo/templates/todomvc.html) ·
[View source](https://github.com/lekoala/actual-css/blob/master/demo/templates/todomvc.html) ·
[Read the functional spec](https://github.com/tastejs/todomvc/blob/master/app-spec.md)

Serve the checkout with `bun scripts/serve.js` and open
`/demo/templates/todomvc.html` on localhost. The page loads Actual's CSS
modules directly from `src/css` and runs its own inline JavaScript. Tasks start
empty and are saved to the browser's local storage.

- CSS reads checkbox state to style completed titles and show Clear completed.
  It reads list contents to show the controls and queries the card's width to
  lay out the toolbar. Actual's theme follows the system scheme.
- JavaScript owns the task records, hash filtering, active count, and focus.
  Filtered rows retain their task checkboxes and use `hidden`. This lets Clear
  completed reflect the entire list while the active filter is in use.
- The demo uses Actual's own markup and styles. It adds a visible-on-focus Edit
  button alongside double-click editing, so keyboard and touch users can edit
  tasks. Delete and Edit stay visible on touch screens.

The [browser acceptance tests](https://github.com/lekoala/actual-css/blob/master/tests/browser/todomvc.test.js)
exercise the behaviors from the spec. Run them with
`bun test tests/browser/todomvc.test.js`.

## Sites

Full sites demo living in `demo/sites`.

### Mobile PWA

[Actual Tasks](../../demo/sites/actual-tasks/index.html) is a mobile task demo
with one bottom/side navigation landmark, application lists, tabs,
dialog validation, project cards, an activity feed, loading and empty states,
theme preferences, switches, and passive status feedback. Its local
stylesheet includes a rule-by-rule framework friction audit.

### Admin application

`demo/sites/admini/` is a complete admin interface: application shell, navigation,
tables, forms, dialogs, and feedback states.

- [Dashboard](../../demo/sites/admini/index.html) - app shell, navbar, stat cards, quota meter, recent activity
- [Login](../../demo/sites/admini/login.html) - centered auth card with social actions
- [Forms](../../demo/sites/admini/forms.html) - inputs, choice cards, validation, joined controls
- [Tables](../../demo/sites/admini/tables.html) - data tables, status badges, right-click row actions
- [Kanban](../../demo/sites/admini/kanban.html) - drag-and-drop columns with card context menus
- [Chat](../../demo/sites/admini/chat.html) - conversation list, message thread, composer
- [Calendar](../../demo/sites/admini/calendar.html) - month grid with event chips and month navigation
- [Invoice](../../demo/sites/admini/invoice.html) - structured document layout, print styles
- [Profile](../../demo/sites/admini/profile.html) - avatar header, tabs, activity feed
- [Settings](../../demo/sites/admini/settings.html) - vertical tabs, validation, confirmation dialog
- [User grid](../../demo/sites/admini/user-grid.html) - avatar grid with live search and role filter
- [404](../../demo/sites/admini/404.html) - error state

### Neon ramen

`demo/sites/neon-ramen/` is a complete restaurant storefront: campaign home,
menu browsing, item customization, locations, and checkout validation flow.

- [Home](../../demo/sites/neon-ramen/index.html) - campaign landing, hero story, live cart summary
- [Menu](../../demo/sites/neon-ramen/menu.html) - tabbed categories with equal-height product cards
- [Item](../../demo/sites/neon-ramen/item.html) - product configurator with choice cards and form controls
- [Locations](../../demo/sites/neon-ramen/locations.html) - responsive shop list with practical location metadata
- [Order](../../demo/sites/neon-ramen/order.html) - checkout form with validation feedback states


> Note: the examples reference the repository's source files, so they open from
> the checkout, not from a standalone copy of `site`.
