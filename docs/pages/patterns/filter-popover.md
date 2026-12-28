# Filter popover

Group catalog filters in popovers so users can edit criteria and apply them without leaving the results.

**Related terms:** filter bar, filter dropdown, active filter count, faceted search, draft filters, multiselect.

[Open the demo](../../demo/templates/filter-popover.html) ·
[View source](https://github.com/lekoala/actual-css/blob/master/demo/templates/filter-popover.html)

Use a dropdown for a list of filter options. Use a popover with a form when
each criterion needs a different kind of control.

| Pattern         | Trigger         | Contents      | Commits      |
| --------------- | --------------- | ------------- | ------------ |
| Multiselect     | Field with tags | Checkboxes    | On selection |
| Filter dropdown | Button + count  | Checkboxes    | On Apply     |
| Filter popover  | Button + count  | Form controls | On Apply     |

A **multiselect** edits one form value: selected options appear as chips in
the field as soon as they are chosen. A **filter dropdown** edits a checklist of
criteria, with Clear and Apply. A **filter popover** uses the same trigger and
actions but can hold a slider, radios, search with checkboxes, or a date range.
Compose native controls for a short list or mixed criteria. For hundreds of
options needing remote search or virtualization, use a dedicated headless
[combobox](../forms/combobox.md) for the selection field.

```html
<button class="btn outline" type="button" popovertarget="format">
  Format <span class="badge count" hidden></span>
</button>

<form class="flyout scrollable tight catalog-filter" id="format" popover aria-labelledby="format-title">
  <header><strong id="format-title">Format</strong></header>
  <fieldset class="field-group flush stack">
    <legend>Workshop format</legend>
    <label class="choice"><input class="check" type="checkbox" name="format" value="online"> Online</label>
    …
  </fieldset>
  <footer class="cluster justify-content-end">
    <button class="btn ghost" type="reset">Clear</button>
    <button class="btn primary" type="submit">Apply</button>
  </footer>
</form>
```

## Usage

Copy the panel styles and the relevant form markup from the demo. The script
keeps each draft separate from the applied criteria. Clear restores the draft
defaults; Apply commits the draft and closes the panel. Dismissing the panel
without applying leaves the results unchanged. Searching Topics only narrows
the visible options; the selection count tells you when checked options are hidden.

Use `.tight` on the form to bring options and actions closer together without
shrinking controls. Set `gap` on the panel for the space between sections.

In Topics, the search and selection count stay in the header while the list
scrolls. On short screens the whole panel scrolls so every option stays reachable.
Use **Tint the Topics list** to compare the two list backgrounds and **Compare
counter sizes** to see how a wrapper affects button height.

### Trigger states

- **Open** — the panel matches `:popover-open`; a native invoker exposes its
  expanded state automatically. With a managed flyout, read `aria-expanded="true"`.
- **Active** — one or more criteria are applied. Use active styling and a
  `.badge.count` for the applied count, even while the panel is closed.
  Do not use `aria-pressed`: the button opens a panel, not a toggle.
- **Focus** — the trigger retains its visible keyboard focus style, whether or
  not it has any criteria applied.
- **Dirty** — the draft differs from what was last applied. Show this inside
  the open panel without changing the trigger badge or the results.

## How it is built

- A native [popover](../enhancements/flyout.md#native-popover-lifecycle) owns
  opening and dismissal. The demo uses CSS anchor positioning with a viewport
  fallback; no flyout JavaScript is needed.
- Each panel is a named form. Checklist badges count selected options; budget
  and availability each count as one only when their value is not the default.
- The demo's `restoreDraft()` handles its checkboxes, radios and range input.
  It is not a general form restoration utility.
- Applying a filter updates a status region with the result count. Choices
  within a group match any selection; different groups must all match.
