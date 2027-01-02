import { expect } from "bun:test";
import { fixtureUrl, waitForBrowser } from "../../scripts/utils/browser.js";
import { browserSuite } from "./browser-suite.js";

const { it, clickSelector, withBrowserPage } = await browserSuite();

// Exercise the source without depending on a rebuilt distribution bundle.
const bundle = await Bun.build({ entrypoints: ["src/js/full.js"], format: "iife", write: false });
if (!bundle.success) throw new AggregateError(bundle.logs, "Conditions test bundle failed");
const source = await bundle.outputs[0].text();

const harness = `
  window.form = document.getElementById("register");
  window.byId = (id) => document.getElementById(id);
  window.shown = (id) => byId(id).checkVisibility();
  window.data = (el = form) => Object.fromEntries(new FormData(el));
  window.warnings = [];
  console.warn = (message) => warnings.push(message);
  // Last in line: records what the browser would send, without leaving.
  window.sent = [];
  window.addEventListener("submit", (event) => {
    if (!event.defaultPrevented) sent.push(data(event.target));
    event.preventDefault();
  });
  window.write = (id, value) => {
    byId(id).value = value;
    byId(id).dispatchEvent(new Event("input", { bubbles: true }));
  };
`;

// `before` runs ahead of the module, so it shapes the initial markup.
const withForm = (run, before = "") =>
  withBrowserPage(fixtureUrl("tests/browser/conditions.html"), async (view) => {
    await view.evaluate(`(() => { ${harness}; ${before}; ${source} })()`);
    await run(view);
  });

it("a hidden required field is not sent and does not block the submission", async () => {
  await withForm(async (view) => {
    expect(await view.evaluate(`shown("company-part")`)).toBe(false);
    await clickSelector(view, "#submit");
    expect(await view.evaluate("sent")).toEqual([{ "registration[type]": "personal" }]);
  });
});

it("a shown field is validated, then sent", async () => {
  await withForm(async (view) => {
    await clickSelector(view, "#company");
    expect(await view.evaluate(`shown("company-part")`)).toBe(true);
    await clickSelector(view, "#submit");
    expect(await view.evaluate("sent")).toEqual([]);
    expect(await view.evaluate("document.activeElement.id")).toBe("company-name");

    await view.evaluate(`write("company-name", "ACME")`);
    await clickSelector(view, "#submit");
    // "locked" stays out: the author disabled it, not the condition.
    expect(await view.evaluate("sent")).toEqual([
      { "registration[type]": "company", company: "ACME", country: "FR", plan: "team" },
    ]);
  });
});

it("a hidden field loses what was typed and returns to its default", async () => {
  await withForm(async (view) => {
    await clickSelector(view, "#company");
    await view.evaluate(`write("company-name", "ACME"), write("plan", "enterprise")`);
    await clickSelector(view, "#billing");
    await clickSelector(view, "#personal");
    expect(await view.evaluate("data()")).toEqual({ "registration[type]": "personal" });

    await clickSelector(view, "#company");
    expect(await view.evaluate("data()")).toEqual({
      "registration[type]": "company",
      company: "",
      country: "FR",
      plan: "team",
    });
  });
});

it("a hidden field drops its validation error", async () => {
  await withForm(async (view) => {
    await clickSelector(view, "#company");
    await clickSelector(view, "#submit");
    expect(await view.evaluate(`form.querySelectorAll("[aria-invalid]").length`)).toBe(1);
    await clickSelector(view, "#personal");
    expect(await view.evaluate(`form.querySelectorAll("[aria-invalid]").length`)).toBe(0);
    await clickSelector(view, "#submit");
    expect(await view.evaluate("sent.length")).toBe(1);
  });
});

it("a hidden custom-rule error does not block the corrected reopened field", async () => {
  await withForm(async (view) => {
    await clickSelector(view, "#company");
    await view.evaluate(`byId("plan").dataset.validationRules = "digits", write("plan", "abc")`);
    await clickSelector(view, "#submit");
    expect(await view.evaluate(`byId("plan").validity.customError`)).toBe(true);

    await clickSelector(view, "#personal");
    expect(await view.evaluate(`byId("plan").hasAttribute("aria-invalid")`)).toBe(false);

    await clickSelector(view, "#company");
    await view.evaluate(`write("company-name", "ACME"), write("plan", "123")`);
    expect(await view.evaluate(`byId("plan").validity.customError`)).toBe(false);
    await clickSelector(view, "#submit");
    expect(await view.evaluate("sent")).toEqual([
      { "registration[type]": "company", company: "ACME", country: "FR", plan: "123" },
    ]);
  });
});

it("a hidden foreign error keeps its cause but not its feedback", async () => {
  await withForm(async (view) => {
    await clickSelector(view, "#company");
    await view.evaluate(`byId("plan").setAttribute("aria-describedby", "plan-error"),
      byId("plan").insertAdjacentHTML("afterend", '<span id="plan-error" data-field-error></span>'),
      byId("plan").setCustomValidity("Choose a valid date.")`);
    await clickSelector(view, "#submit");
    expect(await view.evaluate(`byId("plan-error").textContent`)).toBe("Choose a valid date.");

    await clickSelector(view, "#personal");
    expect(await view.evaluate(`byId("plan").validity.customError`)).toBe(true);
    expect(await view.evaluate(`byId("plan").hasAttribute("aria-invalid")`)).toBe(false);
    expect(await view.evaluate(`byId("plan-error").textContent`)).toBe("");

    await clickSelector(view, "#company");
    await view.evaluate(`write("company-name", "ACME")`);
    await clickSelector(view, "#submit");
    expect(await view.evaluate("sent")).toEqual([]);
    expect(await view.evaluate(`byId("plan-error").textContent`)).toBe("Choose a valid date.");
  });
});

// The parts can also change without an input event reaching validation.
for (const [path, act] of [
  ["change", `byId("company").dispatchEvent(new Event("change", { bubbles: true }))`],
  ["submit", "form.requestSubmit()"],
]) {
  it(`a field hidden on ${path} alone drops its validation error`, async () => {
    await withForm(async (view) => {
      await clickSelector(view, "#company");
      await clickSelector(view, "#submit");
      await view.evaluate(`((byId("personal").checked = true), ${act})`);
      expect(await view.evaluate(`shown("company-part")`)).toBe(false);
      expect(await view.evaluate(`form.querySelectorAll("[aria-invalid]").length`)).toBe(0);
    });
  });
}

it("a field hidden without an event of its form drops its validation error", async () => {
  await withForm(async (view) => {
    await clickSelector(view, "#company");
    await clickSelector(view, "#submit");
    await view.evaluate(`byId("personal").checked = true`);
    await view.evaluate(`window.dispatchEvent(new PageTransitionEvent("pageshow"))`);
    expect(await view.evaluate(`form.querySelectorAll("[aria-invalid]").length`)).toBe(0);
  });
});

it("an error rendered in a part hidden on load does not come back with it", async () => {
  await withForm(async (view) => {
    await clickSelector(view, "#company");
    expect(await view.evaluate(`byId("company-name").hasAttribute("aria-invalid")`)).toBe(false);
    await clickSelector(view, "#submit");
    expect(await view.evaluate("sent.length")).toBe(1);
  }, `byId("company-name").setAttribute("value", "ACME"); byId("company-name").setAttribute("aria-invalid", "true")`);
});

it("an error on a disabled field still on screen stays", async () => {
  await withForm(async (view) => {
    await clickSelector(view, "#company");
    await clickSelector(view, "#submit");
    await view.evaluate(`((byId("company-name").disabled = true), write("plan", "solo"))`);
    expect(await view.evaluate(`byId("company-name").getAttribute("aria-invalid")`)).toBe("true");
  });
});

it("a control inserted into a hidden part is disabled", async () => {
  await withForm(async (view) => {
    await view.evaluate(
      `byId("company-part").insertAdjacentHTML("beforeend", '<p><input id="late" name="late" value="x" required></p>')`,
    );
    await waitForBrowser(view, `byId("late").disabled`);
    expect(await view.evaluate("data()")).toEqual({ "registration[type]": "personal" });
    await clickSelector(view, "#company");
    expect(await view.evaluate(`byId("late").disabled`)).toBe(false);
  });
});

it("a control of another form in a hidden part is not sent with that form", async () => {
  await withForm(async (view) => {
    await view.evaluate(`byId("other").requestSubmit()`);
    expect(await view.evaluate("sent")).toEqual([{ a: "1" }]);
  }, `form.insertAdjacentHTML("afterend", '<form id="other"><input name="a" value="1"></form>'); byId("plan").setAttribute("form", "other")`);
});

it("a source inserted later applies its condition", async () => {
  await withForm(
    async (view) => {
      expect(await view.evaluate(`shown("part")`)).toBe(true);
      await view.evaluate(
        `form.insertAdjacentHTML("beforeend", '<p><input name="late" value="x"></p>')`,
      );
      await waitForBrowser(view, `!shown("part")`);
    },
    `form.insertAdjacentHTML("beforeend", \`
      <p id="part" data-visible-when="field: 'late', eq: 'y'">x</p>\`)`,
  );
});

it("chained and nested conditions follow their source", async () => {
  await withForm(async (view) => {
    await clickSelector(view, "#company");
    await clickSelector(view, "#billing");
    expect(await view.evaluate(`shown("billing-part")`)).toBe(true);
    await view.evaluate(`write("country", "BE")`);
    expect(await view.evaluate(`shown("vat-part")`)).toBe(true);

    // Hides the country, which the VAT part outside the fieldset reads.
    await clickSelector(view, "#personal");
    expect(await view.evaluate(`shown("vat-part")`)).toBe(false);
    expect(await view.evaluate(`byId("address").disabled`)).toBe(true);

    // The parent is back, but its own condition no longer holds.
    await clickSelector(view, "#company");
    expect(await view.evaluate(`byId("address").disabled`)).toBe(true);
    expect(await view.evaluate("warnings")).toEqual([]);
  });
});

it("reset reapplies the conditions", async () => {
  await withForm(async (view) => {
    await clickSelector(view, "#company");
    await clickSelector(view, "#reset");
    await waitForBrowser(view, `!shown("company-part")`);
    expect(await view.evaluate("data()")).toEqual({ "registration[type]": "personal" });
  });
});

it("dirty ignores the initial state and a round trip", async () => {
  const dirty = `form.hasAttribute("data-dirty")`;
  await withForm(async (view) => {
    expect(await view.evaluate(dirty)).toBe(false);
    await clickSelector(view, "#company");
    expect(await view.evaluate(dirty)).toBe(true);
    await view.evaluate(`write("company-name", "ACME")`);
    await clickSelector(view, "#personal");
    expect(await view.evaluate(dirty)).toBe(false);
  });
});

it("an inserted form starts with its conditions applied and clean", async () => {
  await withForm(async (view) => {
    await view.evaluate(`(() => {
      const next = document.createElement("div");
      next.innerHTML = '<form id="next" data-enhance="dirty"><input name="a" value="1">' +
        '<p id="part" data-visible-when="field: \\'a\\', eq: 2"><input name="b" value="x"></p></form>';
      form.replaceWith(next);
    })()`);
    await waitForBrowser(view, `!shown("part")`);
    const state = await view.evaluate(`(() => {
      const next = byId("next");
      // Any edit makes dirty compare again with its baseline.
      next.elements.a.dispatchEvent(new Event("input", { bubbles: true }));
      return { data: data(next), dirty: next.hasAttribute("data-dirty") };
    })()`);
    expect(state).toEqual({ data: { a: "1" }, dirty: false });
  });
});

it("a value set without an event is caught at submission", async () => {
  await withForm(async (view) => {
    await clickSelector(view, "#company");
    await view.evaluate(`write("company-name", "ACME"), (byId("personal").checked = true)`);
    await clickSelector(view, "#submit");
    expect(await view.evaluate("sent")).toEqual([{ "registration[type]": "personal" }]);
  });
});

// Chromium restores the values of a page reached with Back before pageshow,
// without an event the module could hear.
it("values restored by the browser are read at pageshow", async () => {
  await withForm(async (view) => {
    await view.evaluate(`byId("company").checked = true`);
    await view.evaluate(`window.dispatchEvent(new PageTransitionEvent("pageshow"))`);
    expect(await view.evaluate(`shown("company-part")`)).toBe(true);
  });
});

it("dirty follows a visibility change restored without an input event", async () => {
  await withForm(async (view) => {
    expect(await view.evaluate(`form.hasAttribute("data-dirty")`)).toBe(false);
    await view.evaluate(`byId("company").checked = true`);
    await view.evaluate(`window.dispatchEvent(new PageTransitionEvent("pageshow"))`);
    expect(await view.evaluate(`shown("company-part")`)).toBe(true);
    expect(await view.evaluate(`form.hasAttribute("data-dirty")`)).toBe(true);
  });
});

it("eq and neq read a group as a selection", async () => {
  await withForm(
    async (view) => {
      const parts = `[shown("eq"), shown("neq")]`;
      expect(await view.evaluate(parts)).toEqual([false, true]);
      await clickSelector(view, "#b");
      expect(await view.evaluate(parts)).toEqual([true, false]);
    },
    `form.insertAdjacentHTML("beforeend", \`
      <input type="checkbox" name="s[]" value="a" checked><input type="checkbox" id="b" name="s[]" value="b">
      <p id="eq" data-visible-when="field: 's[]', eq: 'b'">eq</p>
      <p id="neq" data-visible-when='{"field":"s[]","neq":"b"}'>neq</p>\`)`,
  );
});

it("a mistake warns and stays visible, a cycle ends", async () => {
  await withForm(
    async (view) => {
      expect(await view.evaluate(`["syntax", "operator", "operand", "typo"].map(shown)`)).toEqual([
        true,
        true,
        true,
        true,
      ]);
      const warnings = await view.evaluate("warnings");
      expect(warnings.filter((text) => text.startsWith("Invalid"))).toHaveLength(3);
      expect(warnings.some((text) => text.includes(`no field named "typo"`))).toBe(true);
      expect(warnings.some((text) => text.includes("depend on each other"))).toBe(true);
    },
    `form.insertAdjacentHTML("beforeend", \`
      <p id="syntax" data-visible-when="field: a">x</p>
      <p id="operator" data-visible-when="field: 'plan', gt: 2">x</p>
      <p id="operand" data-visible-when="field: 'plan', filled: 'true'">x</p>
      <p id="typo" data-visible-when="field: 'typo', eq: 'x'">x</p>
      <p data-visible-when="field: 'loop', neq: 'x'"><input name="loop" value="x"></p>\`)`,
  );
});
