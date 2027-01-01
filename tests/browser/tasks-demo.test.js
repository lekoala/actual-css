import { expect, test } from "bun:test";
import { browserAvailable, fixtureUrl, withBrowserPage } from "../../scripts/utils/browser.js";

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) =>
  baseTest(
    name,
    () =>
      withBrowserPage(fixtureUrl("demo/templates/tasks.html"), run, {
        sourceCss: true,
      }),
    60_000,
  );

it("keeps the divided panes together without collapsing the activity rhythm", async (view) => {
  const state = await view.evaluate(`(() => {
    const panes = document.querySelector(".task-panes");
    const log = document.querySelector('[role="log"]');
    const event = [...log.children].find((el) => el.classList.contains("chat-event"));
    const next = event.nextElementSibling;
    return {
      panes: parseFloat(getComputedStyle(panes).gap),
      log: parseFloat(getComputedStyle(log).gap),
      eventGap: next.getBoundingClientRect().top - event.getBoundingClientRect().bottom,
    };
  })()`);
  expect(state.panes).toBe(0);
  expect(state.log).toBeGreaterThan(0);
  expect(state.eventGap).toBeCloseTo(state.log, 1);
});
