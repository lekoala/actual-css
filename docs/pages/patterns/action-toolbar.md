# Action toolbar

Compose search, filters, secondary actions and one primary action so the same toolbar fits a full page or a narrow application panel.

**Related terms:** toolbar, action bar, overflow menu, responsive actions, filter count, container query.

[Open the demo](../../demo/templates/action-toolbar.html) ·
[View source](https://github.com/lekoala/actual-css/blob/master/demo/templates/action-toolbar.html)

An application toolbar is composition, not a framework component. Use it when
one object list or application panel needs a search field, filter controls and
several commands. Keep a single primary creation action visible; move secondary
commands behind overflow only when the container cannot show them comfortably.

The recipe uses existing pieces:

- `.cluster` for wrapping groups and free-space distribution;
- `.input-icon` and `.input` for search;
- a managed [flyout](../enhancements/flyout.md) form for filters;
- `.badge.count` for the number of applied filters;
- `.menu` for overflow commands;
- `.container-query` for the narrow-container state.

## Structure

```html
<section class="card container-query">
  <div class="cluster action-toolbar">
    <div class="cluster tight action-toolbar-main">
      <label class="input-icon action-toolbar-search">
        <input class="input" type="search" aria-label="Search projects">
      </label>

      <div class="flyout-trigger">
        <button class="btn outline" type="button" data-enhance="flyout"
                aria-controls="filters" aria-expanded="false">
          Filters <span class="badge primary count" hidden></span>
        </button>
        <form class="flyout scrollable tight action-toolbar-filter" id="filters"
              data-flyout-auto-close="false" hidden>
          <!-- draft controls, Clear, Apply -->
        </form>
      </div>
    </div>

    <div class="cluster tight action-toolbar-actions">
      <div class="cluster tight action-toolbar-secondary" data-toolbar-secondary>
        <button class="btn outline" type="button">Export</button>
        <button class="btn outline" type="button">Import</button>
      </div>

      <div class="flyout-trigger" data-toolbar-overflow hidden>
        <button class="btn outline icon-only" type="button" data-enhance="flyout"
                aria-controls="more-actions" aria-expanded="false"
                aria-label="More project actions">…</button>
        <menu class="flyout menu" role="menu" id="more-actions" hidden></menu>
      </div>

      <button class="btn primary" type="button">New project</button>
    </div>
  </div>
</section>
```

The demo loads [`demo/shared/action-toolbar.css`](https://github.com/lekoala/actual-css/blob/master/demo/shared/action-toolbar.css).
That file is application recipe CSS: it distributes the two toolbar groups,
lets search absorb free space, sizes the filter panel, and writes one custom
property in the narrow container state. It is intentionally outside the core.

## State ownership

Keep one applied-filter object as the authority. Render the result rows, the
result count, the trigger count and the trigger variant from it.

The form controls are only a draft. On panel opening, restore them from the
applied object; on Apply, copy the draft into it and re-render. Dismissing the
panel without applying therefore never changes the results. Clear resets the
draft controls, not the applied results.

Secondary actions are the same DOM nodes in both presentations. The overflow
script moves each original button into `.menu > li`, gives it the temporary
`menuitem` role and `.menu-item` class, then moves it back and restores its
class and `tabindex` in the wide state. Do not render one visible button and
one duplicated menu item: duplicated commands force the application to
synchronize handlers, disabled state, labels and `aria` state.

## Container-query overflow

The stylesheet owns the threshold:

```css
.action-toolbar {
  --toolbar-overflow: 0;
}

@container actual-container (width < 40rem) {
  .action-toolbar {
    --toolbar-overflow: 1;
  }
}
```

The script reads `--toolbar-overflow` with `getComputedStyle()` from a
`ResizeObserver` callback. This keeps the breakpoint in CSS while still letting
JavaScript move the action nodes. Use `.container-query` only where an ancestor
or explicit size gives the container its width; inside the recipe the card is
that container.

Without the recipe script the overflow trigger stays `hidden`, the secondary
buttons stay visible, and the cluster wraps. JavaScript improves the layout; it
does not decide whether the actions exist.

## Accessibility contract

- Search has an accessible name and remains a normal form control.
- The filter trigger uses `aria-expanded` and `aria-controls`; its count is a
  visual badge, not `aria-pressed`.
- The filter panel is labelled and keeps its own draft status. Apply uses
  `data-flyout-close`, so activation both commits the draft and closes the
  managed surface without a second close path.
- The overflow trigger has an accessible name such as “More project actions”.
- Buttons are `menuitem` only while they are physically inside the overflow
  menu. In the wide toolbar they remain ordinary buttons.
- Moving nodes preserves click handlers and application state. Restoring
  `tabindex` matters because menu keyboard wiring may give an item a roving
  tab stop while it is inside the menu.
- A resize can move the focused action. Focus cannot remain inside a closed
  overflow menu: when the toolbar narrows it moves to the overflow trigger,
  and when the toolbar widens it returns to the same action in the toolbar.
- If the overflow menu is open when the toolbar widens, close it through its
  trigger before hiding the overflow group. That finishes the managed-flyout
  cycle (`aria-expanded`, focus restoration and open resources) instead of
  relying on the panel becoming invisible.

## When to modify this recipe

Tune the threshold and the number of secondary actions in the application. If
actions must remain visible for critical workflows, do not put them in the
movable secondary group. If commands become destructive or state-dependent, let
the application disable the original button; the state follows it into overflow
because the node is not copied.

This exercise did not expose a reusable missing core capability: the existing
flyout, menu, badge, field, cluster and container-query primitives carry the
pattern.
