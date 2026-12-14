# Introduction

> Actual CSS is a plain CSS component framework for new projects — semantic classes, small tokens, universal variants, theme hooks, and progressive enhancement, with no build step and no framework dependency.

Actual CSS claims a small set of global class names and keeps everything opt-in:
components define structure, variants change the style, and intents set the
color. It is designed for new projects and can coexist in existing ones through
cascade layers, import order, or a project-owned build-time prefix transform.

## First page

One stylesheet link, semantic markup, no JavaScript.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>My first Actual CSS page</title>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/actual-css@0.23/dist/actual.full.min.css">
  </head>
  <body>
    <main class="center">
      <article class="card stack">
        <h2>Account settings</h2>

        <form class="stack">
          <label class="field">
            <span class="field-label">Email</span>
            <input class="input" type="email" name="email" required>
          </label>

          <div class="cluster form-actions">
            <button class="btn primary">Save changes</button>
          </div>
        </form>
      </article>
    </main>
  </body>
</html>
```

`.center` gives the column its measure, `.card` is the surface, and `.stack`
sets the rhythm inside it. The form is ordinary HTML: `required` and
`type="email"` validate before any script runs, and the classes only describe
layout and appearance. Load the
[JavaScript runtime](#the-javascript-runtime) and add a `data-enhance` token
when a component needs behavior.

## CSS-first philosophy

- CSS owns layout, surfaces, state styling, and transitions.
- JavaScript is optional and completes the interactive components — dialog,
  flyout, tooltip, tabs, scrollspy, status bar, and more.
- Semantic markup comes first; behavior is a progressive enhancement layered on
  top of it.
- Prefer native platform features when they fit, with small helpers where
  browser support or ergonomics need it.
- Markup stays understandable without JavaScript, and modern features are gated
  with `@supports` so older browsers keep the core layout and controls.

Use classes for presentation, HTML and ARIA for meaning and state,
`data-enhance` to enable behavior, and feature-specific `data-*` attributes to
configure it. See [Philosophy](../foundations/philosophy.md) for the main
principles and how to compose components.

## Install

```sh
npm install actual-css
```

If your build tool resolves npm packages in CSS, add this to your stylesheet
for the complete framework (`actual-css/full` is an alias).

```css
@import "actual-css";
```

For a smaller stylesheet, replace that import with the core followed by the
families and components you use. For example, a page with forms and cards
could start with these imports.

```css
@import "actual-css/css";                   /* core */
@import "actual-css/css/layout";
@import "actual-css/css/forms/all";
@import "actual-css/css/components/button";
@import "actual-css/css/components/card";
@import "actual-css/css/utilities";
```

See [modular imports](modular-import.md) for the full list and the
[CLI bundler](modular-import.md#optional-cli-bundler) for projects without a CSS pipeline.

To skip npm and the build step, put this link in the document’s `<head>`.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/actual-css@0.23/dist/actual.full.min.css">
```

## Class grammar

Actual CSS uses a small unprefixed class grammar:

```text
.component [intent] [variant] [size] [modifier]
```

- **Intent:** `.primary`, `.secondary`, `.success`, `.warning`, or `.danger`.
- **Variant:** `.solid`, `.soft`, `.outline`, or `.surface`. Buttons also
  support `.ghost` and `.link`.
- **Size:** `.sm` or `.lg` changes text and geometry on supported components.
- **Density:** `.compact` or `.spacious` changes spacing and geometry across a
  region, keeping text and icons at the same size.

Use `data-theme` to give a region a different palette. Undocumented `is-*`
classes belong to the runtime.

```html
<button class="btn">Click me</button>
<button class="btn primary">Save</button>
<button class="btn primary outline lg">Publish</button>
<button class="btn success soft sm">Confirm</button>
```

## The JavaScript runtime

The stylesheet includes no JavaScript. For all built-in behaviors, import
`actual-css/js/full` in your JavaScript entry file or load the CDN script once.

```html
<script src="https://cdn.jsdelivr.net/npm/actual-css@0.23/dist/actual.full.js" type="module"></script>
```

To load only selected behaviors, use individual imports in place of the full
runtime. Each registers itself in the browser.

```js
import "actual-css/js/dialog";
import "actual-css/js/flyout";
import "actual-css/js/filter";
import "actual-css/js/mask";
```

JavaScript modules are safe to import during server-side rendering; outside a
browser, registration is a no-op. The complete runtime contract — lifecycle
rules, command routing, the floating and surface contracts, and how to extend
the runtime — is documented in [The JavaScript Runtime guide](progressive-enhancement.md).

## API surface

- **Layout** — the layout primitives: stack, cluster, grid, switcher, center,
  media, frame, app-shell, sidebar-layout, and more. See the
  [Layout overview](../layout/overview.md).
- **Components** — native and CSS-only component classes and examples: button,
  card, badge, alert, table, accordion, breadcrumb, pagination, skeleton,
  spinner, avatar, key, meter, progress, navbar, and more. Each component has
  its own page.
- **Forms** — field layout, controls, validation states, switches, selects,
  custom selects, and form actions. See the
  [Forms overview](../forms/overview.md).
- **Enhancements** — JS-enhanced component behavior: flyout, tooltip, tabs,
  scrollspy, and the status bar, each with its own page. See the
  [Enhancements overview](../enhancements/overview.md).
- **Guides** — [Migrating from Bootstrap](bootstrap.md) and
  [Migrating from Tailwind](tailwind.md) walk through moving an existing
  project; [The JavaScript Runtime](progressive-enhancement.md) documents the
  optional runtime that completes interactive components.

Beyond the pages, the repository keeps its design notes — browser support,
cascade layers, naming, the enhancement contract, and widget primitives — as
internal design documents for contributors.

## Browser support

Actual CSS is built around progressive enhancement.

| Tier        | Firefox  | Safari  | Chromium |
| ----------- | -------- | ------- | -------- |
| Degraded    | 78+      | 14+     | 88+      |
| **Minimal** | **125+** | **17+** | **120+** |
| Recommended | 129+     | 17.5+   | 123+     |

**Degraded** — semantic HTML and core CSS remain usable. JavaScript
enhancements are outside the supported contract.

**Minimal** — full Actual support, including the JavaScript runtime and
right-to-left layouts. The runtime assumes modern browser APIs — including the
native manual Popover transport used by interactive surfaces — and ships no
legacy compatibility layers or polyfills.
