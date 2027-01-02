import { expect, test } from "bun:test";
import {
  browserAvailable,
  clickSelector,
  fixtureUrl,
  waitForBrowser,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

const it = (await browserAvailable()) ? test : test.skip;

// Exercise the source without depending on a rebuilt distribution bundle.
const bundle = await Bun.build({
  entrypoints: ["tests/browser/ajax-entry.js"],
  format: "iife",
  write: false,
});
if (!bundle.success) throw new AggregateError(bundle.logs, "Ajax test bundle failed");
const source = await bundle.outputs[0].text();

/*
 * fetch is replaced in the page: each call is recorded and stays pending until
 * the test answers it with reply(), so busy states and requests made during a
 * request are observable without a server.
 */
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
  window.replyAt = (index, body, { status = 200, type = "text/html; charset=utf-8", headers = {}, redirectedTo } = {}) => {
    const response = new Response(body, {
      status,
      headers: { "Content-Type": type, ...headers },
    });
    Object.defineProperty(response, "url", { value: redirectedTo ?? calls[index].url });
    if (redirectedTo) Object.defineProperty(response, "redirected", { value: true });
    calls[index].resolve(response);
  };
  window.reply = (body, options) => replyAt(calls.length - 1, body, options);
  window.events = [];
  for (const name of ["actual:ajax-start", "actual:ajax-response", "actual:ajax-error"]) {
    document.addEventListener(name, (event) => events.push(name.slice(12) + ":" + (event.detail.response?.status ?? "")));
  }
  // Last in line: records whether the browser would submit natively, and
  // keeps the page from navigating away when it would, unless a test lets a
  // submission to another window through.
  window.native = [];
  window.letThrough = false;
  window.addEventListener("submit", (event) => {
    native.push(!event.defaultPrevented);
    if (!letThrough) event.preventDefault();
  });
  window.press = (id) => document.getElementById(id).click();
  window.write = (id, value) => {
    const field = document.getElementById(id);
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  window.draft = (key) => JSON.parse(sessionStorage.getItem("actual-css:draft:" + key))?.value ?? null;
  window.restored = [];
  document.addEventListener("actual:draft-restore", ({ detail }) => restored.push(detail.key));
`;

const page = fixtureUrl("tests/browser/ajax.html");
const pageAnswer = (body) =>
  `<!doctype html><html><head><title>Answer page</title></head><body>${body}</body></html>`;
const load = (view) => view.evaluate(`(() => { ${harness}; ${source} })()`);

// The edit form as the server renders it on a return to the page.
const rerenderEdit = (text) => `document.getElementById("message").innerHTML =
  '<form id="edit" action="save" method="post" data-enhance="ajax">' +
  '<textarea id="edit-body" name="body" data-draft="message:7">${text}</textarea>' +
  '<button id="edit-save" type="submit">Save</button></form>'`;

const withAjax = (run) =>
  withBrowserPage(page, async (view) => {
    await load(view);
    await run(view);
  });

const idle = (view, id) =>
  waitForBrowser(view, `!document.getElementById("${id}").hasAttribute("aria-busy")`);

it("a POST sends what a native submission would, and shows an HTML answer", async () => {
  await withAjax(async (view) => {
    const request = await view.evaluate(`(() => {
      const form = document.getElementById("post");
      form.elements.notes.value = "line 1\\nline 2";
      const file = new File(["x"], "report.pdf");
      const transfer = new DataTransfer();
      transfer.items.add(file);
      form.elements.doc.files = transfer.files;
      press("post-save");
      const { url, init } = calls[0];
      return {
        url,
        method: init.method,
        body: String(init.body),
        headers: init.headers,
        busy: [form.getAttribute("aria-busy"), document.getElementById("post-save").getAttribute("aria-busy")],
      };
    })()`);

    expect(request.url).toEndWith("/tests/browser/save");
    expect(request.method).toBe("post");
    expect(request.body).toBe("_token=t&notes=line+1%0D%0Aline+2&doc=report.pdf&op=save");
    expect(request.headers["X-Requested-With"]).toBe("XMLHttpRequest");
    expect(request.busy).toEqual(["true", "true"]);

    await view.evaluate(`reply("<p>Saved</p>")`);
    await idle(view, "post");
    expect(await view.evaluate(`document.getElementById("out").innerHTML`)).toBe("<p>Saved</p>");
    expect(await view.evaluate("events")).toEqual(["start:", "response:200"]);
  });
}, 60_000);

it("restores an authored aria-busy instead of removing it", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => { press("resting-save"); reply(""); })()`);
    await waitForBrowser(view, `document.getElementById("resting").ariaBusy === "false"`);
    expect(
      await view.evaluate(`document.getElementById("resting-save").hasAttribute("aria-busy")`),
    ).toBe(false);
  });
}, 60_000);

it("formmethod=get replaces the query string", async () => {
  await withAjax(async (view) => {
    const call = await view.evaluate(`(() => {
      press("post-get");
      return { url: calls[0].url, body: calls[0].init.body ?? null };
    })()`);
    // Only the clicked submitter is sent, and it has no name here.
    expect(call.url).toEndWith("/tests/browser/search?_token=t&notes=&doc=");
    expect(call.body).toBeNull();
  });
}, 60_000);

it("leaves submissions it cannot reproduce to the browser", async () => {
  await withAjax(async (view) => {
    const result = await view.evaluate(`(() => {
      for (const id of ["post-blank", "post-plain", "post-dialog", "remote-save"]) press(id);
      return { calls: calls.length, native };
    })()`);
    expect(result).toEqual({ calls: 0, native: [true, true, true, true] });
  });
}, 60_000);

it("honors <base target> unless the form names its own target", async () => {
  await withAjax(async (view) => {
    const result = await view.evaluate(`(() => {
      const base = document.head.appendChild(document.createElement("base"));
      base.target = "_blank";
      press("post-save");
      document.getElementById("post").target = "_self";
      press("post-save");
      return { calls: calls.length, native };
    })()`);
    expect(result).toEqual({ calls: 1, native: [true, false] });
  });
}, 60_000);

it("controls named action, method or target do not shadow the form's settings", async () => {
  await withAjax(async (view) => {
    const call = await view.evaluate(`(() => {
      press("shadowed-save");
      return { url: calls[0]?.url, method: calls[0]?.init.method, body: String(calls[0]?.init.body), native };
    })()`);
    expect(call).toEqual({
      url: expect.stringMatching(/\/tests\/browser\/save$/),
      method: "post",
      body: "action=publish&method=put&target=_blank",
      native: [false],
    });
  });
}, 60_000);

it("a control named elements leaves validation, dirty and ajax working", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      document.getElementById("comment").insertAdjacentHTML("beforeend", '<input name="elements" value="ok">');
      write("body", "Sent");
      press("comment-send");
    })()`);
    expect(
      await view.evaluate(
        `[calls[0]?.init.body.get("elements"), document.getElementById("comment").hasAttribute("data-dirty")]`,
      ),
    ).toEqual(["ok", true]);
    await view.evaluate(`reply("", { type: "application/json" })`);
    await idle(view, "comment");
    expect(await view.evaluate(`draft("comment:thread-42")`)).toBeNull();
  });
}, 60_000);

it("an empty formtarget overrides <base target> and means the page itself", async () => {
  await withAjax(async (view) => {
    const result = await view.evaluate(`(() => {
      const base = document.head.appendChild(document.createElement("base"));
      base.target = "_blank";
      document.getElementById("post-save").setAttribute("formtarget", "");
      press("post-save");
      return { calls: calls.length, native };
    })()`);
    expect(result).toEqual({ calls: 1, native: [false] });
  });
}, 60_000);

it("ignores a repeated submission of one form but never holds back a native submission", async () => {
  await withAjax(async (view) => {
    expect(
      await view.evaluate(
        `(() => { press("post-save"); press("post-save"); press("post-dialog"); return [calls.length, native]; })()`,
      ),
    ).toEqual([1, [false, false, true]]);
    await view.evaluate(`reply("")`);
    await idle(view, "post");
    expect(await view.evaluate("calls.length")).toBe(1);
    expect(await view.evaluate(`(() => { press("post-save"); return calls.length; })()`)).toBe(2);
  });
}, 60_000);

it("a target that contains the form replaces it and still reports", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`press("swap-save")`);
    await view.evaluate(`reply("<p id=done>Thanks</p>", { type: "Text/HTML" })`);
    await waitForBrowser(view, `document.getElementById("done") !== null`);
    expect(await view.evaluate("events")).toEqual(["start:", "response:200"]);
    expect(await view.evaluate(`document.getElementById("swap")`)).toBeNull();
  });
}, 60_000);

it("reports the target in ajax events when the update removes the form", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      window.details = [];
      for (const name of ["actual:ajax-start", "actual:ajax-response"]) {
        document.addEventListener(name, ({ detail }) => details.push([
          name,
          detail.target?.id ?? null,
          detail.form.isConnected,
          detail.target?.isConnected ?? false,
        ]));
      }
      press("swap-save");
    })()`);
    await view.evaluate(`reply("<p id=done>Thanks</p>")`);
    await waitForBrowser(view, `details.length === 2`);
    expect(await view.evaluate("details")).toEqual([
      ["actual:ajax-start", "card", true, true],
      ["actual:ajax-response", "card", false, true],
    ]);
  });
}, 60_000);

// Real clicks: the assertions are about where keyboard focus ends up once the
// focused submit button is replaced with the rest of the target.
it("focus lost with the replaced content lands on the answer's invalid field or autofocus", async () => {
  await withAjax(async (view) => {
    const active = `document.activeElement?.id ?? ""`;
    await clickSelector(view, "#swap-save");
    expect(await view.evaluate(active)).toBe("swap-save");
    await view.evaluate(`reply(
      '<form id="swap" action="save" method="post" data-enhance="ajax" data-ajax-target="#card">' +
      '<input id="name" autofocus><input id="email" aria-invalid="true"><button id="swap-save">Save</button></form>',
      { status: 422 },
    )`);
    // The invalid field wins over an earlier autofocus.
    await waitForBrowser(view, `document.activeElement?.id === "email"`);

    await clickSelector(view, "#swap-save");
    await view.evaluate(`reply('<p>Saved.</p><a id="again" href="#" autofocus>Send another</a>')`);
    await waitForBrowser(view, `document.activeElement?.id === "again"`);

    // Focus outside the target stays where it is.
    await clickSelector(view, "#post-save");
    await view.evaluate(`reply('<p id="note" autofocus tabindex="-1">Saved</p>')`);
    await idle(view, "post");
    expect(await view.evaluate(active)).toBe("post-save");
  });
}, 60_000);

it("extracts the target from a page answer and keeps fragments whole", async () => {
  await withAjax(async (view) => {
    const out = `document.getElementById("out").innerHTML`;
    const targetPage = pageAnswer(`<div id="out"><p>from page</p></div><p>outside</p>`);
    await view.evaluate(`press("post-save")`);
    await view.evaluate(`reply(${JSON.stringify(targetPage)})`);
    await idle(view, "post");
    expect(await view.evaluate(out)).toBe("<p>from page</p>");

    await view.evaluate(`press("post-save")`);
    await view.evaluate(`reply("<p>fragment</p>")`);
    await idle(view, "post");
    expect(await view.evaluate(out)).toBe("<p>fragment</p>");

    const wholePage = pageAnswer("<p>whole body</p>");
    await view.evaluate(`press("post-save")`);
    await view.evaluate(`reply(${JSON.stringify(wholePage)})`);
    await idle(view, "post");
    expect(await view.evaluate(out)).toBe("<p>whole body</p>");
  });
}, 60_000);

it("extracts a 422 page re-render and moves focus to its invalid field", async () => {
  await withAjax(async (view) => {
    await clickSelector(view, "#swap-save");
    const invalidPage = pageAnswer(
      `<main>outside</main><div id="card"><form id="swap" action="save" method="post" data-enhance="ajax" data-ajax-target="#card">` +
        `<input id="invalid-field" aria-invalid="true"><button id="swap-save" type="submit">Save</button></form></div>`,
    );
    await view.evaluate(`reply(${JSON.stringify(invalidPage)}, { status: 422 })`);
    await waitForBrowser(view, `document.activeElement?.id === "invalid-field"`);
    expect(await view.evaluate(`document.getElementById("card").textContent`)).not.toContain(
      "outside",
    );
    expect(await view.evaluate(`document.getElementById("swap")`)).not.toBeNull();
  });
}, 60_000);

it("an invalid target selector warns instead of reporting a failed request", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      window.warnings = [];
      console.warn = (message) => warnings.push(message);
      press("misconfigured-save");
      reply("<p>Saved</p>");
    })()`);
    await idle(view, "misconfigured");
    expect(await view.evaluate("events")).toEqual(["start:", "response:200"]);
    expect(await view.evaluate("warnings.length")).toBe(1);
  });
}, 60_000);

it("shows only HTML answers with a 2xx or 422 status", async () => {
  await withAjax(async (view) => {
    for (const [options, shown] of [
      [{ status: 422 }, "<p>Fix the email</p>"],
      [{ status: 422, type: "application/json" }, "initial"],
      [{ status: 500 }, "initial"],
    ]) {
      await view.evaluate(`document.getElementById("out").textContent = "initial"`);
      await view.evaluate(`press("post-save")`);
      await view.evaluate(`reply("<p>Fix the email</p>", ${JSON.stringify(options)})`);
      await idle(view, "post");
      expect(await view.evaluate(`document.getElementById("out").innerHTML`)).toBe(shown);
    }
    expect(await view.evaluate("events.filter((e) => e.startsWith('response'))")).toEqual([
      "response:422",
      "response:422",
      "response:500",
    ]);
  });
}, 60_000);

it("uses a redirected page with the target id in place", async () => {
  await withAjax(async (view) => {
    const redirectedPage = pageAnswer(`<div id="out"><p>redirected target</p></div><p>outside</p>`);
    await view.evaluate(`press("post-save")`);
    await view.evaluate(
      `reply(${JSON.stringify(redirectedPage)}, { redirectedTo: new URL("#landed", location.href).href })`,
    );
    await idle(view, "post");
    expect(await view.evaluate(`document.getElementById("out").innerHTML`)).toBe(
      "<p>redirected target</p>",
    );
    expect(await view.evaluate("location.hash")).toBe("");
  });
}, 60_000);

it("navigates a redirected page without the target id", async () => {
  await withAjax(async (view) => {
    const redirectedPage = pageAnswer("<p>no target here</p>");
    await view.evaluate(`press("post-save")`);
    await view.evaluate(
      `reply(${JSON.stringify(redirectedPage)}, { redirectedTo: new URL("#landed", location.href).href })`,
    );
    await waitForBrowser(view, `location.hash === "#landed"`);
    expect(await view.evaluate(`document.getElementById("out").textContent`)).toBe("initial");
  });
}, 60_000);

it("follows a redirect like a native submission", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`press("post-save")`);
    await view.evaluate(`(() => {
      document.addEventListener("actual:ajax-response", () => {
        window.hashAtResponse = location.hash;
      });
      reply("", { redirectedTo: location.href.split("#")[0] + "#landed" });
    })()`);
    await waitForBrowser(view, `location.hash === "#landed"`);
    expect(await view.evaluate(`document.getElementById("out").textContent`)).toBe("initial");
    // The response is reported before the page navigates away.
    expect(await view.evaluate("hashAtResponse")).toBe("");
  });
}, 60_000);

it("follows Actual-Location without displaying the answer or fetching the destination", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      document.getElementById("post").action = "nested/save";
      press("post-save");
    })()`);
    await view.evaluate(
      `reply("<p>Ignored</p>", { headers: { "Actual-Location": "../ajax.html#server-next" } })`,
    );
    await waitForBrowser(view, `location.hash === "#server-next"`);
    expect(await view.evaluate("location.pathname.endsWith('/tests/browser/ajax.html')")).toBe(
      true,
    );
    expect(await view.evaluate("calls.length")).toBe(1);
    expect(await view.evaluate(`document.getElementById("out").textContent`)).toBe("initial");
    expect(await view.evaluate("events")).toEqual(["start:", "response:200"]);
  });
}, 60_000);

it("rejects a non-web Actual-Location scheme as an ajax error", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`press("post-save")`);
    await view.evaluate(
      `reply("", { headers: { "Actual-Location": "javascript:document.body.dataset.actualLocation='executed'" } })`,
    );
    await idle(view, "post");
    expect(await view.evaluate("events")).toEqual(["start:", "error:"]);
    expect(await view.evaluate(`document.body.dataset.actualLocation ?? null`)).toBe(null);
    expect(await view.evaluate("location.hash")).toBe("");
  });
}, 60_000);

it("ignores Actual-Location on a non-2xx answer", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`press("post-save")`);
    await view.evaluate(
      `reply("<p>Fix the form</p>", { status: 422, headers: { "Actual-Location": "#ignored" } })`,
    );
    await idle(view, "post");
    expect(await view.evaluate("location.hash")).toBe("");
    expect(await view.evaluate(`document.getElementById("out").innerHTML`)).toBe(
      "<p>Fix the form</p>",
    );
    expect(await view.evaluate("events")).toEqual(["start:", "response:422"]);
  });
}, 60_000);

it("closes the closest open dialog only on a successful answer", async () => {
  await withAjax(async (view) => {
    const open = `document.getElementById("save-dialog").open`;
    await view.evaluate(`press("dialog-save")`);
    await view.evaluate(`reply("", { status: 422 })`);
    await idle(view, "dialog-form");
    expect(await view.evaluate(open)).toBe(true);

    await view.evaluate(`press("dialog-save")`);
    await view.evaluate(`reply("")`);
    await idle(view, "dialog-form");
    expect(await view.evaluate(open)).toBe(false);
  });
}, 60_000);

it("closes the captured dialog for a submission surviving replacement", async () => {
  await withAjax(async (view) => {
    const open = `document.getElementById("queued-dialog").open`;
    await view.evaluate(
      `(() => { press("queued-dialog-save"); press("queued-dialog-next-save"); })()`,
    );
    expect(await view.evaluate("calls.length")).toBe(1);

    await view.evaluate(`reply("<p>Fix the form</p>", { status: 422 })`);
    await waitForBrowser(view, `calls.length === 2`);
    expect(await view.evaluate(open)).toBe(true);

    await view.evaluate(`reply("", { type: "text/plain" })`);
    await waitForBrowser(view, `${open} === false`);
  });
}, 60_000);

it("closes a dialog after a redirected page extraction succeeds", async () => {
  await withAjax(async (view) => {
    const dialogPage = pageAnswer(`<div id="out"><p>saved from page</p></div>`);
    await view.evaluate(`(() => {
      document.getElementById("dialog-form").dataset.ajaxTarget = "#out";
      press("dialog-save");
    })()`);
    await view.evaluate(
      `reply(${JSON.stringify(dialogPage)}, { redirectedTo: new URL("#ignored", location.href).href })`,
    );
    await waitForBrowser(view, `document.getElementById("save-dialog").open === false`);
    expect(await view.evaluate(`document.getElementById("out").innerHTML`)).toBe(
      "<p>saved from page</p>",
    );
    expect(await view.evaluate("location.hash")).toBe("");
  });
}, 60_000);

it("reports the connected target when a same-answer zone replaces its parent", async () => {
  await withAjax(async (view) => {
    const wrappedPage = pageAnswer(
      `<div id="out-wrap"><div id="out"><p>wrapped target</p></div></div>`,
    );
    await view.evaluate(`(() => {
      const out = document.getElementById("out");
      const wrap = document.createElement("div");
      wrap.id = "out-wrap";
      out.before(wrap);
      wrap.append(out);
      document.getElementById("post").dataset.ajaxRefresh = "#out-wrap";
      window.targetReports = [];
      document.addEventListener("actual:ajax-response", ({ detail }) => targetReports.push({
        connected: detail.target?.isConnected ?? false,
        id: detail.target?.id ?? null,
        text: detail.target?.textContent ?? null,
      }));
      press("post-save");
    })()`);
    await view.evaluate(`reply(${JSON.stringify(wrappedPage)})`);
    await waitForBrowser(view, `targetReports.length === 1`);
    expect(await view.evaluate("targetReports")).toEqual([
      { connected: true, id: "out", text: "wrapped target" },
    ]);
  });
}, 60_000);

it("refreshes zones from the same answer before falling back to their URLs", async () => {
  await withAjax(async (view) => {
    const zonesPage = pageAnswer(`<section id="appointments"><p>answer appointments</p></section>`);
    await view.evaluate(`(() => {
      document.getElementById("refreshing").dataset.ajaxRefresh = "#appointments, #summary, #static-zone";
      press("refreshing-save");
    })()`);
    await view.evaluate(`reply(${JSON.stringify(zonesPage)})`);
    await waitForBrowser(view, `calls.length === 2`);
    expect(await view.evaluate(`document.getElementById("appointments").innerHTML`)).toBe(
      "<p>answer appointments</p>",
    );
    expect(await view.evaluate(`document.getElementById("static-zone").textContent`)).toBe(
      "initial static",
    );
    expect(await view.evaluate("calls[1].url")).toBe("zones/summary");

    await view.evaluate(`replyAt(1, "<p>fresh summary</p>")`);
    await waitForBrowser(
      view,
      `document.getElementById("summary").innerHTML === "<p>fresh summary</p>"`,
    );
  });
}, 60_000);

it("a same-answer zone aborts its stale fallback refresh", async () => {
  await withAjax(async (view) => {
    const zonesPage = pageAnswer(`<section id="appointments"><p>answer appointments</p></section>`);
    await view.evaluate(`press("refreshing-save")`);
    await view.evaluate(`reply("")`);
    await waitForBrowser(view, `calls.length === 3`);

    await view.evaluate(`press("refreshing-save")`);
    await view.evaluate(`reply(${JSON.stringify(zonesPage)})`);
    await waitForBrowser(
      view,
      `calls.length === 5 && document.getElementById("appointments").innerHTML === "<p>answer appointments</p>"`,
    );
    expect(await view.evaluate("calls[1].aborted")).toBe(true);
    expect(await view.evaluate("calls[4].url")).toBe("zones/summary");
  });
}, 60_000);

it("a direct target update cancels a stale fallback refresh", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => { press("refreshing-save"); reply(""); })()`);
    await waitForBrowser(view, "calls.length === 3");
    await view.evaluate(`(() => {
      document.getElementById("post").dataset.ajaxTarget = "#appointments";
      press("post-save");
      reply("New appointments");
    })()`);
    await idle(view, "post");
    expect(
      await view.evaluate(
        `[calls[1].aborted, document.getElementById("appointments").textContent]`,
      ),
    ).toEqual([true, "New appointments"]);
    await idle(view, "appointments");
  });
}, 60_000);

it("refreshes selected zones from their own URLs after a success", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`press("refreshing-save")`);
    await view.evaluate(`reply("", { status: 422 })`);
    await idle(view, "refreshing");
    expect(await view.evaluate("calls.length")).toBe(1);

    await view.evaluate(`press("refreshing-save")`);
    await view.evaluate(`reply("")`);
    await waitForBrowser(view, `calls.length === 4`);
    const pending = await view.evaluate(`(() => ({
      urls: calls.slice(2).map(({ url }) => url),
      headers: calls.slice(2).map(({ init }) => init.headers["X-Requested-With"]),
      busy: [
        document.getElementById("appointments").getAttribute("aria-busy"),
        document.getElementById("summary").getAttribute("aria-busy"),
      ],
      formBusy: document.getElementById("refreshing").hasAttribute("aria-busy"),
    }))()`);
    expect(pending).toEqual({
      urls: ["zones/appointments", "zones/summary"],
      headers: ["XMLHttpRequest", "XMLHttpRequest"],
      busy: ["true", "true"],
      formBusy: false,
    });

    await view.evaluate(`replyAt(3, "<p>fresh summary</p>")`);
    await waitForBrowser(
      view,
      `document.getElementById("summary").innerHTML === "<p>fresh summary</p>"`,
    );
    await view.evaluate(`replyAt(2, "<p>fresh appointments</p>")`);
    await waitForBrowser(
      view,
      `document.getElementById("appointments").innerHTML === "<p>fresh appointments</p>"`,
    );
    expect(
      await view.evaluate(`[
        document.getElementById("appointments").getAttribute("aria-busy"),
        document.getElementById("summary").getAttribute("aria-busy"),
      ]`),
    ).toEqual([null, "false"]);
  });
}, 60_000);

it("keeps focus inside a refreshed zone", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      document.getElementById("appointments").innerHTML = '<button id="zone-action">Open</button>';
      press("refreshing-save");
    })()`);
    await clickSelector(view, "#zone-action");
    await view.evaluate(`reply("")`);
    await waitForBrowser(view, `calls.length === 3`);
    await view.evaluate(`replyAt(1, "<p>fresh appointments</p>")`);
    await waitForBrowser(view, `document.activeElement?.id === "appointments"`);
    expect(
      await view.evaluate(`document.getElementById("appointments").getAttribute("tabindex")`),
    ).toBe("-1");
    await view.evaluate(`document.getElementById("appointments").blur()`);
    await waitForBrowser(
      view,
      `document.getElementById("appointments").getAttribute("tabindex") === null`,
    );
    await view.evaluate(`replyAt(2, "<p>fresh summary</p>")`);
  });
}, 60_000);

it("keeps a refreshed focused submitter in the tab order", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      const button = document.getElementById("post-save");
      document.getElementById("post").dataset.ajaxRefresh = "#post-save";
      button.dataset.ajaxRefreshSrc = "zones/button";
    })()`);
    await clickSelector(view, "#post-save");
    await view.evaluate(`reply("")`);
    await waitForBrowser(view, `calls.length === 2`);
    await view.evaluate(`replyAt(1, "<span>fresh button</span>")`);
    await waitForBrowser(
      view,
      `document.getElementById("post-save").innerHTML === "<span>fresh button</span>"`,
    );
    expect(await view.evaluate(`document.activeElement?.id`)).toBe("post-save");
    expect(
      await view.evaluate(`document.getElementById("post-save").getAttribute("tabindex")`),
    ).toBe(null);
  });
}, 60_000);

it("does not keep a refreshed form or submitter busy", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      const form = document.getElementById("refreshing");
      form.dataset.ajaxRefresh = "#refreshing";
      form.dataset.ajaxRefreshSrc = "zones/form";
      form.setAttribute("aria-busy", "false");
      press("refreshing-save");
    })()`);
    await view.evaluate(`reply("")`);
    await waitForBrowser(view, `calls.length === 2`);
    await view.evaluate(`replyAt(1, "<p>fresh form</p>")`);
    await waitForBrowser(
      view,
      `document.getElementById("refreshing").innerHTML === "<p>fresh form</p>" &&` +
        `document.getElementById("refreshing").getAttribute("aria-busy") === "false"`,
    );
  });

  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      const button = document.getElementById("post-save");
      document.getElementById("post").dataset.ajaxRefresh = "#post-save";
      button.dataset.ajaxRefreshSrc = "zones/button";
      button.setAttribute("aria-busy", "false");
      press("post-save");
    })()`);
    await view.evaluate(`reply("")`);
    await waitForBrowser(view, `calls.length === 2`);
    await view.evaluate(`replyAt(1, "<span>fresh button</span>")`);
    await waitForBrowser(
      view,
      `document.getElementById("post-save").innerHTML === "<span>fresh button</span>" &&` +
        `document.getElementById("post-save").getAttribute("aria-busy") === "false"`,
    );
  });
}, 60_000);

it("coordinates a submission with a refresh already running on its submitter", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      const button = document.getElementById("post-save");
      document.getElementById("post").dataset.ajaxRefresh = "#post-save";
      button.dataset.ajaxRefreshSrc = "zones/button";
      button.setAttribute("aria-busy", "false");
      press("post-save");
    })()`);
    await view.evaluate(`replyAt(0, "")`);
    await waitForBrowser(view, `calls.length === 2`);

    await view.evaluate(`press("post-save")`);
    await waitForBrowser(view, `calls.length === 3`);
    await view.evaluate(`replyAt(1, "<span>fresh button</span>")`);
    await waitForBrowser(
      view,
      `document.getElementById("post-save").innerHTML === "<span>fresh button</span>"`,
    );
    await view.evaluate(`replyAt(2, "", { status: 422 })`);
    await waitForBrowser(
      view,
      `document.getElementById("post-save").getAttribute("aria-busy") === "false"`,
    );
  });
}, 60_000);

it("a failed or non-HTML refresh leaves the current region in place", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`press("refreshing-save")`);
    await view.evaluate(`reply("")`);
    await waitForBrowser(view, `calls.length === 3`);
    await view.evaluate(`replyAt(1, "<p>server failure</p>", { status: 500 })`);
    await view.evaluate(`replyAt(2, "{}", { type: "application/json" })`);
    await waitForBrowser(
      view,
      `!document.getElementById("appointments").hasAttribute("aria-busy") &&` +
        `document.getElementById("summary").getAttribute("aria-busy") === "false"`,
    );
    expect(
      await view.evaluate(`[
        document.getElementById("appointments").textContent,
        document.getElementById("summary").textContent,
      ]`),
    ).toEqual(["initial appointments", "initial summary"]);
  });
}, 60_000);

it("a newer refresh aborts the previous one without losing the busy state", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`press("refreshing-save")`);
    await view.evaluate(`reply("")`);
    await waitForBrowser(view, `calls.length === 3`);

    await view.evaluate(`press("refreshing-save")`);
    await view.evaluate(`reply("")`);
    await waitForBrowser(view, `calls.length === 6`);
    expect(
      await view.evaluate(`[
        calls[1].aborted === true,
        calls[2].aborted === true,
        document.getElementById("appointments").getAttribute("aria-busy"),
        document.getElementById("summary").getAttribute("aria-busy"),
      ]`),
    ).toEqual([true, true, "true", "true"]);

    await view.evaluate(`replyAt(4, "<p>newer appointments</p>")`);
    await view.evaluate(`replyAt(5, "<p>newer summary</p>")`);
    await waitForBrowser(
      view,
      `document.getElementById("appointments").innerHTML === "<p>newer appointments</p>" &&` +
        `document.getElementById("summary").innerHTML === "<p>newer summary</p>"`,
    );
    expect(
      await view.evaluate(`[
        document.getElementById("appointments").getAttribute("aria-busy"),
        document.getElementById("summary").getAttribute("aria-busy"),
      ]`),
    ).toEqual([null, "false"]);
  });
}, 60_000);

it("aborts the request when the form leaves the page", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`press("post-save")`);
    await view.evaluate(`document.getElementById("post").remove()`);
    await waitForBrowser(view, `calls[0].aborted === true`);
    expect(await view.evaluate("events")).toEqual(["start:"]);
  });
}, 60_000);

it("a network failure reaches actual:ajax-error", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      window.errorTarget = null;
      document.addEventListener("actual:ajax-error", ({ detail }) => {
        errorTarget = detail.target?.id ?? null;
      });
      window.fetch = () => Promise.reject(new TypeError("Failed to fetch"));
      press("post-save");
    })()`);
    await idle(view, "post");
    expect(await view.evaluate("events")).toEqual(["start:", "error:"]);
    expect(await view.evaluate("errorTarget")).toBe("out");
  });
}, 60_000);

it("composes with validation and dirty snapshots", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      const snapshots = new WeakMap();
      document.addEventListener("actual:ajax-start", ({ detail }) => {
        snapshots.set(detail.form, FormDirty.capture(detail.form));
      });
      document.addEventListener("actual:ajax-response", ({ detail }) => {
        if (detail.response.ok) FormDirty.markClean(detail.form, snapshots.get(detail.form));
      });
      window.type = (value) => {
        const email = document.getElementById("email");
        email.value = value;
        email.dispatchEvent(new Event("input", { bubbles: true }));
      };
    })()`);
    const form = `document.getElementById("checked")`;

    // Invalid: validation stops the submission before the transport sees it.
    expect(
      await view.evaluate(`(() => { press("checked-save"); return [calls.length, native]; })()`),
    ).toEqual([0, []]);

    await view.evaluate(`(() => { type("a@b.c"); press("checked-save"); type("a@b.cd"); })()`);
    await view.evaluate(`reply("")`);
    await idle(view, "checked");
    // Saved "a@b.c"; the edit made during the request is still unsaved.
    expect(await view.evaluate(`${form}.hasAttribute("data-dirty")`)).toBe(true);
    await view.evaluate(`type("a@b.c")`);
    expect(await view.evaluate(`${form}.hasAttribute("data-dirty")`)).toBe(false);
  });
}, 60_000);

// The test bundle imports ajax, and so draft, before dirty: the restored draft
// must still read as unsaved.
it("a draft survives leaving the page and returns as unsaved data", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`write("body", "Half a thought")`);
    await view.navigate("about:blank");
    await view.navigate(page);
    await load(view);
    await waitForBrowser(view, `document.getElementById("body").value === "Half a thought"`);
    expect(
      await view.evaluate(
        `[restored, document.getElementById("comment").hasAttribute("data-dirty")]`,
      ),
    ).toEqual([["comment:thread-42"], true]);
  });
}, 60_000);

it("a 422 answer re-rendering the form gets the draft back beside the server error", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => { write("body", "Too long"); press("comment-send"); })()`);
    await view.evaluate(`reply(
      '<form id="comment" action="save" method="post" data-enhance="validation dirty ajax" data-ajax-target="#thread">' +
      '<textarea id="body" name="body" data-draft="comment:thread-42" aria-invalid="true"></textarea></form>',
      { status: 422 },
    )`);
    await waitForBrowser(view, `document.getElementById("body").value === "Too long"`);
    expect(await view.evaluate(`document.getElementById("body").ariaInvalid`)).toBe("true");
  });
}, 60_000);

it("a draft does not restore into a conditionally hidden field", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      sessionStorage.setItem("actual-css:draft:answer:hidden", JSON.stringify({
        base: "",
        value: "Hidden draft",
      }));
      document.getElementById("out").innerHTML =
        '<form id="conditional-draft" data-enhance="validation dirty ajax">' +
        '<input type="radio" name="kind" value="personal" checked>' +
        '<input type="radio" id="kind-company" name="kind" value="company">' +
        '<div data-visible-when="field: \\'kind\\', eq: \\'company\\'" hidden>' +
        '<input id="hidden-draft" name="hidden" data-draft="answer:hidden">' +
        '</div></form>';
    })()`);
    await waitForBrowser(view, `document.getElementById("hidden-draft")?.disabled`);
    await view.evaluate(`Promise.resolve().then(() => null)`);

    expect(await view.evaluate(`document.getElementById("hidden-draft").value`)).toBe("");
    expect(await view.evaluate(`draft("answer:hidden")`)).toBe("Hidden draft");

    await clickSelector(view, "#kind-company");
    expect(await view.evaluate(`document.getElementById("hidden-draft").value`)).toBe("");
  });
}, 60_000);

it("a draft restores into an active field inside a hidden container", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      sessionStorage.setItem("actual-css:draft:answer:panel", JSON.stringify({
        base: "",
        value: "Panel draft",
      }));
      document.getElementById("out").innerHTML =
        '<form data-enhance="ajax"><div hidden>' +
        '<input id="panel-draft" name="panel" data-draft="answer:panel">' +
        '</div></form>';
    })()`);
    await waitForBrowser(view, `document.getElementById("panel-draft")?.value === "Panel draft"`);
    expect(await view.evaluate(`document.getElementById("panel-draft").disabled`)).toBe(false);
    expect(await view.evaluate(`restored`)).toContain("answer:panel");
  });
}, 60_000);

it("a draft still restores into the hidden source textarea of an editor", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      sessionStorage.setItem("actual-css:draft:answer:editor", JSON.stringify({
        base: "",
        value: "Editor draft",
      }));
      document.getElementById("out").innerHTML =
        '<form data-enhance="ajax"><textarea id="editor-source" name="body" data-draft="answer:editor" hidden></textarea></form>';
    })()`);
    await waitForBrowser(
      view,
      `document.getElementById("editor-source")?.value === "Editor draft"`,
    );
    expect(await view.evaluate(`restored`)).toContain("answer:editor");
  });
}, 60_000);

it("a 422 re-render composes conditions, drafts, validation, dirty and reset", async () => {
  await withAjax(async (view) => {
    const answer = [
      '<form id="conditional-answer" action="save" method="post" data-enhance="validation dirty ajax" data-ajax-target="#card">',
      '<input type="radio" name="kind" value="personal" checked>',
      '<input type="radio" name="kind" value="company">',
      "<div data-visible-when=\"field: 'kind', eq: 'personal'\">",
      '<textarea id="answer-note" name="note" data-draft="answer:note" aria-invalid="true" aria-describedby="answer-note-error"></textarea>',
      '<span id="answer-note-error" data-field-error>Note rejected.</span>',
      "</div>",
      "<div data-visible-when=\"field: 'kind', eq: 'company'\" hidden>",
      '<input id="answer-company" name="company" data-draft="answer:company" aria-invalid="true" aria-describedby="answer-company-error">',
      '<span id="answer-company-error" data-field-error>Company rejected.</span>',
      "</div>",
      '<button id="answer-save" type="submit">Save</button>',
      '<button id="answer-reset" type="reset">Reset</button>',
      "</form>",
    ].join("");

    await view.evaluate(`(() => {
      sessionStorage.setItem("actual-css:draft:answer:note", JSON.stringify({
        base: "",
        value: "Visible draft",
      }));
      sessionStorage.setItem("actual-css:draft:answer:company", JSON.stringify({
        base: "",
        value: "Hidden draft",
      }));
    })()`);
    await clickSelector(view, "#swap-save");
    await view.evaluate(`reply(${JSON.stringify(answer)}, { status: 422 })`);
    await waitForBrowser(view, `document.getElementById("answer-note")?.value === "Visible draft"`);

    const state = await view.evaluate(`(() => ({
      active: document.activeElement.id,
      company: document.getElementById("answer-company").value,
      companyInvalid: document.getElementById("answer-company").hasAttribute("aria-invalid"),
      companyError: document.getElementById("answer-company-error").textContent,
      companyDisabled: document.getElementById("answer-company").disabled,
      dirty: document.getElementById("conditional-answer").hasAttribute("data-dirty"),
      noteInvalid: document.getElementById("answer-note").hasAttribute("aria-invalid"),
    }))()`);
    expect(state).toEqual({
      active: "answer-note",
      company: "",
      companyInvalid: false,
      companyError: "",
      companyDisabled: true,
      dirty: true,
      noteInvalid: true,
    });

    await clickSelector(view, "#answer-reset");
    await waitForBrowser(
      view,
      `!document.getElementById("conditional-answer").hasAttribute("data-dirty")`,
    );
    const reset = await view.evaluate(`(() => ({
      companyDisabled: document.getElementById("answer-company").disabled,
      draft: draft("answer:note"),
      invalid: document.querySelectorAll("#conditional-answer [aria-invalid]").length,
    }))()`);
    expect(reset).toEqual({ companyDisabled: true, draft: null, invalid: 0 });
  });
}, 60_000);

it("a rendered server error gives way to the current native constraint message", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => { write("body", "A comment"); press("comment-send"); })()`);
    await view.evaluate(`reply(
      '<form id="comment" data-enhance="validation">' +
      '<input id="email" type="email" required value="taken@example.com" aria-invalid="true" aria-describedby="email-error">' +
      '<span class="field-error" id="email-error">Already taken.</span></form>',
      { status: 422 },
    )`);
    await waitForBrowser(view, 'document.querySelector("#comment[novalidate] #email")');
    const message = 'document.getElementById("email-error").textContent';
    const nativeMessage = 'document.getElementById("email").validationMessage';
    expect(await view.evaluate(message)).toBe("Already taken.");

    await view.evaluate('write("email", "")');
    const required = await view.evaluate(nativeMessage);
    expect(required).not.toBe("");
    expect(await view.evaluate(message)).toBe(required);

    await view.evaluate('write("email", "broken")');
    const mismatch = await view.evaluate(nativeMessage);
    expect(mismatch).not.toBe(required);
    expect(await view.evaluate(message)).toBe(mismatch);

    await view.evaluate('write("email", "new@example.com")');
    expect(await view.evaluate(message)).toBe("");
  });
}, 60_000);

it("a 422 echo keeps later edits against the original server value", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      document.getElementById("edit").dataset.ajaxTarget = "#message";
      write("edit-body", "Rejected");
      press("edit-save");
      write("edit-body", "Later");
      reply('<form data-enhance="ajax"><textarea id="edit-body" name="body" data-draft="message:7" aria-invalid="true">Rejected</textarea></form>', {status: 422});
    })()`);
    await waitForBrowser(view, 'events.includes("response:422")');
    expect(
      await view.evaluate(`[document.getElementById("edit-body").value, draft("message:7")]`),
    ).toEqual(["Later", "Later"]);
    await view.evaluate(`write("edit-body", "Edited again")`);
    await view.evaluate(rerenderEdit("Original"));
    await waitForBrowser(view, 'document.getElementById("edit-body").value === "Edited again"');
  });
}, 60_000);

// A preview echoes the sent text as the field's new default, and saves nothing:
// a later visit renders the original value again and must find the draft.
it("a 2xx to a data-draft-keep submitter keeps the draft until a real save", async () => {
  await withAjax(async (view) => {
    const body = `document.getElementById("edit-body").value`;
    const answer = (text) =>
      `reply('<form id="edit" action="save" method="post" data-enhance="ajax" data-ajax-target="#message">' +
        '<textarea id="edit-body" name="body" data-draft="message:7">${text}</textarea>' +
        '<button id="edit-preview" type="submit" data-draft-keep>Preview</button>' +
        '<button id="edit-save" type="submit">Save</button></form>')`;
    await view.evaluate(`(() => {
      document.getElementById("edit").dataset.ajaxTarget = "#message";
      document.getElementById("edit-save").dataset.draftKeep = "";
      write("edit-body", "Previewed");
      press("edit-save");
    })()`);
    await view.evaluate(answer("Previewed"));
    await waitForBrowser(view, `events.length === 2`);
    expect(await view.evaluate(`[${body}, draft("message:7")]`)).toEqual([
      "Previewed",
      "Previewed",
    ]);

    // A second preview, edited while it runs, still knows the original value.
    await view.evaluate(`(() => {
      write("edit-body", "Second");
      press("edit-preview");
      write("edit-body", "Third");
    })()`);
    await view.evaluate(answer("Second"));
    await waitForBrowser(view, `events.length === 4 && ${body} === "Third"`);
    await view.evaluate(rerenderEdit("Original"));
    await waitForBrowser(view, `${body} === "Third"`);

    // The other submitter saves: nothing comes back.
    await view.evaluate(`(() => {
      document.getElementById("edit").dataset.ajaxTarget = "#message";
      press("edit-save");
    })()`);
    await view.evaluate(answer("Original"));
    await waitForBrowser(view, `events.length === 6`);
    expect(await view.evaluate(`[${body}, draft("message:7")]`)).toEqual(["Original", null]);
  });
}, 60_000);

it("a 2xx answer discards what was sent, not what was typed during the request", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => { write("body", "First"); press("comment-send"); })()`);
    await view.evaluate(`reply('<form id="comment" action="save" method="post" data-enhance="ajax">' +
      '<textarea id="body" name="body" data-draft="comment:thread-42"></textarea></form>')`);
    await waitForBrowser(view, `events.includes("response:200")`);
    // The re-rendered form stays empty: nothing was left to restore.
    expect(
      await view.evaluate(`[draft("comment:thread-42"), document.getElementById("body").value]`),
    ).toEqual([null, ""]);

    await view.evaluate(
      `(() => { write("edit-body", "Sent"); press("edit-save"); write("edit-body", "Sent, then more"); })()`,
    );
    await view.evaluate(`reply("")`);
    await idle(view, "edit");
    expect(await view.evaluate(`draft("message:7")`)).toBe("Sent, then more");
  });
}, 60_000);

// After a save, the server renders the sent text in an edit form: a draft
// begun from the older value still belongs to the field.
it("after a 2xx, the sent value is a server value the draft may return to", async () => {
  await withAjax(async (view) => {
    const body = `document.getElementById("edit-body").value`;
    await view.evaluate(
      `(() => { write("edit-body", "Sent"); press("edit-save"); write("edit-body", "Sent, then more"); })()`,
    );
    await view.evaluate(`reply("")`);
    await idle(view, "edit");
    await view.evaluate(rerenderEdit("Sent"));
    await waitForBrowser(view, `${body} === "Sent, then more"`);

    // The form stays in place: the next edits start from the sent value too.
    await view.evaluate(`(() => { write("edit-body", "Again"); press("edit-save"); })()`);
    await view.evaluate(`reply("")`);
    await idle(view, "edit");
    await view.evaluate(`write("edit-body", "Again, and more")`);
    await view.evaluate(rerenderEdit("Again"));
    await waitForBrowser(view, `${body} === "Again, and more"`);

    // Typing the saved text back leaves no draft.
    await view.evaluate(`write("edit-body", "Again")`);
    expect(await view.evaluate(`draft("message:7")`)).toBeNull();
  });
}, 60_000);

it("an error status or a network failure keeps the draft", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => { write("edit-body", "Unsent"); press("edit-save"); })()`);
    await view.evaluate(`reply("", { status: 500 })`);
    await idle(view, "edit");
    await view.evaluate(`(() => {
      window.fetch = () => Promise.reject(new TypeError("Failed to fetch"));
      press("edit-save");
    })()`);
    await idle(view, "edit");
    expect(await view.evaluate("events")).toEqual(["start:", "response:500", "start:", "error:"]);
    expect(await view.evaluate(`draft("message:7")`)).toBe("Unsent");
  });
}, 60_000);

it("a 2xx keeps the drafts of fields the form did not send", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      document.getElementById("edit").insertAdjacentHTML("beforeend",
        '<textarea id="unnamed" data-draft="note:unnamed"></textarea>' +
        '<fieldset disabled><textarea id="off" name="off" data-draft="note:off"></textarea></fieldset>');
    })()`);
    await view.evaluate(`(() => {
      write("unnamed", "Mine"); write("off", "Mine too"); write("edit-body", "Sent");
      press("edit-save"); reply("");
    })()`);
    await idle(view, "edit");
    expect(
      await view.evaluate(`[draft("note:unnamed"), draft("note:off"), draft("message:7")]`),
    ).toEqual(["Mine", "Mine too", null]);
  });
}, 60_000);

it("a 2xx only clears drafts whose name and value survived formdata", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      const form = document.getElementById("edit");
      form.insertAdjacentHTML("beforeend",
        '<textarea id="extra" name="body" data-draft="extra"></textarea>' +
        '<textarea id="removed" name="other" data-draft="removed"></textarea>');
      form.addEventListener("formdata", ({formData}) => {
        formData.delete("other");
        formData.set("body", "Sent");
      });
    })()`);
    await view.evaluate(`(() => {
      write("edit-body", "Sent");
      write("extra", "Replaced");
      write("removed", "Omitted");
      press("edit-save");
      reply("");
    })()`);
    await idle(view, "edit");
    expect(await view.evaluate(`[draft("message:7"), draft("extra"), draft("removed")]`)).toEqual([
      null,
      "Replaced",
      "Omitted",
    ]);
  });
}, 60_000);

it("keeps text fields only, even when a type changes later", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      window.warnings = [];
      console.warn = (message) => warnings.push(message);
      window.types = ["text", "search", "email", "url", "tel", "password", "hidden", "file"];
      document.getElementById("edit").insertAdjacentHTML("beforeend",
        types.map((type) => '<input id="t-' + type + '" type="' + type + '" name="' + type + '" data-draft="t:' + type + '">').join(""));
    })()`);
    // Warnings come from the same pass that wires the accepted fields.
    await waitForBrowser(view, `warnings.length === 3`);
    const stored = await view.evaluate(`(() => {
      for (const type of types.slice(0, 6)) write("t-" + type, "x@y.z");
      return types.filter((type) => draft("t:" + type) !== null);
    })()`);
    expect(stored).toEqual(["text", "search", "email", "url", "tel"]);

    await view.evaluate(`(() => {
      document.getElementById("t-text").type = "password";
      write("t-text", "secret");
    })()`);
    expect(await view.evaluate(`draft("t:text")`)).toBe("x@y.z");
  });
}, 60_000);

it("a native submission discards the draft unless canceled; a dialog submission keeps it", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => { write("body", "Kept"); press("comment-close"); })()`);
    expect(await view.evaluate(`draft("comment:thread-42")`)).toBe("Kept");

    // The harness's window listener cancels after ajax has seen the submission.
    // One task is the contract: the discard waits one, to see a late cancel.
    await view.evaluate(`press("comment-away")`);
    await view.evaluate(`new Promise((resolve) => setTimeout(resolve))`);
    expect(await view.evaluate(`draft("comment:thread-42")`)).toBe("Kept");

    await view.evaluate(`(() => { letThrough = true; press("comment-away"); })()`);
    await waitForBrowser(view, `draft("comment:thread-42") === null`);
    expect(await view.evaluate("native")).toEqual([true, true, true]);

    // A navigation that replaces the page before the task runs still discards.
    const beforeTask = await view.evaluate(`(() => {
      write("body", "Sent natively");
      press("comment-away");
      dispatchEvent(new PageTransitionEvent("pagehide"));
      return draft("comment:thread-42");
    })()`);
    expect(beforeTask).toBeNull();
  });
}, 60_000);

it("a native submission keeps a draft omitted by formdata", async () => {
  await withAjax(async (view) => {
    const kept = await view.evaluate(`(() => {
      write("body", "Local only");
      document.getElementById("comment").addEventListener("formdata", ({ formData }) => formData.delete("body"));
      letThrough = true;
      press("comment-away");
      dispatchEvent(new PageTransitionEvent("pagehide"));
      return draft("comment:thread-42");
    })()`);
    expect(kept).toBe("Local only");
  });
}, 60_000);

it("a draft gives way to a server value that changed since it began", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`write("edit-body", "Original, edited")`);
    await view.evaluate(rerenderEdit("Original"));
    await waitForBrowser(view, `document.getElementById("edit-body").value === "Original, edited"`);

    await view.evaluate(rerenderEdit("Changed elsewhere"));
    await waitForBrowser(view, `draft("message:7") === null`);
    expect(await view.evaluate(`document.getElementById("edit-body").value`)).toBe(
      "Changed elsewhere",
    );
  });
}, 60_000);

it("going back to the server value, by hand or by reset, removes the draft", async () => {
  await withAjax(async (view) => {
    await view.evaluate(
      `(() => { write("edit-body", "Edited"); write("edit-body", "Original"); })()`,
    );
    expect(await view.evaluate(`draft("message:7")`)).toBeNull();
    await view.evaluate(
      `(() => { write("edit-body", "Edited"); document.getElementById("edit").reset(); })()`,
    );
    await waitForBrowser(view, `draft("message:7") === null`);
  });
}, 60_000);

it("data-draft outside an ajax form warns and stores nothing", async () => {
  await withAjax(async (view) => {
    await view.evaluate(`(() => {
      window.warnings = [];
      console.warn = (message) => warnings.push(message);
      document.body.insertAdjacentHTML("beforeend",
        '<form action="save" method="post"><textarea id="loose" data-draft="loose"></textarea></form>');
    })()`);
    await waitForBrowser(view, `warnings.length === 1`);
    await view.evaluate(`write("loose", "Lost")`);
    expect(await view.evaluate(`draft("loose")`)).toBeNull();
  });
}, 60_000);
