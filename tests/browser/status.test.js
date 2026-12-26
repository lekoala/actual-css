/*
 * Server-rendered messages: the page load, an ajax region refresh, and the
 * dialog a refresh can race with. Mutation and focus timing decide which bar is
 * current, so the contract runs in every engine.
 */
import { expect } from "bun:test";
import { fixtureUrl, waitForBrowser } from "../../scripts/utils/browser.js";
import { browserSuite } from "./browser-suite.js";

const { it, withBrowserPage } = await browserSuite();

const bundle = await Bun.build({
  entrypoints: ["tests/browser/status-entry.js"],
  format: "iife",
  write: false,
});
if (!bundle.success) throw new AggregateError(bundle.logs, "Status test bundle failed");
const source = await bundle.outputs[0].text();

// Each request waits for reply(), which answers with the #flash region.
const harness = `
  window.fetch = () => new Promise((resolve) => {
    window.reply = (bar) => resolve(new Response('<div id="flash">' + bar + "</div>", {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    }));
  });
  window.bars = () => [...document.querySelectorAll("[data-status]")].map((bar) => ({
    text: bar.textContent,
    open: bar.classList.contains("is-open"),
    danger: bar.classList.contains("danger"),
    success: bar.classList.contains("success"),
    host: bar.parentElement.id,
  }));
`;

const bar = (text, attributes = "") =>
  `<div class="status-bar" data-status role="status" ${attributes}>${text}</div>`;

const withStatus = (run) =>
  withBrowserPage(fixtureUrl("tests/browser/status.html"), async (view) => {
    await view.evaluate(`(() => { ${harness}; ${source} })()`);
    await run(view);
  });

const submit = (view, form, answer) =>
  view.evaluate(`(() => {
    document.getElementById("${form}").requestSubmit();
    reply(${JSON.stringify(answer)});
  })()`);

it("a server-rendered message is visible without JavaScript", async () => {
  await withBrowserPage(fixtureUrl("tests/browser/status.html"), async (view) => {
    const seen = await view.evaluate(`(() => {
      const bar = document.querySelector("[data-status]");
      return { opacity: getComputedStyle(bar).opacity, text: bar.textContent };
    })()`);
    expect(seen).toEqual({ opacity: "1", text: "Could not save." });
  });
});

it("a refreshed region opens its message, and the previous timer leaves it alone", async () => {
  await withStatus(async (view) => {
    await view.evaluate(`(() => {
      window.expired = false;
      showStatus("First.", { duration: 300 });
      setTimeout(() => { expired = true; }, 400);
    })()`);
    await submit(
      view,
      "save",
      bar("Saved.", 'data-status-intent="success" data-status-duration="false"'),
    );
    await waitForBrowser(view, `bars()[0].text === "Saved." && bars()[0].open`);
    // Elapsed time is the contract: the first message's deadline has to pass.
    await waitForBrowser(view, "expired");
    expect(await view.evaluate("bars()")).toEqual([
      { text: "Saved.", open: true, danger: false, success: true, host: "flash" },
    ]);
  });
});

it("a message refreshed behind an open modal replaces the one shown inside it", async () => {
  await withStatus(async (view) => {
    await view.evaluate(`(() => {
      const dialog = document.getElementById("edit");
      dialog.showModal();
      showStatus("Saving…", { duration: false, source: dialog.querySelector("button") });
    })()`);
    await submit(view, "edit-form", bar("Saved.", 'data-status-duration="false"'));
    await waitForBrowser(view, `bars().some((bar) => bar.text === "Saved." && bar.open)`);
    expect(await view.evaluate("bars()")).toEqual([
      { text: "Saved.", open: true, danger: false, success: false, host: "edit" },
    ]);
  });
});

it("an empty bar refreshed under a message shown in a dialog takes over after it", async () => {
  await withStatus(async (view) => {
    await view.evaluate(`(() => {
      const dialog = document.getElementById("edit");
      dialog.showModal();
      showStatus("Saving…", { duration: false, source: dialog.querySelector("button") });
    })()`);
    await submit(view, "edit-form", bar(""));
    await waitForBrowser(view, "bars().length === 2");
    expect(await view.evaluate(`bars().find((bar) => bar.host === "edit").open`)).toBe(true);

    await view.evaluate(`showStatus("Done.", { duration: false })`);
    expect(await view.evaluate("bars()")).toEqual([
      { text: "Done.", open: true, danger: false, success: false, host: "flash" },
    ]);
  });
});

it("--status-offset is a minimum, not added to what already covers the edge", async () => {
  await withBrowserPage(fixtureUrl("tests/browser/status.html"), async (view) => {
    const distances = await view.evaluate(`(() => {
      const bar = document.querySelector("[data-status]");
      const bottom = () => Math.round(parseFloat(getComputedStyle(bar).insetBlockEnd));
      const rest = bottom();
      bar.style.setProperty("--status-offset", "80px");
      const raised = bottom();
      bar.style.setProperty("--status-viewport-offset", "20px");
      const small = bottom();
      bar.style.setProperty("--status-viewport-offset", "300px");
      return { raised, small, keyboard: bottom() - rest };
    })()`);
    expect(distances).toEqual({ raised: 80, small: 80, keyboard: 300 });
  });
});
