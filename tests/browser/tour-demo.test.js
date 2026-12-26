/*
 * The tour recipe (demo/templates/tour.html) in Chromium: application code over
 * .modal and the dialog runtime. It guards the recipe on the paths a page would
 * notice: where the panel and the light land, where focus goes when a button
 * leaves, and what happens to a step whose target is missing or disappears.
 */
import { expect, test } from "bun:test";
import {
  browserAvailable,
  clickSelector,
  fixtureUrl,
  pressKey,
  setViewport,
  waitForBrowser,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) =>
  baseTest(
    name,
    () => withBrowserPage(fixtureUrl("demo/templates/tour.html"), run, { sourceCss: true }),
    60_000,
  );

/* Shown: the title is there, and the panel and the light have arrived. */
const waitForStep = (view, title) =>
  waitForBrowser(
    view,
    `document.querySelector("#tour").open &&
     document.querySelector("[data-tour-step]:not([hidden]) h2").textContent === ${JSON.stringify(title)} &&
     [document.querySelector("#tour"), document.querySelector(".tour-spotlight")]
       .every((element) => element.getAnimations().length === 0)`,
  );

const waitForResult = (view, text) =>
  waitForBrowser(view, `document.querySelector("#tour-result").textContent === "${text}"`);

const count = (view) => view.evaluate(`document.querySelector("[data-tour-count]").textContent`);
const focused = (view) => view.evaluate(`document.activeElement.textContent.trim()`);

async function start(view, width = 1280) {
  await setViewport(view, { width, height: 800 });
  await clickSelector(view, "#start-tour");
  await waitForStep(view, "Welcome to Atelier");
}

async function next(view, title) {
  await pressKey(view, "Enter");
  await waitForStep(view, title);
}

it("walks every step from the keyboard, then returns focus and reports the end", async (view) => {
  await start(view);
  expect(await focused(view)).toBe("Next");
  expect(await count(view)).toBe("Step 1 of 5");
  await next(view, "Find a project");
  await next(view, "Move around");
  await next(view, "Take it with you");
  await next(view, "Start your first project");
  // Next has left with the last step.
  expect(await focused(view)).toBe("Done");
  await pressKey(view, "Enter");
  await waitForResult(view, "Tour finished");
  expect(await view.evaluate(`document.activeElement.id`)).toBe("start-tour");

  // A new start is a new tour: the first step, and Escape is not an end.
  await clickSelector(view, "#start-tour");
  await waitForStep(view, "Welcome to Atelier");
  await pressKey(view, "Escape");
  await waitForResult(view, "Tour skipped");
});

it("lights the target and keeps the panel beside it, on screen", async (view) => {
  await start(view);
  await next(view, "Find a project");
  await next(view, "Move around");
  await next(view, "Take it with you");
  const seen = await view.evaluate(`(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const [target, light, panel] = ["#export", ".tour-spotlight", "#tour"].map(box);
    return {
      lit: light.left < target.left && light.right > target.right &&
        light.top < target.top && light.bottom > target.bottom,
      apart: panel.top >= light.bottom || panel.bottom <= light.top,
      onScreen: panel.left >= 0 && panel.right <= innerWidth && panel.top >= 0 && panel.bottom <= innerHeight,
    };
  })()`);
  expect(seen).toEqual({ lit: true, apart: true, onScreen: true });
});

it("skips a step whose target is hidden, in both directions", async (view) => {
  await start(view, 390);
  expect(await count(view)).toBe("Step 1 of 4");
  await next(view, "Find a project");
  await next(view, "Take it with you");
  await clickSelector(view, '[data-tour-move="-1"]');
  await waitForStep(view, "Find a project");
});

it("moves on when the target disappears, and follows one that is replaced", async (view) => {
  await start(view);
  await next(view, "Find a project");
  await view.evaluate(`(() => {
    const search = document.querySelector("#page-search");
    search.replaceWith(search.cloneNode());
  })()`);
  await waitForBrowser(
    view,
    `document.querySelector("#page-search").matches("[data-tour-target]")`,
  );
  await next(view, "Move around");
  await view.evaluate(`document.querySelector("#page-nav").remove()`);
  await waitForStep(view, "Take it with you");
  expect(await count(view)).toBe("Step 3 of 4");
});
