/*
 * Shared-target serialization depends on mutation cleanup and promise ordering;
 * run the contract in every engine, not only Chromium.
 */
import { expect } from "bun:test";
import { fixtureUrl, waitForBrowser } from "../../scripts/utils/browser.js";
import { browserSuite } from "./browser-suite.js";

const { it, withBrowserPage } = await browserSuite();

// Exercise the source without depending on a rebuilt distribution bundle.
const bundle = await Bun.build({
  entrypoints: ["tests/browser/ajax-entry.js"],
  format: "iife",
  write: false,
});
if (!bundle.success) throw new AggregateError(bundle.logs, "Ajax queue test bundle failed");
const source = await bundle.outputs[0].text();

const harness = `
  window.calls = [];
  window.fetch = (url, init) => new Promise((resolve, reject) => {
    const call = { url: String(url), init, resolve };
    calls.push(call);
    init.signal.addEventListener("abort", () => {
      call.aborted = true;
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
  const responseInit = {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  };
  window.replyAt = (index, body) => {
    calls[index].resolve(new Response(body, responseInit));
  };
  // A held body starts when the response reader asks for it and finishes only
  // when the test closes it, making overlapping reads deterministic.
  window.replyHeldAt = (index, body, key) => {
    let controller;
    let read = false;
    const stream = new ReadableStream({
      start(next) {
        controller = next;
      },
      pull() {
        if (read) return;
        read = true;
        window[key + "Read"] = true;
        controller.enqueue(new TextEncoder().encode(body));
      },
    });
    window[key] = () => {
      controller.close();
      delete window[key];
    };
    calls[index].resolve(new Response(stream, responseInit));
  };
  window.events = [];
  for (const name of ["actual:ajax-start", "actual:ajax-response", "actual:ajax-error"]) {
    document.addEventListener(name, (event) => events.push(name.slice(12) + ":" + (event.detail.response?.status ?? "")));
  }
  window.press = (id) => document.getElementById(id).click();
  window.write = (id, value) => {
    const field = document.getElementById(id);
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  window.addEventListener("submit", (event) => event.preventDefault());
`;

const sheetAnswer = (a, b) =>
  `<form id="tick-a" action="tick/a" method="post" data-enhance="ajax" data-ajax-target="#sheet">` +
  `<button id="tick-a-save" type="submit">${a}</button></form>` +
  `<form id="tick-b" action="tick/b" method="post" data-enhance="ajax" data-ajax-target="#sheet">` +
  `<button id="tick-b-save" type="submit">${b}</button></form>`;

const panelAnswer = (a, b) => `<div id="sheet">${sheetAnswer(a, b)}</div>`;

const withAjax = (run) =>
  withBrowserPage(fixtureUrl("tests/browser/ajax.html"), async (view) => {
    await view.evaluate(`(() => { ${harness}; ${source} })()`);
    await run(view);
  });

it("serializes forms that share a target when an answer replaces them", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      window.originalA = document.getElementById("tick-a");
      press("tick-a-save");
      press("tick-b-save");
    })()`);
    expect(await view.evaluate("calls.length")).toBe(1);

    await view.evaluate(`replyAt(0, ${JSON.stringify(sheetAnswer("a done", "b open"))})`);
    await waitForBrowser(view, `calls.length === 2`);
    expect(await view.evaluate(`!originalA.hasAttribute("aria-busy")`)).toBe(true);
    expect(await view.evaluate(`[!calls[0].aborted, !calls[1].aborted]`)).toEqual([true, true]);

    await view.evaluate(`replyAt(1, ${JSON.stringify(sheetAnswer("a done", "b done"))})`);
    await waitForBrowser(view, `document.getElementById("tick-b-save")?.textContent === "b done"`);
    expect(await view.evaluate("events")).toEqual([
      "start:",
      "start:",
      "response:200",
      "response:200",
    ]);
  });
});

it("keeps the target queue when an ancestor answer replaces the target", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      window.originalA = document.getElementById("tick-a");
      press("tick-a-save");
      press("panel-save");
    })()`);
    expect(await view.evaluate("calls.length")).toBe(2);

    await view.evaluate(`replyAt(1, ${JSON.stringify(panelAnswer("a open", "b open"))})`);
    await waitForBrowser(view, `document.getElementById("tick-a") !== originalA`);
    await view.evaluate(`press("tick-a-save")`);
    expect(await view.evaluate("calls.length")).toBe(2);

    await view.evaluate(`replyAt(0, ${JSON.stringify(sheetAnswer("a done", "b open"))})`);
    await waitForBrowser(view, `calls.length === 3`);
    expect(await view.evaluate(`String(calls[2].url).endsWith("tick/a")`)).toBe(true);

    await view.evaluate(`replyAt(2, ${JSON.stringify(sheetAnswer("a done", "b done"))})`);
    await waitForBrowser(view, `document.getElementById("tick-b-save")?.textContent === "b done"`);
  });
});

it("keeps edits dirty while another form's targeted submission waits", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      const snapshots = new WeakMap();
      document.addEventListener("actual:ajax-start", ({ detail }) => {
        snapshots.set(detail.form, FormDirty.capture(detail.form));
      });
      document.addEventListener("actual:ajax-response", ({ detail }) => {
        if (detail.response.ok) FormDirty.markClean(detail.form, snapshots.get(detail.form));
      });
    })()`);
    const form = `document.getElementById("queued-dirty-next")`;

    await view.evaluate(`(() => {
      write("queued-dirty-value", "first");
      press("queued-dirty-save");
      write("queued-dirty-next-value", "second");
      press("queued-dirty-next-save");
      write("queued-dirty-next-value", "third");
    })()`);
    expect(await view.evaluate("calls.length")).toBe(1);

    await view.evaluate(`replyAt(0, "")`);
    await waitForBrowser(view, `calls.length === 2`);
    expect(await view.evaluate(`[String(calls[0].init.body), String(calls[1].init.body)]`)).toEqual(
      ["body=first", "body=second"],
    );

    await view.evaluate(`replyAt(1, "")`);
    await waitForBrowser(
      view,
      `!document.getElementById("queued-dirty-next").hasAttribute("aria-busy")`,
    );
    // Each answer saved the value its submission captured, not the later edit.
    expect(await view.evaluate(`${form}.hasAttribute("data-dirty")`)).toBe(true);
    await view.evaluate(`write("queued-dirty-next-value", "second")`);
    expect(await view.evaluate(`${form}.hasAttribute("data-dirty")`)).toBe(false);
  });
});

it("keeps a running request whose form an ajax answer replaces", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => { press("tick-a-save"); press("tick-c-save"); })()`);
    expect(await view.evaluate("calls.length")).toBe(2);

    await view.evaluate(`replyAt(0, ${JSON.stringify(sheetAnswer("a done", "b open"))})`);
    await waitForBrowser(view, `document.getElementById("tick-a-save")?.textContent === "a done"`);
    expect(await view.evaluate(`!calls[1].aborted`)).toBe(true);

    await view.evaluate(`replyAt(1, "")`);
    await waitForBrowser(view, `events.filter((name) => name.startsWith("response")).length === 2`);
    expect(await view.evaluate("events")).toEqual([
      "start:",
      "start:",
      "response:200",
      "response:200",
    ]);
  });
});

it("reserves acceptance order before ajax-start listeners", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      document.addEventListener("actual:ajax-start", ({ detail }) => {
        if (detail.form.id === "tick-a") press("tick-b-save");
      });
      press("tick-a-save");
    })()`);
    expect(await view.evaluate(`String(calls[0].url).endsWith("tick/a")`)).toBe(true);

    await view.evaluate(`replyAt(0, ${JSON.stringify(sheetAnswer("a done", "b open"))})`);
    await waitForBrowser(view, `calls.length === 2`);
    expect(await view.evaluate(`String(calls[1].url).endsWith("tick/b")`)).toBe(true);
    await view.evaluate(`replyAt(1, ${JSON.stringify(sheetAnswer("a done", "b done"))})`);
  });
});

it("resolves the target again when an ancestor changes while reading the body", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => { press("tick-a-save"); press("panel-save"); })()`);
    expect(await view.evaluate("calls.length")).toBe(2);

    await view.evaluate(`(() => {
      window.originalA = document.getElementById("tick-a");
      replyHeldAt(1, ${JSON.stringify(panelAnswer("a open", "b open"))}, "panelBody");
      replyHeldAt(0, ${JSON.stringify(sheetAnswer("a done", "b open"))}, "tickBody");
    })()`);
    await waitForBrowser(view, `panelBodyRead === true && tickBodyRead === true`);

    await view.evaluate("panelBody()");
    await waitForBrowser(view, `document.getElementById("tick-a") !== originalA`);
    await view.evaluate("tickBody()");
    await waitForBrowser(view, `document.getElementById("tick-a-save")?.textContent === "a done"`);
  });
});

it("aborts a surviving request when a reconnected form leaves again", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      window.originalC = document.getElementById("tick-c");
      press("tick-a-save");
      press("tick-c-save");
    })()`);
    expect(await view.evaluate("calls.length")).toBe(2);

    await view.evaluate(`(async () => {
      replyAt(0, ${JSON.stringify(sheetAnswer("a done", "b open"))});
      const task = () => new Promise((resolve) => setTimeout(resolve));
      // Two task boundaries: the enhancer first disconnects the replaced form,
      // then reconnects it after the reinsertion.
      await task();
      document.body.append(originalC);
      await task();
      originalC.remove();
    })()`);
    await waitForBrowser(view, `calls[1].aborted === true`);
  });
});

it("aborts a reinserted form removed later for another reason", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      window.originalC = document.getElementById("tick-c");
      document.addEventListener("actual:ajax-response", () => {
        document.body.append(originalC);
        window.reinserted = true;
      }, { once: true });
      press("tick-a-save");
      press("tick-c-save");
    })()`);
    expect(await view.evaluate("calls.length")).toBe(2);

    await view.evaluate(`replyAt(0, ${JSON.stringify(sheetAnswer("a done", "b open"))})`);
    await waitForBrowser(view, `window.reinserted === true`);
    await view.evaluate(`originalC.remove()`);
    await waitForBrowser(view, `calls[1].aborted === true`);
  });
});

it("cancels a waiting target submission when its form leaves for another reason", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => { press("tick-a-save"); press("tick-b-save"); })()`);
    expect(await view.evaluate("calls.length")).toBe(1);

    await view.evaluate(`(() => {
      window.originalA = document.getElementById("tick-a");
      window.removedB = document.getElementById("tick-b");
      removedB.remove();
    })()`);
    await waitForBrowser(view, `!removedB.hasAttribute("aria-busy")`);
    await view.evaluate(`replyAt(0, ${JSON.stringify(sheetAnswer("a done", "b open"))})`);
    await waitForBrowser(view, `!originalA.hasAttribute("aria-busy")`);
    expect(await view.evaluate("calls.length")).toBe(1);
  });
});
