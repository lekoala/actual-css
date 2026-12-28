/*
 * Conditions — shows a part of a form when another field has a given value.
 *
 *   <div data-visible-when="field: 'account_type', eq: 'company'">…</div>
 *
 * field is the name of a control of the same form. Operators, all of which
 * must hold: eq and neq compare one value (for a checkbox group or a multiple
 * select, whether it is among the selected ones), filled takes true or false.
 *
 * A hidden part does not exist for the form: its controls are disabled, so
 * they are neither submitted nor validated, and return to their HTML default
 * value, so nothing typed comes back later. Other conditions read them as
 * empty. A malformed condition, or a field the form does not have, warns and
 * leaves the element visible.
 *
 * The module owns `hidden` on the element. It reacts to input and change: code
 * that sets a value dispatches one of them. The form dispatches
 * actual:visible-change ({ form }) after controls were enabled or disabled.
 *
 * Accepted limit: the form structure is stable. Insertions are followed, moved
 * controls and removed sources are not.
 */

import enhance from "./enhance.js";
import { EVENTS } from "./events.js";
import { formElements } from "./form-submission.js";
import { dispatchInput } from "./input.js";
import { parseConfig } from "./parse-config.js";

const SELECTOR = "[data-visible-when]";
const HIDDEN = `${SELECTOR}[hidden]`;

const OPERATORS = {
  eq: (values, expected) => values.includes(String(expected)),
  neq: (values, expected) => !values.includes(String(expected)),
  filled: (values, expected) => values.some((value) => value !== "") === expected,
};

// Parsed once per element, like every setup-time attribute; null is malformed.
const conditions = new WeakMap();
const missingWarned = new WeakSet();
// Controls of a hidden part, with whether the author had disabled them.
const inactive = new WeakMap();

function parseCondition(el) {
  try {
    const { field, ...tests } = parseConfig(el.dataset.visibleWhen);
    const operators = Object.keys(tests);
    if (
      field &&
      operators.length &&
      operators.every((name) => Object.hasOwn(OPERATORS, name)) &&
      (tests.filled === undefined || typeof tests.filled === "boolean")
    ) {
      return { field, tests: Object.entries(tests) };
    }
  } catch {
    // Same outcome as an unknown operator or a filled that is not a boolean.
  }
  console.warn(`Invalid data-visible-when="${el.dataset.visibleWhen}"`, el);
  return null;
}

function controlsNamed(form, name) {
  return [...formElements(form)].filter((control) => control.getAttribute("name") === name);
}

function valuesOf(controls) {
  return controls.flatMap((control) => {
    if (control.closest(HIDDEN)) return [];
    if (control.localName === "select") {
      return Array.from(control.selectedOptions, (option) => option.value);
    }
    const checkable = control.type === "checkbox" || control.type === "radio";
    return checkable && !control.checked ? [] : [control.value ?? ""];
  });
}

function matches(form, el) {
  if (!conditions.has(el)) conditions.set(el, parseCondition(el));
  const condition = conditions.get(el);
  if (!condition) return true;
  const controls = controlsNamed(form, condition.field);
  if (!controls.length) {
    // Not cached as malformed: the field can be inserted later.
    if (!missingWarned.has(el)) {
      missingWarned.add(el);
      console.warn(`data-visible-when: no field named "${condition.field}" in the form.`, el);
    }
    return true;
  }
  const values = valuesOf(controls);
  return condition.tests.every(([name, expected]) => OPERATORS[name](values, expected));
}

function stateOf(control) {
  return control.localName === "select"
    ? Array.from(control.options, (option) => option.selected).join()
    : `${control.checked} ${control.value}`;
}

// The default, not an empty value: a select has none, and clearing would
// destroy the values the server rendered in a part hidden on load.
function restoreDefault(control) {
  const before = stateOf(control);
  if (control.localName === "select") {
    for (const option of control.options) option.selected = option.defaultSelected;
  } else if (control.type === "checkbox" || control.type === "radio") {
    control.checked = control.defaultChecked;
  } else if ("defaultValue" in control) {
    control.value = control.defaultValue;
  }
  return stateOf(control) !== before;
}

function sync(form) {
  const elements = [...form.querySelectorAll(SELECTOR)];

  // Hiding a part can change what another condition reads, before or after it
  // in the document: repeat until stable. A chain settles in one pass per
  // element, plus the pass that sees no change; only a cycle needs more.
  let settled = false;
  for (let pass = 0; !settled && pass <= elements.length; pass++) {
    settled = true;
    for (const el of elements) {
      const hidden = !matches(form, el);
      if (hidden === el.hidden) continue;
      el.hidden = hidden;
      settled = false;
    }
  }
  if (!settled) console.warn("data-visible-when: conditions depend on each other.", form);

  // Also without any condition in this form: form="…" can tie it to a control in
  // a hidden part of another one.
  let toggled = false;
  const changed = [];
  for (const control of formElements(form)) {
    const hidden = control.closest(HIDDEN) !== null;
    if (hidden === inactive.has(control)) continue;
    toggled = true;
    if (hidden) {
      inactive.set(control, control.hasAttribute("disabled"));
      control.setAttribute("disabled", "");
      if (restoreDefault(control)) changed.push(control);
    } else {
      if (!inactive.get(control)) control.removeAttribute("disabled");
      inactive.delete(control);
    }
  }
  if (!toggled) return;
  form.dispatchEvent(new CustomEvent(EVENTS.visibleChange, { bubbles: true, detail: { form } }));
  // Once the form is consistent, for what mirrors a value: range, drafts.
  for (const control of changed) dispatchInput(control);
}

const formOf = (el) => (el.localName === "form" ? el : (el.form ?? el.closest("form")));

function syncFrom(el) {
  const form = formOf(el);
  if (form) sync(form);
  else if (el.matches(SELECTOR)) console.warn("data-visible-when needs a form.", el);
}

// One pass per form, however many of its controls were inserted.
const queued = new Set();
function syncLater(control) {
  const form = formOf(control);
  if (!form || queued.has(form)) return;
  queued.add(form);
  queueMicrotask(() => {
    queued.delete(form);
    sync(form);
  });
}

if (typeof document !== "undefined") {
  // Capture on the document runs before the listeners of the form, so
  // validation, dirty and ajax all see the updated form. submit covers values
  // set by code without an event.
  for (const type of ["input", "change", "submit"]) {
    document.addEventListener(type, ({ target }) => syncFrom(target), true);
  }
  // reset fires before the controls revert; a task runs after.
  document.addEventListener("reset", ({ target }) => setTimeout(() => syncFrom(target)), true);
  // Going back, Chromium restores the values after this module ran, silently.
  window.addEventListener("pageshow", () => document.querySelectorAll("form").forEach(sync));
}

enhance({
  // Forms too: an inserted form is visited before its descendants, so its
  // conditions apply before dirty takes the baseline.
  [`form, ${SELECTOR}`]: syncFrom,
  // A control can land in a part already hidden, or be the field a condition
  // was missing.
  "input, select, textarea": syncLater,
});
