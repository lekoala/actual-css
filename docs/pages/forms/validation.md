# Validation

> Inline error feedback that respects assistive technology and form state.

**Related terms:** inline validation, field error, telephone input.

For a server-rendered error, set `aria-invalid="true"` on the control and
put `.field-error` directly inside the same `.field`. Connect the control
to the message by referencing its ID in `aria-describedby`. Use `.field-help`
for guidance that should stay visible after correction.

```html demo
<form>
  <div class="stack">
    <label class="field">
      <span class="field-label">Email</span>
      <input class="input" type="email"
             value="jane@"
             aria-invalid="true"
             aria-describedby="email-error" />
      <span class="field-error" id="email-error">
        Enter a valid email address
      </span>
    </label>

    <label class="field">
      <span class="field-label">Username</span>
      <input class="input" type="text" value="janedoe" aria-describedby="username-help" />
      <span class="field-help" id="username-help">
        Username is available.
      </span>
    </label>
  </div>
</form>
```

## Class reference

| Class               | Kind        | Description                                 |
| ------------------- | ----------- | ------------------------------------------- |
| `.field-error`      | Composition | Canonical inline error message.             |
| `.field-help`       | Composition | Canonical helper text.                      |
| `.field.danger`     | Modifier    | Manual invalid marking on the wrapper.      |
| `.needs-validation` | Modifier    | Enables native validation feedback styles.  |
| `.was-validated`    | Modifier    | Set by the enhancer after a submit attempt. |
| `.status-bar`       | Component   | Optional form-level status element.         |

`.field-error` shows while the field is invalid; `.field-help` carries
supporting copy before and after validation. `.status-bar` shows
`data-validation-message` on an invalid submit.

## Optional JavaScript enhancer

For CSS feedback alone, add `.needs-validation` to the form. Both forms
entrypoints include styles for controls that match `:user-invalid`.

For inline checks on blur and submit, add `data-enhance="validation"` and
load `actual-css/js/validation` or the full runtime. On an invalid submit,
the enhancer blocks submission and focuses the first invalid control.

Leave `novalidate` out of the HTML. The enhancer adds it when it connects,
so native validation still works if JavaScript fails to load. To let users
[save an incomplete draft](detached-actions.md), put `formnovalidate` on
that submit button.

If you cannot edit the form markup, call
`applyEnhancement("validation", "form.needs-validation")` from
`actual-css/js/enhance`.

```html demo
<form class="stack needs-validation" data-enhance="validation" data-validation-message="Please check the highlighted fields.">
  <div class="stack">
    <label class="field">
      <span class="field-label">Password</span>
      <input class="input" type="password" name="password" id="password" required
             minlength="8" maxlength="128"
             aria-describedby="password-error" />
      <span class="field-error" id="password-error">Enter a password.</span>
    </label>

    <label class="field">
      <span class="field-label">Confirm password</span>
      <input class="input" type="password" name="confirm" required
             data-validation-rules="same #password"
             aria-describedby="confirm-error" />
      <span class="field-error" id="confirm-error" role="alert">Passwords must match.</span>
    </label>
  </div>

  <div class="cluster form-actions">
    <button class="btn primary" type="submit">Submit</button>
    <button class="btn neutral outline" type="reset">Reset</button>
  </div>
</form>
```

On blur, the enhancer sets `aria-invalid="true"` on the invalid field so visual and assistive-tech state move together. On submit, it adds `.was-validated` to the form and marks every invalid field. When the form is invalid it prevents submission, focuses the first invalid field, and dispatches a bubbling `actual:invalid` event with `{ form, firstInvalid, message }`. On reset, it clears validation state and generated or server error text, while preserving any author-provided fallback message.

### Inline error messages

Leave an associated error container empty to use the browser's
`validationMessage` for native constraints like `required` and `type="email"`.

```html
<label class="field">
  <span class="field-label">Email</span>
  <input class="input" type="email" name="email" required aria-describedby="email-error">
  <span class="field-error" id="email-error"></span>
</label>
```

An active server error takes precedence over author-provided text, which
takes precedence over native browser text. The enhancer only uses an
existing container linked through `aria-describedby`, marked with
`.field-error` or `data-field-error`. Provide explicit text for custom
rules; rule names are not messages.

If the server renders `aria-invalid="true"`, the linked text is treated as
a server error, not as a reusable fallback. Editing the field clears that
server error and lets native or custom validation take over.

A component that owns `setCustomValidity()`, such as a date picker, keeps its
error and message. The enhancer does not clear it. An empty error container
displays that message; author-provided text still takes precedence. Resetting
the form or hiding the field with `data-visible-when` clears the feedback
without clearing that error; if it remains, the next submission shows it again.

### Form-level status

The status bar (`actual-css/js/status`) auto-wires to that event: import it and add one status element, and the form's `data-validation-message` appears automatically on invalid submit — no manual listener.

```html demo
<form class="needs-validation" data-enhance="validation" data-validation-message="Please check the highlighted fields.">
  <div class="stack">
    <label class="field">
      <span class="field-label">Email</span>
      <input class="input" type="email" name="email" required
             aria-describedby="demo-email-error" />
      <span class="field-error" id="demo-email-error" role="alert">
        Enter a valid email.
      </span>
    </label>

    <label class="field">
      <span class="field-label">Quantity</span>
      <input class="input" name="quantity" inputmode="numeric" required
             data-validation-rules="digits"
             aria-describedby="demo-quantity-error" />
      <span class="field-error" id="demo-quantity-error" role="alert">
        Use digits only.
      </span>
    </label>

    <div class="field">
      <label class="choice">
        <input class="check" type="checkbox" name="terms" required
               aria-describedby="demo-terms-error" />
        <span>
          <span class="field-label">Accept the terms</span>
        </span>
      </label>
      <span class="field-error" id="demo-terms-error" role="alert">
        Required before continuing.
      </span>
    </div>

    <div class="field">
      <label class="choice">
        <input class="switch" type="checkbox" role="switch" name="confirm" required
               aria-describedby="demo-confirm-error" />
        <span>
          <span class="field-label">Confirm setup</span>
        </span>
      </label>
      <span class="field-error" id="demo-confirm-error" role="alert">
        Switch this on to submit.
      </span>
    </div>
    <div class="cluster form-actions">
      <button class="btn primary" type="submit">Submit</button>
      <button class="btn neutral outline" type="reset">Reset</button>
    </div>
  </div>
</form>

<div class="status-bar" data-status role="status" aria-live="polite" aria-atomic="true"></div>
```

If you prefer to handle the summary yourself, listen for `actual:invalid` instead of importing the status module:

```js
document.addEventListener("actual:invalid", (event) => {
  const { firstInvalid, message } = event.detail;
  // e.g. scroll to firstInvalid, or route message to your own surface
});
```

### Built-in custom rules

Custom rules live in `data-validation-rules` as a comma-separated list; each rule may take space-separated options. The enhancer registers a few defaults:

- `same <selector>` — Value must equal the value of the element matched by `<selector>` (scoped to the field's form).
- `number` — Value is empty or a valid `Number`.
- `digits` — Value is empty or ASCII digits only.
- `alnum` — Value is empty or letters and digits only.
- `starts-with <token>…` — Value must begin with one of the literal tokens (`starts-with INV- CR-`). The value is trimmed before comparison; the match is case-sensitive.
- `ends-with <token>…` — Value must end with one of the literal tokens (`ends-with .pdf .csv`). Trimmed, case-sensitive.
- `date [format]` — Validates a calendar date. Pass the format shown to the user, for example `date dd/mm/yyyy`, to enforce the order, separator and digit count. Supported formats are `yyyy-mm-dd`, `dd/mm/yyyy`, `mm/dd/yyyy`, `dd.mm.yyyy`, `mm.dd.yyyy`, `dd-mm-yyyy` and `mm-dd-yyyy`. With no format, the rule accepts any of these shapes, including one-digit days and months in year-last dates.
- `tel-prefix <prefix>…` — A local number (its digits, with the usual separators `space ( ) . / -` ignored) passes; an explicit international number is normalized (`00` to `+`) and must match one of the literal prefixes (`tel-prefix +32`, `tel-prefix +32 +33 +352`). A value that is not dialing digits fails. With no prefix, only local input passes. The entered value is never modified.

`starts-with` and `ends-with` options are literal tokens: no quoting, no escaping, and a token cannot contain whitespace. Without a token they fail rather than passing silently. `tel-prefix` without a prefix is instead a deliberate local-only policy.

The enhancer skips every rule in `data-validation-rules` for empty or
whitespace-only values. Use `required` for missing values. If spaces alone
are invalid, check for them separately in application and server code.

Editing the field referenced by `same` rechecks a dependent field when it
has a value, is already invalid, or the form has been validated. An empty,
untouched confirmation stays quiet, and editing the source never clears a
server error on the dependent field.

```html demo
<form class="needs-validation stack" data-enhance="validation">
  <label class="field">
    <span class="field-label">Invoice reference</span>
    <input class="input" name="reference"
           data-validation-rules="starts-with INV- CR-"
           aria-describedby="reference-help reference-error"
           required />
    <span class="field-help" id="reference-help">Start with INV- or CR-.</span>
    <span class="field-error" id="reference-error">Use an INV- or CR- reference.</span>
  </label>

  <label class="field">
    <span class="field-label">Attachment filename</span>
    <input class="input" name="attachment"
           data-validation-rules="ends-with .pdf .csv"
           aria-describedby="attachment-help attachment-error"
           required />
    <span class="field-help" id="attachment-help">A .pdf or .csv filename.</span>
    <span class="field-error" id="attachment-error">Choose a .pdf or .csv file.</span>
  </label>

  <div class="cluster form-actions">
    <button class="btn primary" type="submit">Submit</button>
    <button class="btn neutral outline" type="reset">Reset</button>
  </div>
</form>
```

More specific telephone policies — determining the actual region, validating number semantics, or producing E.164 — belong in application or server code, registered through `FormValidator.registerRule()`.

The `date` rule pairs naturally with `data-mask` — the mask structures input, the rule validates meaning. Same rule, different formats:

```html demo
<form class="stack needs-validation" data-enhance="validation">
  <label class="field">
    <span class="field-label">Date (ISO)</span>
    <input class="input" name="date-iso"
           data-mask="9999-99-99"
           data-validation-rules="date yyyy-mm-dd"
           inputmode="numeric"
           autocomplete="off"
           placeholder="yyyy-mm-dd"
           aria-describedby="date-iso-help date-iso-error"
           required />
    <span class="field-help" id="date-iso-help">
      yyyy-mm-dd format.
    </span>
    <span class="field-error" id="date-iso-error">
      Enter a valid date.
    </span>
  </label>

  <label class="field">
    <span class="field-label">Date (European)</span>
    <input class="input" name="date-eu"
           data-mask="99/99/9999"
           data-validation-rules="date dd/mm/yyyy"
           inputmode="numeric"
           autocomplete="off"
           placeholder="dd/mm/yyyy"
           aria-describedby="date-eu-help date-eu-error"
           required />
    <span class="field-help" id="date-eu-help">
      dd/mm/yyyy format.
    </span>
    <span class="field-error" id="date-eu-error">
      Enter a valid date.
    </span>
  </label>

  <div class="cluster form-actions">
    <button class="btn primary" type="submit">Submit</button>
    <button class="btn neutral outline" type="reset">Reset</button>
  </div>
</form>
```

Register a rule with `FormValidator.registerRule(name, (value, el, ...opts) => boolean)`.
For example, `data-validation-rules="date yyyy-mm-dd, min-year 2000"` lets
the built-in rule check the calendar date and adds a minimum year.

```js
import { FormValidator } from "actual-css/js/validation";

FormValidator.registerRule("min-year", (value, el, year) => {
  return Number(value.trim().slice(0, 4)) >= Number(year);
});
```

### Server and AJAX validation

The enhancer never makes network calls. A server that answers with HTML can re-render the form with its errors through [Ajax submission](ajax.md#confirm-show-errors-recover). A server that answers with data maps its errors back onto fields through the public API:

```js
import { FormValidator } from "actual-css/js/validation";

// server responded with field errors
FormValidator.setErrors(form, { email: "Already taken" });

// clear a single field once fixed
FormValidator.clearFieldError(form.elements.email);
```

`setErrors` resolves each name to a field, sets `aria-invalid`, the field's `.field-error` text, and `setCustomValidity` so the next submit stays blocked until corrected.

### State coverage

Invalid visuals converge across the three ways a field can be flagged:
`aria-invalid="true"`, `.needs-validation.was-validated :invalid`, and
`:user-invalid`. Each sets the danger border, and a checked or indeterminate
`.check`, `.radio`, or `.switch` also flips its fill to danger so border and
fill signal together. Choice cards surface the same invalid state on the card
border. The exact selector coverage is asserted by `tests/validation.test.js`.
