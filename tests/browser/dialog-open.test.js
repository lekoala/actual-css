/*
 * data-dialog-open in a real browser: happy-dom has no :modal and closes
 * synchronously, so the upgrade of an `open` dialog is only observable here.
 * Chrome queues the close event of the close() that precedes showModal(), and
 * delivers it while the dialog is open again.
 */
import { expect, test } from "bun:test";
import {
  browserAvailable,
  clickAt,
  clickSelector,
  fixtureUrl,
  waitForBrowser,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

const it = (await browserAvailable()) ? test : test.skip;
const TIMEOUT = 60_000;

// Exercise the source without depending on a rebuilt distribution bundle.
const bundle = await Bun.build({ entrypoints: ["src/js/dialog.js"], format: "iife", write: false });
if (!bundle.success) throw new AggregateError(bundle.logs, "Dialog test bundle failed");
const source = await bundle.outputs[0].text();

it(
  "clicking between an inset drawer and its viewport edge dismisses it through the runtime",
  async () => {
    await withBrowserPage(fixtureUrl("tests/browser/dialog-open.html"), async (view) => {
      await view.evaluate(`(() => {
        const dialog = document.getElementById("notice");
        dialog.removeAttribute("open");
        dialog.removeAttribute("data-dialog-open");
        dialog.className = "drawer inset";
        dialog.style.transition = "none";
        dialog.setAttribute("closedby", "any");
        dialog.setAttribute("data-dialog-dismissible", "");
        ${source}
      })()`);
      await clickSelector(view, "#reopen");
      await waitForBrowser(
        view,
        `document.getElementById("notice").matches(":modal") &&
        document.getElementById("notice").getAttribute("closedby") === "closerequest"`,
      );
      const { left, top, width, height } = await view.evaluate(
        'document.getElementById("notice").getBoundingClientRect().toJSON()',
      );
      expect(left).toBeGreaterThan(0);
      await clickAt(view, left + width / 2, top + 4);
      expect(await view.evaluate('document.getElementById("notice").open')).toBe(true);

      await clickAt(view, left / 2, top + height / 2);
      await waitForBrowser(view, '!document.getElementById("notice").open');
    });
  },
  TIMEOUT,
);

const state = `(() => {
  const dialog = document.getElementById("notice");
  return {
    open: dialog.open,
    modal: dialog.matches(":modal"),
    ariaModal: dialog.getAttribute("aria-modal"),
    lock: document.documentElement.classList.contains("has-modal-open"),
    focusInside: dialog.contains(document.activeElement),
    closes: window.closes,
  };
})()`;

it(
  "an open dialog upgrades to modal without a stray close",
  async () => {
    await withBrowserPage(fixtureUrl("tests/browser/dialog-open.html"), async (view) => {
      await view.evaluate(`(() => {
      const dialog = document.getElementById("notice");
      window.closes = 0;
      dialog.addEventListener("close", () => window.closes++);
      // Registered before the runtime, this capture listener sees the queued
      // close ahead of the runtime's own: wait for it, not for toggle, whose
      // order relative to close is not stable.
      addEventListener("close", (event) => {
        if (event.target === dialog) window.closeDelivered = true;
      }, { capture: true, once: true });
      ${source}
    })()`);
      await waitForBrowser(view, "window.closeDelivered === true");

      expect(await view.evaluate(state)).toEqual({
        open: true,
        modal: true,
        ariaModal: "true",
        lock: true,
        focusInside: true,
        closes: 0,
      });

      // A real close afterwards runs the normal lifecycle.
      await view.press("Escape");
      await waitForBrowser(view, `!document.getElementById("notice").open`);
      await waitForBrowser(view, "window.closes === 1");
      expect((await view.evaluate(state)).lock).toBe(false);
    });
  },
  TIMEOUT,
);

it(
  "a modal command before parsing completes is not reopened by data-dialog-open",
  async () => {
    await withBrowserPage(fixtureUrl("tests/browser/dialog-open.html"), async (view) => {
      await view.evaluate(`(() => {
      const dialog = document.getElementById("notice");
      dialog.removeAttribute("open");
      window.closes = 0;
      dialog.addEventListener("close", () => window.closes++);
      // Defer afterParse while exercising real commands and native :modal.
      Object.defineProperty(document, "readyState", { configurable: true, value: "loading" });
      ${source}
    })()`);

      await clickSelector(view, "#reopen");
      await waitForBrowser(view, `document.getElementById("notice").matches(":modal")`);

      await view.evaluate(`(() => {
      const dialog = document.getElementById("notice");
      // A reopen would call showModal again even if its close were swallowed.
      window.modalOpenings = 0;
      const showModal = dialog.showModal.bind(dialog);
      dialog.showModal = () => { window.modalOpenings++; showModal(); };
      delete document.readyState;
      document.dispatchEvent(new Event("DOMContentLoaded"));
    })()`);

      expect(await view.evaluate(state)).toEqual({
        open: true,
        modal: true,
        ariaModal: "true",
        lock: true,
        focusInside: true,
        closes: 0,
      });
      expect(await view.evaluate("window.modalOpenings")).toBe(0);

      await view.press("Escape");
      await waitForBrowser(view, "window.closes === 1");
      expect((await view.evaluate(state)).lock).toBe(false);
    });
  },
  TIMEOUT,
);

// Not specific to data-dialog-open: any close() followed by an opening in the
// same task receives its close event while open again.
it(
  "a close event delivered after a reopening leaves the new opening alone",
  async () => {
    await withBrowserPage(fixtureUrl("tests/browser/dialog-open.html"), async (view) => {
      await view.evaluate(`(() => { ${source} })()`);
      await waitForBrowser(view, `document.getElementById("notice").matches(":modal")`);

      await view.evaluate(`(() => {
      const dialog = document.getElementById("notice");
      addEventListener("close", (event) => {
        if (event.target === dialog) window.closeDelivered = true;
      }, { capture: true, once: true });
      dialog.close();
      document.getElementById("reopen").click();
    })()`);
      await waitForBrowser(view, "window.closeDelivered === true");

      const after = await view.evaluate(state);
      expect(after.modal).toBe(true);
      expect(after.lock).toBe(true);
    });
  },
  TIMEOUT,
);
