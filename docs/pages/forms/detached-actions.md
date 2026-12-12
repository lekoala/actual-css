# Detached actions

> Submit a form from a separate footer by setting the button’s `form` attribute to the form’s ID.

The simplest case stays inside the form.

```html
<form class="stack">
  <div class="stack">
    <!-- fields -->
  </div>

  <div class="cluster form-actions">
    <button type="button" class="btn outline">Cancel</button>
    <button type="submit" class="btn primary">Save changes</button>
  </div>
</form>
```

In a sticky footer, dialog, or card, put `form` on each detached submit or
reset button. Buttons do not inherit the association from the footer.

```html
<div class="stack">
  <form id="profile-form">
    <div class="stack">
      <!-- long form fields -->
    </div>
  </form>

  <footer class="cluster form-actions">
    <button type="button" class="btn outline">Cancel</button>
    <button type="submit" class="btn primary" form="profile-form">
      Save changes
    </button>
  </footer>
</div>
```

The wrapper that holds the form and its detached actions owns the distance
between them: give it `.stack`.

Use `formaction` to send a draft to a different endpoint. Add `formnovalidate`
to the draft button if users can save incomplete work. Publish still uses the
form’s action and [validation](validation.md).

```html
<div class="stack">
  <form id="article-form"
        action="/articles/publish"
        method="post">
    <!-- fields -->
  </form>

  <div class="cluster form-actions">
    <button type="submit"
            class="btn outline"
            form="article-form"
            formaction="/articles/draft" formnovalidate>
      Save draft
    </button>
    <button type="submit"
            class="btn primary"
            form="article-form">
      Publish
    </button>
  </div>
</div>
```
