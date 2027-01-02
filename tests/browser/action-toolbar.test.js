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
const page = fixtureUrl("demo/templates/action-toolbar.html");
const it = (name, run) =>
  baseTest(
    name,
    () =>
      withBrowserPage(
        page,
        async (view) => {
          await setViewport(view, { width: 1280 });
          await run(view);
        },
        { sourceCss: true, settleMs: 500 },
      ),
    60_000,
  );

const q = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
const toolbarState = (region) => `(() => {
  const toolbar = document.querySelectorAll("[data-toolbar-demo]")[${region}].querySelector("[data-action-toolbar]");
  const secondary = toolbar.querySelector("[data-toolbar-secondary]");
  const overflow = toolbar.querySelector("[data-toolbar-overflow]");
  const menu = toolbar.querySelector("[data-toolbar-overflow-menu]");
  const exportButton = toolbar.querySelector('[data-action="export"]');
  return {
    overflowed: getComputedStyle(toolbar).getPropertyValue("--toolbar-overflow").trim(),
    secondaryHidden: secondary.hidden,
    overflowHidden: overflow.hidden,
    menuItems: menu.querySelectorAll(":scope > li > .menu-item").length,
    exportInMenu: menu.contains(exportButton),
    exportRole: exportButton.getAttribute("role"),
    exportTabIndex: exportButton.getAttribute("tabindex"),
  };
})()`;

async function scrollTo(view, selector) {
  await view.evaluate(`${q(selector)}.scrollIntoView({ block: "center" })`);
}

it("moves one action instance into overflow and restores it", async (view) => {
  expect(await view.evaluate(toolbarState(0))).toMatchObject({
    overflowed: "0",
    secondaryHidden: false,
    overflowHidden: true,
    menuItems: 0,
    exportInMenu: false,
    exportRole: null,
  });
  expect(await view.evaluate(toolbarState(1))).toMatchObject({
    overflowed: "1",
    secondaryHidden: true,
    overflowHidden: false,
    menuItems: 2,
    exportInMenu: true,
    exportRole: "menuitem",
  });

  await scrollTo(view, "#panel-overflow-trigger");
  await clickSelector(view, "#panel-overflow-trigger");
  await waitForBrowser(view, `${q("#panel-overflow-menu")}.matches(":popover-open")`);
  expect(
    await view.evaluate(
      `${q("#panel-overflow-menu")}.querySelectorAll(":scope > li > .menu-item").length`,
    ),
  ).toBe(2);
  await clickSelector(view, '#panel-overflow-menu [data-action="export"]');
  await waitForBrowser(view, `!${q("#panel-overflow-menu")}.matches(":popover-open")`);
  expect(await view.evaluate(`${q("#panel-projects-title")}`)).toBeTruthy();
  expect(
    await view.evaluate(
      `document.querySelectorAll("[data-toolbar-demo]")[1].querySelector("[data-action-status]").textContent`,
    ),
  ).toContain("Export selected");

  await view.evaluate(
    `window.pageExport = document.querySelectorAll("[data-toolbar-demo]")[0].querySelector('[data-action="export"]')`,
  );
  await view.evaluate(
    `document.querySelectorAll("[data-toolbar-demo]")[0].closest(".container-query").style.maxInlineSize = "24rem"`,
  );
  await waitForBrowser(view, `${toolbarState(0)}.exportInMenu`);
  expect(
    await view.evaluate(
      `window.pageExport === ${q("#page-overflow-menu")}.querySelector('[data-action="export"]')`,
    ),
  ).toBe(true);
  await scrollTo(view, "#page-overflow-trigger");
  await clickSelector(view, "#page-overflow-trigger");
  await waitForBrowser(view, `${q("#page-overflow-menu")}.matches(":popover-open")`);
  await view.evaluate(`${q("#page-overflow-menu > li > .menu-item")}.focus()`);
  await waitForBrowser(view, `${q("#page-overflow-menu > li > .menu-item")}.tabIndex === 0`);
  expect(
    await view.evaluate(
      `[...${q("#page-overflow-menu")}.querySelectorAll(":scope > li > .menu-item")].map((item) => item.tabIndex)`,
    ),
  ).toEqual([0, -1]);
  await pressKey(view, "Escape");
  await waitForBrowser(view, `!${q("#page-overflow-menu")}.matches(":popover-open")`);

  await view.evaluate(
    `document.querySelectorAll("[data-toolbar-demo]")[0].closest(".container-query").style.maxInlineSize = ""`,
  );
  await waitForBrowser(view, `!${toolbarState(0)}.exportInMenu`);
  expect(await view.evaluate(toolbarState(0))).toMatchObject({
    overflowed: "0",
    secondaryHidden: false,
    overflowHidden: true,
    menuItems: 0,
    exportRole: null,
    exportTabIndex: null,
  });
  expect(
    await view.evaluate(
      `window.pageExport === document.querySelectorAll("[data-toolbar-demo]")[0].querySelector("[data-toolbar-secondary] [data-action='export']")`,
    ),
  ).toBe(true);
});

it("closes the overflow lifecycle when the container widens", async (view) => {
  await view.evaluate(
    `document.querySelectorAll("[data-toolbar-demo]")[0].closest(".container-query").style.maxInlineSize = "24rem"`,
  );
  await waitForBrowser(view, `${toolbarState(0)}.exportInMenu`);
  await scrollTo(view, "#page-overflow-trigger");
  await clickSelector(view, "#page-overflow-trigger");
  await waitForBrowser(view, `${q("#page-overflow-menu")}.matches(":popover-open")`);
  await view.evaluate(`${q('#page-overflow-menu [data-action="export"]')}.focus()`);

  await view.evaluate(
    `document.querySelectorAll("[data-toolbar-demo]")[0].closest(".container-query").style.maxInlineSize = ""`,
  );
  await waitForBrowser(view, `!${toolbarState(0)}.exportInMenu`);
  expect(await view.evaluate(`${q("#page-overflow-menu")}.matches(":popover-open")`)).toBe(false);
  expect(await view.evaluate(`${q("#page-overflow-trigger")}.getAttribute("aria-expanded")`)).toBe(
    "false",
  );
  expect(
    await view.evaluate(`${q("#page-overflow-trigger")}.closest("[data-toolbar-overflow]").hidden`),
  ).toBe(true);
  expect(
    await view.evaluate(
      `document.activeElement === document.querySelectorAll("[data-toolbar-demo]")[0].querySelector("[data-toolbar-secondary] [data-action='export']")`,
    ),
  ).toBe(true);

  await view.evaluate(
    `document.querySelectorAll("[data-toolbar-demo]")[0].closest(".container-query").style.maxInlineSize = "24rem"`,
  );
  await waitForBrowser(view, `${toolbarState(0)}.exportInMenu`);
  expect(await view.evaluate(`${q("#page-overflow-menu")}.matches(":popover-open")`)).toBe(false);
  expect(await view.evaluate(`${q("#page-overflow-trigger")}.getAttribute("aria-expanded")`)).toBe(
    "false",
  );
});

it("moves keyboard focus to the overflow trigger when its action leaves the toolbar", async (view) => {
  await view.evaluate(
    `document.querySelectorAll("[data-toolbar-demo]")[0].querySelector("[data-toolbar-secondary] [data-action='export']").focus()`,
  );
  expect(
    await view.evaluate(
      `document.activeElement === document.querySelectorAll("[data-toolbar-demo]")[0].querySelector("[data-toolbar-secondary] [data-action='export']")`,
    ),
  ).toBe(true);

  await view.evaluate(
    `document.querySelectorAll("[data-toolbar-demo]")[0].closest(".container-query").style.maxInlineSize = "24rem"`,
  );
  await waitForBrowser(view, `${toolbarState(0)}.exportInMenu`);
  expect(await view.evaluate(`document.activeElement === ${q("#page-overflow-trigger")}`)).toBe(
    true,
  );
  expect(await view.evaluate(`${q("#page-overflow-menu")}.matches(":popover-open")`)).toBe(false);
});

it("keeps filter drafts separate from applied state and filters search results", async (view) => {
  const rows = `[...document.querySelectorAll("[data-toolbar-demo]")[0].querySelectorAll("[data-results] > li")].filter((row) => !row.hidden).length`;
  await scrollTo(view, "#page-filter-trigger");
  await clickSelector(view, "#page-filter-trigger");
  await waitForBrowser(view, `${q("#page-filter-panel")}.matches(":popover-open")`);
  await clickSelector(view, '#page-filter-panel [value="active"]');
  await waitForBrowser(
    view,
    `${q("#page-filter-panel [data-filter-draft]")}.textContent === "Unapplied changes"`,
  );
  expect(await view.evaluate(`${q("[data-filter-count]")}.hidden`)).toBe(true);

  await clickSelector(view, "#page-filter-panel [data-apply-filters]");
  await waitForBrowser(view, `!${q("#page-filter-panel")}.matches(":popover-open")`);
  expect(await view.evaluate(`${q("#page-filter-trigger [data-filter-count]")}.textContent`)).toBe(
    "1",
  );
  expect(await view.evaluate(rows)).toBe(3);

  await clickSelector(view, "#page-filter-trigger");
  await waitForBrowser(view, `${q("#page-filter-panel")}.matches(":popover-open")`);
  await waitForBrowser(view, `${q("#page-filter-panel [data-filter-draft]")}.textContent === ""`);
  await clickSelector(view, '#page-filter-panel [value="paused"]');
  await pressKey(view, "Escape");
  await waitForBrowser(view, `!${q("#page-filter-panel")}.matches(":popover-open")`);
  await clickSelector(view, "#page-filter-trigger");
  await waitForBrowser(view, `${q("#page-filter-panel")}.matches(":popover-open")`);
  await waitForBrowser(view, `${q("#page-filter-panel [data-filter-draft]")}.textContent === ""`);
  expect(await view.evaluate(`${q('#page-filter-panel [value="active"]')}.checked`)).toBe(true);
  expect(await view.evaluate(`${q('#page-filter-panel [value="paused"]')}.checked`)).toBe(false);
  await pressKey(view, "Escape");

  await view.evaluate(`(() => {
    const search = document.querySelectorAll("[data-toolbar-demo]")[0].querySelector("[data-toolbar-search]");
    search.value = "billing";
    search.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  expect(await view.evaluate(rows)).toBe(1);
  expect(
    await view.evaluate(
      `document.querySelectorAll("[data-toolbar-demo]")[0].querySelector("[data-summary]").textContent`,
    ),
  ).toBe("1 project shown.");
});
