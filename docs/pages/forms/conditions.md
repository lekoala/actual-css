# Conditional fields

> Show a part of a form when another field has a given value, and leave it out of the submission otherwise.

**Related terms:** conditional form, dependent fields, show if, hide field, display logic, toggle fieldset.

```html demo
<form class="stack" data-enhance="validation">
  <label class="field">
    <span class="field-label">Account type</span>
    <select class="select" name="account_type">
      <option value="personal">Personal</option>
      <option value="company">Company</option>
    </select>
  </label>
  <label class="field" data-visible-when="field: 'account_type', eq: 'company'" hidden>
    <span class="field-label">VAT number</span>
    <input class="input" name="vat" required aria-describedby="vat-error" />
    <span class="field-error" id="vat-error" role="alert">Enter the VAT number.</span>
  </label>
  <div class="cluster form-actions">
    <button class="btn primary" type="submit">Save</button>
  </div>
</form>
```

## Usage

Put `data-visible-when` on any element inside the form: a field, a `fieldset`, a
plain `div`. `field` is the `name` of a control of the same form, taken as is,
so `registration[type]` works.

| Operator | Shows the part when                |
| -------- | ---------------------------------- |
| `eq`     | the value is the given one         |
| `neq`    | the value is any other, or missing |
| `filled` | `true`: not empty; `false`: empty  |

- With several operators, all must hold.
- For a checkbox group or a multiple select, `eq` tests whether the value is
  among the selected ones.
- `filled: true` fits a single checkbox: an unchecked one is empty.
- The attribute also accepts strict JSON, easier to generate from a server:
  `data-visible-when='{"field":"account_type","eq":"company"}'`.

## Hidden parts

The controls of a hidden part are disabled, so they are neither submitted nor
validated: a `required` field in it applies only while it is shown. They also
return to their HTML default value, so what the user typed is lost.

A control you disabled yourself stays disabled when its part is shown.

Parts can be nested, and a condition can read a field of another part. A field
in a hidden part counts as empty. Conditions that depend on each other are not
supported and warn in the console.

The conditions follow `input`, `change` and `reset`. After setting a value from
code, dispatch `change` on the control. The form dispatches
`actual:visible-change` with `{ form }` after controls were enabled or
disabled.

## Limits

The module expects the structure of the form to be stable. Inserted fields and
replaced forms are picked up, but moving a field in or out of a part, removing
the field a condition reads, or editing `data-visible-when` afterwards is not
supported. Render the form again instead.

A control placed in a conditional part must belong to the form that contains
the part. Do not point its `form` attribute at another form: later visibility
changes do not synchronize that other form.

## First render

Render `hidden` on a part whose condition does not hold yet, so it does not
flash before the script runs. The module removes it when needed; do not render
`disabled` too, which would count as your own.

Without JavaScript, a part rendered `hidden` stays out of reach, and a
`required` field in it blocks the submission. If the form must work without
JavaScript, leave out both `hidden` and `required`, and check the value on the
server. The server has to check it in any case.

## Import

The module is part of the full runtime and importable on its own as
`actual-css/js/conditions`. With [Unsaved Changes](unsaved-changes.md), import
it first, so the baseline leaves out the hidden parts:

```js
import "actual-css/js/conditions";
import "actual-css/js/dirty";
```
