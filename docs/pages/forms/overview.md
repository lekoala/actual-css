# Forms

> Combine native controls with labels, help text, and inline errors, then use a stack to space the fields.

Put the control class directly on each element, such as `.input` on a text
input or `.select` on a native select. Wrap the control and its label in
`.field` or use [floating labels](floating-field.md) when space is tight.

For [modular imports](../guides/modular-import.md#family-manifests), use
`actual-css/css/forms` for native controls, field layout, validation styles,
and actions. Choose `actual-css/css/forms/all` for the complete example below,
including switches and other specialized controls. Add
`actual-css/css/layout` and `actual-css/css/components/button` for the
example’s `.stack`, `.cluster` and `.btn`.

- Searchable selects, tags and autocomplete are a JavaScript widget concern; theme an external combobox with Actual tokens — see the [combobox template](../../demo/templates/combobox.html).
- A date is native `<input type="date">` first; use `data-mask` for a fixed text shape, or theme an external picker — see [date picker](date-picker.md) and the [date fields template](../../demo/templates/date-fields.html).
- Formatted text (bold, lists, links) is a hosted-editor concern; the native textarea stays the baseline and an external engine is themed the same way — see the [rich-text template](../../demo/templates/rich-text.html) and the [composer template](../../demo/templates/composer.html) for the plain-text case.
- The [widget form template](../../demo/templates/widget-form.html) combines those external widgets with validation, conditional fields, dirty tracking, drafts and ajax replacement.

**Related terms:** form controls, select, custom select, dropdown, input, textarea, checkbox, radio.

## Example form

A full form using the control classes, field wrappers, and form actions:

```html demo
<form class="stack">
  <div class="stack">

    <label class="field">
      <span class="field-label">Full name <span class="required-mark" aria-hidden="true">*</span></span>
      <input class="input" type="text" autocomplete="name" required placeholder="Jane Doe" />
    </label>

    <label class="field">
      <span class="field-label">Email address <span class="required-mark" aria-hidden="true">*</span></span>
      <input class="input" type="email"
             autocomplete="email"
             required
             aria-invalid="true"
             aria-describedby="email-error"
             value="jane@" />
      <span class="field-error" id="email-error" role="alert">
        Enter a valid email address
      </span>
    </label>

    <label class="field">
      <span class="field-label">Website</span>
      <input class="input" type="url"
             autocomplete="url"
             aria-describedby="website-help"
             placeholder="https://example.com" />
      <span class="field-help" id="website-help">Your public portfolio or personal site</span>
    </label>

    <label class="field">
      <span class="field-label">Bio</span>
      <textarea class="textarea" aria-describedby="bio-help"
                maxlength="200"
                placeholder="Tell us a bit about yourself…"></textarea>
      <span class="field-help" id="bio-help">Max 200 characters. Shown on your public profile.</span>
    </label>

    <label class="field">
      <span class="field-label">Language</span>
      <select class="select" autocomplete="language">
        <option value="">Choose a language</option>
        <optgroup label="Available languages">
          <option value="en" selected>English</option>
          <option value="fr">Français</option>
          <option value="nl">Nederlands</option>
        </optgroup>
        <optgroup label="Not yet available">
          <option value="de" disabled>Deutsch</option>
        </optgroup>
      </select>
    </label>

    <fieldset class="field-group">
      <legend class="field-label">Availability</legend>
      <div class="stack tight">
        <label class="choice">
          <input class="radio" type="radio" name="availability" value="available" checked />
          <span>Available for work</span>
        </label>
        <label class="choice">
          <input class="radio" type="radio" name="availability" value="open" />
          <span>Open to opportunities</span>
        </label>
        <label class="choice">
          <input class="radio" type="radio" name="availability" value="unavailable" />
          <span>Not available</span>
        </label>
      </div>
    </fieldset>

    <label class="field">
      <span class="field-label">Experience level</span>
      <input class="range" type="range"
             min="0"
             max="10"
             value="5"
             aria-valuetext="5 years"
             aria-describedby="range-help" />
      <span class="field-help" id="range-help">Years of professional experience</span>
    </label>

    <label class="choice">
      <input class="switch" type="checkbox" role="switch" checked />
      <span>
        <span class="field-label">Email notifications</span>
        <span class="field-help">Receive updates about your account activity</span>
      </span>
    </label>

    <label class="choice">
      <input class="check" type="checkbox" />
      <span>
        I agree to the <a href="#">terms of service</a>
        <span class="field-help">Required to create an account</span>
      </span>
    </label>

    <label class="field">
      <span class="field-label">Profile picture</span>
      <input class="file" type="file" accept="image/*" aria-describedby="file-help" />
      <span class="field-help" id="file-help">JPG, PNG or WebP — max 2 MB</span>
    </label>

    <label class="field">
      <span class="field-label">Username</span>
      <input class="input" type="text"
             value="janedoe"
             disabled
             aria-describedby="username-help" />
      <span class="field-help" id="username-help">Contact support to change your username</span>
    </label>

  </div>

  <div class="cluster form-actions">
    <button type="button" class="btn outline">Cancel</button>
    <button type="submit" class="btn primary">Save changes</button>
  </div>
</form>
```

## Choosing multiple values

Avoid `<select multiple>` as the default for multiple choices. Use checkboxes
in a fieldset for a short list. Use a [multi-value combobox](combobox.md) for a
long list where search helps.

For a native fallback, use `<select multiple>` with `size` to set its height
in rows. Tell users they can choose more than one option.

`multiple size="1"` is a multi-select dropdown in Chrome, with a count such as
"2 selected", but a list one row high in Firefox and Safari. `.select` keeps the
browser's own arrow there, since only the browser knows which one it draws.

```html demo
<label class="field">
  <span class="field-label">Topics</span>
  <select class="select" name="topics" multiple size="5" aria-describedby="topics-help">
    <optgroup label="Design">
      <option value="accessibility" selected>Accessibility</option>
      <option value="typography" disabled>Typography (coming soon)</option>
    </optgroup>
    <optgroup label="Development">
      <option value="css" selected>CSS</option>
      <option value="html">HTML</option>
      <option value="testing">Testing</option>
    </optgroup>
  </select>
  <span class="field-help" id="topics-help">You can select more than one topic.</span>
</label>
```

## Class reference

| Class           | Kind        | Description                                   |
| --------------- | ----------- | --------------------------------------------- |
| `.input`        | Component   | Text input.                                   |
| `.textarea`     | Component   | Multi-line text control.                      |
| `.select`       | Component   | Dropdown, native baseline with a CSS chevron. |
| `.check`        | Component   | Styled checkbox.                              |
| `.radio`        | Component   | Styled radio button.                          |
| `.switch`       | Component   | Toggle switch on a `role="switch"` checkbox.  |
| `.range`        | Component   | Native range slider, theme-aware accent.      |
| `.file`         | Component   | Native file input, themed picker button.      |
| `.color`        | Component   | Native color picker in a control-sized box.   |
| `.color-swatch` | Component   | Palette color on a radio, or its trigger.     |
| `.field`        | Composition | Field wrapper, on `<label>` or `<div>`.       |
| `.field-label`  | Composition | Label text, element-agnostic.                 |
| `.field-help`   | Composition | Supporting helper text under a control.       |
| `.field-error`  | Composition | Inline error message, shown while invalid.    |
| `.field-group`  | Composition | `<fieldset>` with a tunable legend gutter.    |
| `.choice`       | Composition | Choice-label layout around an inline control. |
| `.form-actions` | Composition | Role of the `.cluster` row closing a form.    |

`.input` shares the text-control recipe with `.textarea` and `.select`, and
`.select` also has an opt-in enhanced picker. `.field-label` works on a
`<span>`, a detached `<label>` or a `<legend>`. `.choice` wraps a `.check`,
`.radio` or `.switch`, and `.form-actions` works inside or outside the
`<form>`.

## Hooks

Set `--control-default-bg` on a theme or region for an inherited resting field
background shared by `.input`, `.textarea`, `.select` and external widget bridges.
Use `--control-bg` for a local field override; state rules still own readonly,
disabled and validation fills.

Fields rest on the quiet `--border` edge, and on the 3:1 `--border-control`
edge under increased contrast. Set `--control-default-border: var(--border-control)`
for strong identification everywhere, and `--control-border-block-end-color` /
`-width` / `-style` for a different lower edge. Readonly and disabled fields
restore the quiet, solid edge. See [field border recipes](../foundations/theming.md).

`.input`, `.textarea` and `.select` share one hover: the border darkens and the
fill stays. Set `--control-hover-border` to tune that border, and
`--control-hover-bg` to add a hover fill — the cue a field needs when its hover
border is cleared.
Set `--control-shadow` to give `.input`, `.textarea` and `.select` a resting
elevation (unset by default). It inherits, so a theme can set it once on its
root; keyboard focus and an open custom select keep it. Unset, it falls back
to `--shadow-inset`, the recess fields share with the switch, range, progress
and segmented rails ([Elevation](../foundations/tokens.md#elevation)).

Set `--check-radius` to reshape every `.check` inside a theme or region; the
radio keeps its circle.

## Underlined fields

Use an underlined field for inline editing on a settings page or in a property
list. Set the lower-edge style, color and width on a field or a region.

```css
.inline-editor {
  --control-default-bg: transparent;
  --control-default-border: transparent;
  --control-hover-bg: var(--surface-subtle);
  --control-hover-border: transparent;
  --control-border-block-end-color: var(--border-control);
  --control-border-block-end-style: dashed;
  --radius: 0;
}
```

The recipe reaches `.input`, `.textarea`, `.select` and `.join-addon`.
An attached button keeps its own edges. For a date picker, the recipe reaches
the editable `.input`; a combobox with its own painted shell needs a
[theme bridge](combobox.md). Readonly and disabled fields restore a solid edge.

## Notes

- `required` is enough on native inputs. `aria-required="true"` is redundant and not used in these examples.
- `required` is the semantic source of truth. Add `<span class="required-mark" aria-hidden="true">*</span>` inside a label only when a visual required marker is wanted; the framework does not add one automatically.
- `.field` is the canonical field wrapper. It works on `<label>` and `<div>`.
- `.field-label` is element-agnostic. Use it on `<span>` inside a wrapped label, on `<label for="…">` in a detached layout, or on `<legend>` inside a fieldset.
- `.field-group` styles a `<fieldset class="field-group">` as a grouped field container. Its legend gutter is tunable with `--fieldset-legend-padding-inline` (`var(--space-10)`). It carries no sibling margin: space consecutive groups with `.stack` on the form, so the rhythm follows the layout instead of the component.
- `.field-group.flush` drops the frame (unboxed, borderless fieldset) for a group that already sits in a card or a form section; the legend then reads as a plain label above the options, at the size of a `.field` label. It keeps the `<fieldset>` and `<legend>` semantics.
- Use native `<optgroup>` and `disabled` options in `.select` controls when applicable; the customizable picker preserves both as a progressive enhancement.
- `.choice` is the choice-label API. Use `.check` or `.radio` on the nested control. The control goes first, the label group second, so multi-line labels align the control with the first line.
- For a switch, use `class="switch"` and `role="switch"`.
- `.range` skins the native range control (`appearance: none` track, thumb, and focus ring). Add `data-enhance="range"` for the fill share, named `datalist` values, and output sync.
- Group buttons in `class="cluster form-actions"`. A `.stack` on the form spaces the row from the fields. For buttons outside the form, see [Detached actions](detached-actions.md).
- `.join` visually joins adjacent controls into a single unit. Use `.join-addon` for static prefix/suffix content. The container carries `role="group"` and a label only when it holds several controls acting as a set.

## Optional automatic required marks

If a form consistently marks every required field, opt into automatic visual markers in application CSS. Scope the rule to that form so other forms stay explicit, and retain a per-field opt-out:

```css
form[data-required-marks="auto"]
  .field:not([data-required-mark="none"]):has(:required)
  > .field-label::after {
  content: " *";
  color: var(--danger);
}
```

`required` remains the accessible source of truth; this recipe adds only a visual cue. Use `data-required-mark="none"` on a `.field` when a required control should not receive the generated marker.
