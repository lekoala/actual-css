# Demo

Hand-authored example sources:

- `shared/` for CSS recipes several demos load from one copy (the composer and
  the combobox token bridge).
- `styles/` for demo-only CSS.
- `scripts/` for demo-only JS. `theme-picker.js` defines `<theme-picker>`, the
  one theme select every page uses; a new theme is added to its `THEMES` list
  (`check:templates` compares it with `src/css/themes/index.css`).
- `templates/` for standalone static HTML examples (kitchen sink, keyboard
  controls, surface contracts, dashboard, order management, app, workspaces, marketing, blog, blocks, density).
  Each template is a named variant: one page shape or product flavor per file,
  including complete single pages. Several admin/backoffice flavors coexist on
  purpose (dashboard, app, workspaces) to show the range of possibilities;
  states the framework owns are exercised natively, never redefined locally.
- `sites/` for multi-page sites built on Actual CSS:
  - `admini/` — a recreation of the [admini](https://github.com/lekoala/admini) Bootstrap 5 admin template - dashboard, tables, forms, settings, login, and 404. Each page is self-contained (no shared-layout mechanism yet); the sidebar/topbar block is identical across pages and delimited with `<!-- admini-shell:. -->` comments so it can be extracted behind htmx/Turbo/etc. later.
  - `neon-ramen/` - a cyberpunk themed ramen shop to showcase typical layouts and theme customization.
- `preview.svg` for the demo preview image.

These examples are featured on the documentation site
(`site/examples/overview.html`), which is the entry point to the project.
`index.html` redirects there.
