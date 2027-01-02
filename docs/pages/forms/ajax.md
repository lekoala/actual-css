# Ajax submission

> Submit a form with `fetch` and show the server's HTML answer in place.

**Related terms:** ajax form, async submit, fetch form, submit without reload, remote form.

## Usage

Opt in with `data-enhance="ajax"` on a form whose `action` and `method` work
without JavaScript. With `data-ajax-target`, the HTML answer replaces the
target's content.

```html
<form class="stack" action="/contact" method="post"
      data-enhance="validation ajax" data-ajax-target="#contact-feedback">
  <label class="field">
    <span class="field-label">Email</span>
    <input class="input" type="email" name="email" required />
  </label>
  <div class="cluster form-actions">
    <button class="btn primary" type="submit">Send</button>
  </div>
</form>
<div id="contact-feedback" role="status"></div>
```

The request carries what a native submission would: the submitter's name and
value, its `formaction`, `formmethod` and `formenctype`, files as multipart or
by name when URL-encoded, and `GET` data as the query string. It sends
`X-Requested-With: XMLHttpRequest`; the server may use that marker, but does
not need to answer differently.

The browser keeps the submissions the module cannot reproduce:
`method="dialog"`, `enctype="text/plain"`, a `target`, `formtarget` or
`<base target>` other than `_self`, and an `action` on another origin.
`form.submit()` bypasses the module too; use `form.requestSubmit()`.

## Request state

From acceptance until its answer finishes or the submission is canceled, the
form and its submitter carry `aria-busy="true"`, which picks up the
[busy button](../components/button.md) styles. Add a `.spinner` inside the
button for a visible indicator, or as the
form's last child for a [busy overlay](../components/spinner.md#busy-state)
that fades in only when the request is slow; give the element
`aria-busy="false"` so the spinner stays hidden at rest, the module restores it
after each request.

Submissions from different forms that select the same `data-ajax-target`
element are sent one after another, in submission order. Each request captures
its URL and fields when it is submitted, so an answer that re-renders the
target does not cancel it. Removing the form for another reason cancels a
waiting submission or aborts a running request. A repeated submission of the
same form is ignored until its answer arrives, with or without a target. A
submission left to the browser, such as a dialog's cancel button, always goes
through.

A waiting request keeps the hidden fields of its submission time. When an
earlier answer rotates a CSRF token or a version field, the server can reject
that stale request; answer `422` with the re-rendered form so the user can send
it again. If that earlier answer re-renders the waiting form, the replacement
does not carry its busy state and can be submitted again; the server must stay
protected against such duplicates.

To cancel a submission, call `preventDefault()` on its `submit` event from a
listener on the form. The `validation` enhancer does so for an invalid form.

## Responses

The target is updated when the response is `text/html` with a 2xx or `422`
status, the usual status for server-rendered errors. Any other answer leaves
it alone. The answer is read as UTF-8. When the target has an `id` and the
answer contains an element with the same `id`, only that element's content is
used: a server can render one full page for every outcome instead of branching
on `X-Requested-With`. Without a match, a fragment is used as received; from a
full page, only the body content is used and the head is ignored. The target
may contain the form: a server that re-renders the whole form with its errors
replaces it, and the new form is enhanced again. A CSRF token in a hidden
field is sent like any other field; when the server issues a new token per
submission, re-render the form with the answer so a later submission uses it.
A request already waiting keeps the token it captured.

For post/redirect/get, `fetch` follows a plain redirect once. When the final
answer is 2xx HTML and contains the target's `id`, the module extracts it and
stays in place, so the destination is not loaded again. Without that match it
navigates to the final URL, at the cost of loading the destination twice.

When success should navigate instead of updating the target, answer the ajax
request with a 2xx status and an `Actual-Location: /next-page` header. The
module follows it with `location.assign()` without downloading the destination
first; the header is ignored on a non-2xx answer. Since the request carries
`X-Requested-With`, one server middleware or helper can turn its redirect
responses into `Actual-Location` answers and leave controllers unchanged.
Convert only redirects that confirm the save: turning another redirect into a
successful answer reports success and discards drafts before navigation.
Copying `Location` preserves its meaning: a relative header resolves against
the response URL, which normally is the submission URL. An absolute `http` or
`https` URL may point to another origin; in a web page, other schemes are
rejected as ajax errors. A submission still waiting when the page navigates is
not guaranteed to be sent.

When the update removes the focused element, such as the submit button of a
re-rendered form, focus moves to the answer's first `aria-invalid="true"`
field, or else to an element marked `autofocus`, or else to the target if it
has a `tabindex`. Focus outside the target is left alone.

A response reaches `actual:ajax-response` with
`{ form, submitter, response, target }`, after the target update or before a
redirect navigates; check `response.ok`. `target` is the element selected by
`data-ajax-target`, or `null` without one. It remains the updated element even
when the update removed the form inside it. A network failure reaches
`actual:ajax-error` with `{ form, submitter, error, target }`, and
`actual:ajax-start` marks an accepted submission with
`{ form, submitter, target }`: a targeted submission can still be waiting
behind an earlier request. The events bubble from the form, or from the
document when the update replaced it; listen on the document. None of them can
be canceled.

```js
document.addEventListener("actual:ajax-response", ({ detail }) => {
  if (detail.response.ok) detail.form.reset();
});
```

## Close a dialog on success

**Related terms:** close modal after save, close drawer on submit, bottom sheet
form.

Add `data-ajax-close` to a form inside a dialog, drawer, or bottom sheet. A
2xx answer closes the dialog that was open around the form at submission time,
after the target and same-answer region updates; a `422` or another non-2xx
status, or a network failure, leaves it open. A cancel button with
`formmethod="dialog"` keeps its native behavior.

```html
<dialog class="modal" id="edit-contact">
  <form class="stack" action="/contact" method="post"
        data-enhance="validation ajax" data-ajax-close>
    <!-- fields -->
    <div class="cluster form-actions">
      <button class="btn" type="submit" formmethod="dialog">Cancel</button>
      <button class="btn primary" type="submit">Save</button>
    </div>
  </form>
</dialog>
```

## Refresh other regions

**Related terms:** refresh a list after save, update another zone, partial
page refresh, follow-up fragments.

`data-ajax-refresh` selects regions to update after a 2xx answer handled in
the page. A region whose `id` is present in that answer is replaced from it
without another request. Otherwise `data-ajax-refresh-src` provides a fallback
URL; a region with neither stays as it is.

```html
<form class="stack" action="/appointments" method="post"
      data-enhance="validation ajax" data-ajax-refresh="#appointments, #customer-summary">
  <!-- fields -->
</form>

<section id="appointments">
  <!-- current appointments, also present in the save response -->
</section>
<aside id="customer-summary" data-ajax-refresh-src="/customers/42/summary">
  <!-- current summary -->
</aside>
```

A fallback region is fetched with `GET`, `Accept: text/html` and
`X-Requested-With: XMLHttpRequest`. A 2xx HTML answer replaces its content;
anything else leaves the current content in place. The region carries
`aria-busy="true"` while its refresh runs, an authored `aria-busy="false"` is
restored, and a newer refresh aborts the previous one. The form does not wait
for fallback regions: its busy state ends with the submission, and
`actual:ajax-response` fires without waiting for their requests. Inserted
enhancement markup connects as usual. When focus disappears with the replaced
content, an invalid or autofocused element in the answer receives it; otherwise
the region itself receives focus with `tabindex="-1"` until focus leaves it.

## Confirm, show errors, recover

**Related terms:** inline loading, submit feedback, success message, server
errors, retry.

The target wraps the form, so the server answers every outcome it handles with
HTML. A failure region sits outside the target and exists before it is filled,
so assistive technology announces it.

```html
<div id="contact">
  <form class="stack" id="contact-form" action="/contact" method="post"
        data-enhance="validation ajax" data-ajax-target="#contact">
    <label class="field">
      <span class="field-label">Email</span>
      <input class="input" type="email" name="email" required
             aria-describedby="contact-email-error" />
      <span class="field-error" id="contact-email-error"></span>
    </label>
    <div class="cluster form-actions">
      <button class="btn primary" type="submit" aria-busy="false">
        Send <span class="spinner" aria-hidden="true"></span>
      </button>
    </div>
  </form>
</div>
<div id="contact-failure" role="alert"></div>
```

- **Sending:** the button shows its spinner and further clicks are ignored;
  submissions from other forms targeting the region wait in target order.
  `aria-busy="false"` keeps the spinner hidden at rest.
- **Sent:** answer `200` with the confirmation. Mark it `autofocus` with
  `tabindex="-1"`, so focus lands on it and it is read:
  `<div class="alert success" tabindex="-1" autofocus>Message sent.</div>`.
- **Rejected:** answer `422` with the same form, the field marked
  `aria-invalid="true"` and its `.field-error` filled. Focus lands on that
  field, which reads its error. Keep the values the user typed.
- **Failed:** a network error or another status leaves the form as it was.
  The application fills the failure region:

```js
const failure = document.getElementById("contact-failure");
const mine = (form) => form.id === "contact-form";
const show = (text) => {
  failure.innerHTML = text ? `<p class="alert danger">${text}</p>` : "";
};

document.addEventListener("actual:ajax-start", ({ detail }) => {
  if (mine(detail.form)) show("");
});
document.addEventListener("actual:ajax-response", ({ detail }) => {
  const { response } = detail;
  if (mine(detail.form) && !response.ok && response.status !== 422) {
    show("The message could not be sent. Try again.");
  }
});
document.addEventListener("actual:ajax-error", ({ detail }) => {
  if (mine(detail.form)) show("No connection. Your message is kept; try again.");
});
```

## Keep a draft

**Related terms:** unsent message, lost comment, autosave draft, restore input,
keep typed text.

`data-draft` keeps what a user typed in a field until the server takes it, so
leaving the page or a rejected submission loses nothing. The key names the
conversation, not the page: field ids repeat from one thread to the next.

```html
<div id="reply">
  <form class="stack" action="/threads/42/comments" method="post"
        data-enhance="validation ajax" data-ajax-target="#reply">
    <label class="field">
      <span class="field-label">Comment</span>
      <textarea class="textarea" name="body" required
                data-draft="comment:thread-42"></textarea>
    </label>
    <div class="cluster form-actions">
      <button class="btn primary" type="submit">Send</button>
    </div>
  </form>
</div>
```

- Each edit stores the value in `sessionStorage`, so the draft lasts as long
  as the tab, through navigations and reloads.
- A 2xx answer means saved and discards the drafts that were sent; an edit
  made during the request stays. Any other answer or a network failure keeps
  them. Disabled and unnamed fields keep their drafts, as do fields whose
  name and value were removed or replaced by a `formdata` listener.
- `data-draft-keep` on a submit button keeps the drafts after its 2xx answer
  too, for a preview or a recalculation that saves nothing. The answer may
  re-render the form with the submitted text:

  ```html
  <button class="btn" type="submit" name="action" value="preview" data-draft-keep>Preview</button>
  <button class="btn primary" type="submit" name="action" value="send">Send</button>
  ```

- A `422` answer can return the submitted text or an initially empty field.
  The latest draft appears beside the server error, including edits made
  during the request. Without JavaScript the server must refill the field.
- A submission left to the browser discards the drafts, since the server
  answers it as it would without JavaScript, `data-draft-keep` included. A
  `method="dialog"` submission keeps them.
- A draft returns to a field rendered with the value it started from or the
  last value a 2xx answer saved. Any other value, such as a message edited
  elsewhere, drops it. Typing one of those values back, or resetting the
  form, removes it too.
- A disabled field is not part of the form, so no draft is written back into
  it. The stored draft remains available to a later rendering where the field
  is active. `hidden` alone does not disable form participation: an active
  field in a hidden tab panel can receive its draft, while `conditions`
  disables the conditional controls it removes from the form.
- One key belongs to one field: two fields with the same key overwrite each
  other's draft.
- It applies to a `textarea`, including one behind a
  [rich-text editor](rich-text.md), and to `text`, `search`, `email`, `url`
  and `tel` inputs. Outside a `data-enhance="ajax"` form it warns and does
  nothing.
- Drafts stay in the tab after sign-out. On a shared device, clear the
  `actual-css:draft:` keys of `sessionStorage` when the user signs out.

A restored field receives `change`, then `actual:draft-restore` with
`{ field, key }`. It counts as unsaved for
[Unsaved Changes](unsaved-changes.md) when `dirty` loads with `ajax`, in the
full bundle or the same module graph; a `dirty` module loaded later on its
own, such as through a separate manifest entry, takes the restored draft as
its baseline.

```js
document.addEventListener("actual:draft-restore", () => {
  document.dispatchEvent(
    new CustomEvent("actual:status", { detail: { message: "Draft restored." } }),
  );
});
```

## With unsaved changes

The module never clears unsaved-change state itself. With
[Unsaved Changes](unsaved-changes.md), capture the form when its submission is
accepted and clear that snapshot when it answers:

```js
import { FormDirty } from "actual-css/js/dirty";

const sent = new WeakMap();
document.addEventListener("actual:ajax-start", ({ detail }) => {
  sent.set(detail.form, FormDirty.capture(detail.form));
});
document.addEventListener("actual:ajax-response", ({ detail }) => {
  if (detail.response.ok) FormDirty.markClean(detail.form, sent.get(detail.form));
});
```

Edits made while a request runs or waits stay dirty.

## Beyond one form

The module answers one submission with one target and simple region refreshes.
Navigation history, DOM morphing and coordinated application state belong to a
dedicated library.
