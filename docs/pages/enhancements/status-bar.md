# Status bar

> Singleton floating area for short, non-critical, transient feedback.

`status-bar` is for transient feedback, not persistent application status. For
persistent status, metrics, or operational state, compose regular content
primitives such as cards, badges, and clusters.

A status bar is a single live region, not a stacked toaster. New messages
replace the previous one. Keep one element in the HTML, styled with
`.status-bar` and carrying the `[data-status][role="status"]` contract that the
runtime targets, empty or holding a [message from the
server](#message-from-the-server).

- JavaScript writes the text content and toggles `.is-open`, the state class the CSS animates. The element is never hidden, so it stays available as a live region.
- Use it for transient status (`Saved.`, `Reconnected.`, `Copied.`). Critical, persistent, or actionable information belongs in `.alert`, inline messages, or dialogs.
- Intents: `danger`, `success`, `warning`, `neutral`. The default (no intent) is a neutral dark pill.
- On mobile, the runtime keeps the bar above the software keyboard by tracking `visualViewport` while a message is showing.
- A [sticky form-actions](../forms/sticky-actions.md) bar docked to the bottom edge lifts the bar above it, so an invalid-submit message never covers the submit button.
- A message from an open modal dialog temporarily moves the bar inside that
  dialog so it remains visible and announced. The bar returns after its exit.

`clear()` closes the bar, then removes its text and intent after the exit
transition. The outgoing message remains readable in the DOM until then.
A new message replaces it safely, even during exit. Passing an empty message
also clears the bar.

The runtime auto-wires the status bar to Actual's form validation: a form that
fails to submit shows its `data-validation-message` in the status bar with the
`danger` intent. No target in the DOM means the call is a no-op, so the markup
stays optional.

```html demo
<form class="stack needs-validation" data-enhance="validation" data-validation-message="Please check the highlighted fields.">
  <label class="field">
    <span class="field-label">Email</span>
    <input class="input" type="email" name="email" required
           aria-describedby="sb-email-error" />
    <span class="field-error" id="sb-email-error" role="alert">Enter a valid email.</span>
  </label>
  <div class="cluster form-actions">
    <button class="btn primary" type="submit">Submit</button>
  </div>
</form>
```

Submitting the empty form blocks submission and shows `data-validation-message`
in the status bar below — no JavaScript required beyond the runtime.

```html demo
<div class="cluster">
  <button class="btn" type="button" commandfor="sb-status" command="--status"
          aria-controls="sb-status"
          data-status-message="Saved." data-status-intent="success">Show success</button>
  <button class="btn" type="button" commandfor="sb-status" command="--status"
          aria-controls="sb-status"
          data-status-message="Could not save." data-status-intent="danger"
          data-status-duration="6000">Show danger</button>
  <button class="btn outline" type="button" commandfor="sb-status" command="--status-clear"
          aria-controls="sb-status">Clear</button>
</div>

<div class="status-bar" data-status id="sb-status" role="status" aria-live="polite" aria-atomic="true"></div>
```

No script required beyond the runtime: `command="--status"` reads its message
from `data-status-message` (plus optional `data-status-intent` /
`data-status-duration`), `command="--status-clear"` empties the bar.
`commandfor` must match the status bar's own `id`.

For dynamic messages — a fetch response, a computed value — dispatch the same
event the commands use under the hood:

```js
document.dispatchEvent(new CustomEvent("actual:status", {
  bubbles: true,
  detail: { message: "Saved.", intent: "success" },
}));
```

Dispatch from the control or region that produced the feedback when it lives
inside a dialog; bubbling lets the runtime infer the active surface:

```js
saveButton.dispatchEvent(new CustomEvent("actual:status", {
  bubbles: true,
  detail: { message: "Saved.", intent: "success" },
}));
```

Code importing `status()` directly passes the same origin as `source`:

```js
status("Saved.", { intent: "success", source: saveButton });
```

Validation and declarative status commands propagate their source
automatically.

## Message from the server

**Related terms:** flash message, session flash, post/redirect/get, confirmation after redirect.

A bar rendered with a message opens on page load, then closes after its
duration. Icons and links in it are kept.

```html
<div class="status-bar success is-open" data-status data-status-intent="success"
     role="status">Changes saved.</div>
```

- `is-open` and the intent class show the message, in its color, without JavaScript. The runtime opens a bar that has text even when they are missing.
- `data-status-intent` lets the runtime remove the intent with its message. An intent written only as a class stays on the bar and tints the messages that follow.
- `data-status-duration`, in milliseconds, replaces the 5-second default for every message of this bar; `false` keeps them until the next one. A duration passed with a message wins.

To show the message of an [ajax answer](../forms/ajax.md), refresh a region
around the bar. A refresh replaces a region's content, not its attributes, so
naming the bar itself would leave its intent behind.

```html
<form action="/profile" method="post" data-enhance="ajax" data-ajax-refresh="#flash">…</form>

<div id="flash">
  <div class="status-bar" data-status role="status"></div>
</div>
```

The bar shows one message at a time. Render errors and multiple messages as an
[alert](../components/alert.md), which stays on the page. Screen readers may not
announce a message that arrives together with its bar, so use the bar only for
confirmations the page also reflects.

## CSS hooks

- `--status-offset` — minimum distance from the bottom edge of the viewport. Raise it to clear a bottom navigation; the software keyboard and docked actions still lift the bar further.
- `--status-bg` — bar background.
- `--status-fg` — bar text color.

Prefer an intent class over setting the colors directly.

```css
@media (width < 48rem) {
  .status-bar { --status-offset: 5rem; }
}
```
