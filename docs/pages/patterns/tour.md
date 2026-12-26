# Tour

Guide a newcomer through a page, one highlighted element at a time, from a recipe you copy into your project.

**Related terms:** product tour, guided tour, onboarding, walkthrough, coach marks, spotlight, feature highlight.

[Open the demo](../../demo/templates/tour.html) ·
[View source](https://github.com/lekoala/actual-css/blob/master/demo/templates/tour.html)

The tour is one dialog. Each step names the element it points at.

```html
<button class="btn" type="button" commandfor="tour" command="show-modal">Start the tour</button>

<dialog class="modal tour" id="tour" aria-label="Product tour" data-tour>
  …
  <section data-tour-step="#search">
    <h2>Find a project</h2>
    <p>Search by name, client or due date.</p>
  </section>
  …
</dialog>
```

Without JavaScript, a browser with invoker commands opens the dialog with every
step listed.

## Usage

Copy the `.tour` rules, the dialog and the first inline script of the demo, and
load `actual-css/js/dialog` or the full runtime. `data-tour` belongs to the
recipe, not to the framework.

- `data-tour-step` takes a selector. The first match on screen is the target, so
  one step can name both the desktop and the mobile version of a control.
- A step whose target is missing or hidden is skipped, and left out of the count.
- An empty `data-tour-step` centers the panel, for a welcome or a closing word.
- Keep it short, and keep a way to start it again: a tour is easy to dismiss and
  hard to find later.
- To point without dimming the page, set `box-shadow: none` on `.tour-spotlight`
  and give its `outline` a color that shows on the page.

## Start it once

When to start and what to remember belong to the application. The dialog's
`close` event covers every way out, and `returnValue` is `"done"` only after the
last step.

```js
const tour = document.querySelector("#tour");

if (!localStorage.getItem("tour")) tour.showModal();

tour.addEventListener("close", () => {
  localStorage.setItem("tour", tour.returnValue || "skipped");
});
```

## How it is built

- One [`.modal`](../components/dialog.md) holds the steps. The page behind it is
  inert, so no menu can open over the tour or move its target away.
- CSS anchor positioning places the panel below the target, else above, else
  beside it. Without support, the panel docks at the bottom of the screen and an
  outline marks the target.
- The spotlight is an element over the target whose shadow dims the rest.

A target inside a closed menu or on another page is out of scope. So is a step
that waits for the user to act on the page: explain that in place, with an
[empty state](empty-state.md) or an [alert](../components/alert.md).
