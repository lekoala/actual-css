import { expect, test } from "bun:test";
import {
  browserAvailable,
  clickSelector,
  fixtureUrl,
  pressKey,
  setViewport,
  tabUntil,
  waitForBrowser,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) =>
  baseTest(
    name,
    () =>
      withBrowserPage(fixtureUrl("demo/templates/filter-popover.html"), run, { sourceCss: true }),
    60_000,
  );

const trigger = (id) => `[popovertarget="${id}"]`;
const query = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
const badge = (id) => query(`${trigger(id)} .badge`);
const results = query("#catalog-count");

async function open(view, id) {
  await clickSelector(view, trigger(id));
  await waitForBrowser(view, `${query(`#${id}`)}.matches(":popover-open")`);
}

it("applies a draft and clears it without changing the applied count until Apply", async (view) => {
  const panel = query("#format");
  const dirty = query("#format [data-dirty]");
  await open(view, "format");
  await clickSelector(view, '#format input[value="online"]');
  expect(await view.evaluate(`${dirty}.textContent`)).toBe("Unapplied changes");
  expect(await view.evaluate(`${badge("format")}.hidden`)).toBe(true);
  expect(await view.evaluate(`${results}.textContent`)).toBe("6 workshops shown.");

  await clickSelector(view, '#format button[type="submit"]');
  await waitForBrowser(view, `!${panel}.matches(":popover-open")`);
  expect(await view.evaluate(`${badge("format")}.textContent`)).toBe("1");
  expect(await view.evaluate(`${results}.textContent`)).toBe("2 workshops shown.");
  expect(await view.evaluate(`document.activeElement === ${query(trigger("format"))}`)).toBe(true);

  await open(view, "format");
  expect(await view.evaluate(`${query('#format input[value="online"]')}.checked`)).toBe(true);
  await clickSelector(view, '#format button[type="reset"]');
  expect(await view.evaluate(`${query('#format input[value="online"]')}.checked`)).toBe(false);
  expect(await view.evaluate(`${dirty}.textContent`)).toBe("Unapplied changes");
  expect(await view.evaluate(`${badge("format")}.textContent`)).toBe("1");

  await clickSelector(view, '#format button[type="submit"]');
  await waitForBrowser(view, `!${panel}.matches(":popover-open")`);
  expect(await view.evaluate(`${badge("format")}.hidden`)).toBe(true);
  expect(await view.evaluate(`${results}.textContent`)).toBe("6 workshops shown.");
});

it("leaves applied criteria unchanged when a draft is dismissed", async (view) => {
  await open(view, "availability");
  await clickSelector(view, '#availability input[value="week"]');
  await pressKey(view, "Escape");
  await waitForBrowser(view, `!${query("#availability")}.matches(":popover-open")`);
  await open(view, "availability");
  expect(await view.evaluate(`${query('#availability input[value="anytime"]')}.checked`)).toBe(
    true,
  );
  expect(await view.evaluate(`${query("#availability [data-dirty]")}.textContent`)).toBe("");
  expect(await view.evaluate(`${results}.textContent`)).toBe("6 workshops shown.");
});

it("opens from the keyboard and returns focus on Escape", async (view) => {
  const invoker = query(trigger("format"));
  const panel = query("#format");
  expect(await tabUntil(view, `document.activeElement === ${invoker}`)).toBe(true);
  await pressKey(view, "Enter");
  await waitForBrowser(view, `${panel}.matches(":popover-open")`);
  await pressKey(view, "Tab");
  expect(await view.evaluate(`${panel}.contains(document.activeElement)`)).toBe(true);
  await pressKey(view, "Escape");
  await waitForBrowser(view, `!${panel}.matches(":popover-open")`);
  expect(await view.evaluate(`document.activeElement === ${invoker}`)).toBe(true);
});

it("keeps the Topics panel inside a 360px viewport", async (view) => {
  await setViewport(view, { width: 360 });
  await open(view, "topics");
  const { left, right, viewportWidth } = await view.evaluate(`(() => {
    const { left, right } = ${query("#topics")}.getBoundingClientRect();
    return { left, right, viewportWidth: document.documentElement.clientWidth };
  })()`);
  expect(viewportWidth).toBe(360);
  expect(left).toBeGreaterThanOrEqual(0);
  expect(right).toBeLessThanOrEqual(viewportWidth);
});

it("applies a maximum budget of zero and shows an empty catalog if nothing matches", async (view) => {
  await open(view, "price");
  await clickSelector(view, "#budget");
  await pressKey(view, "Home");
  expect(await view.evaluate(`${query('output[for="budget"]')}.value`)).toBe("$0");
  await clickSelector(view, '#price button[type="submit"]');
  expect(await view.evaluate(`${badge("price")}.textContent`)).toBe("1");
  expect(await view.evaluate(`${results}.textContent`)).toBe("1 workshop shown.");

  await open(view, "format");
  await clickSelector(view, '#format input[value="online"]');
  await clickSelector(view, '#format button[type="submit"]');
  expect(await view.evaluate(`${results}.textContent`)).toBe("0 workshops shown.");
});

it("keeps a topic selection in draft when Enter is pressed in search", async (view) => {
  await open(view, "topics");
  const selection = query("#topic-selection");
  expect(await view.evaluate(`${selection}.textContent`)).toBe("0 selected");
  await clickSelector(view, '#topics input[value="design"]');
  expect(await view.evaluate(`${selection}.textContent`)).toBe("1 selected");
  await clickSelector(view, "#topic-search");
  await view.cdp("Input.insertText", { text: "no such topic" });
  await pressKey(view, "Enter");
  expect(await view.evaluate(`${query("#topics")}.matches(":popover-open")`)).toBe(true);
  expect(await view.evaluate(`${badge("topics")}.hidden`)).toBe(true);
  expect(await view.evaluate(`${results}.textContent`)).toBe("6 workshops shown.");
  expect(await view.evaluate(`${query("#topic-empty")}.textContent`)).toBe("No matching topics.");
  expect(await view.evaluate(`${selection}.textContent`)).toBe("1 selected (1 hidden)");
  expect(
    await view.evaluate("document.querySelectorAll('#topic-options label:not([hidden])').length"),
  ).toBe(0);
  await clickSelector(view, '#topics button[type="submit"]');
  expect(await view.evaluate(`${badge("topics")}.textContent`)).toBe("1");
  expect(await view.evaluate(`${results}.textContent`)).toBe("1 workshop shown.");
});
