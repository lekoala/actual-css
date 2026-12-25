/*
 * Dirty — optional unsaved-changes tracking for forms.
 *
 * Opt in with data-enhance="dirty". The form carries data-dirty while the
 * data it would submit differs from its baseline, and dispatches
 * actual:dirty-change ({ form, dirty }) after each transition. The event
 * reports state; it cannot veto it.
 *
 * The module observes, it never submits and never guards navigation: the
 * transport (native, fetch, htmx, a library) decides when data is saved and
 * tells the module through FormDirty.markClean().
 *
 * Comparison runs on FormData, so it covers exactly what would be submitted:
 * disabled and unnamed controls do not count, form-associated controls
 * outside the <form> do. Controls marked data-dirty-ignore are left out by
 * name (CSRF tokens, computed fields).
 */

import { registerEnhancement } from "./enhance.js";
import { EVENTS } from "./events.js";
import { formElements } from "./form-submission.js";

const ATTR = "data-dirty";
const IGNORE_ATTR = "data-dirty-ignore";

// Baselines outlive the enhancer instance on purpose: a form removed and
// reinserted keeps its baseline, so moving or re-parenting it does not
// silently mark unsaved edits as clean.
const baselines = new WeakMap();
const connected = new WeakSet();

function isFormElement(el) {
  return typeof HTMLFormElement !== "undefined" && el instanceof HTMLFormElement;
}

function ignoredNames(form) {
  const names = new Set();
  for (const el of formElements(form)) {
    if (el.hasAttribute(IGNORE_ATTR) && el.name) names.add(el.name);
  }
  return names;
}

// A file is compared by identity hints, not content: two different files with
// the same name, size and timestamp read as unchanged. An empty file input
// still yields an entry, whose lastModified is "now" — normalized so an
// untouched input stays clean.
function fileKey(file) {
  if (file.name === "" && file.size === 0) return [];
  return [file.name, file.size, file.lastModified];
}

/**
 * Serializes submitted data in order. The default new FormData(form) fires the
 * form's formdata event, so an entry a listener adds there counts too; a
 * volatile one (a nonce) keeps the form dirty unless it shares a name with a
 * data-dirty-ignore control.
 */
function capture(form, data, submitter) {
  if (!isFormElement(form)) throw new TypeError("FormDirty expects an HTMLFormElement.");
  data ??= new FormData(form);
  const ignored = ignoredNames(form);
  // Submit controls describe the action, not user data; a later baseline
  // never carries the clicked one.
  const actions = new Set();
  if (submitter?.type === "image") {
    const prefix = submitter.name ? `${submitter.name}.` : "";
    actions.add(JSON.stringify([`${prefix}x`, "0"]));
    actions.add(JSON.stringify([`${prefix}y`, "0"]));
  } else if (submitter?.name) actions.add(JSON.stringify([submitter.name, submitter.value]));
  const entries = [];
  for (const [name, value] of data) {
    if (ignored.has(name) || actions.delete(JSON.stringify([name, value]))) continue;
    entries.push([name, typeof value === "string" ? value : fileKey(value)]);
  }
  // JSON keeps names and values unambiguous: no separator a value can forge.
  return JSON.stringify(entries);
}

function refresh(form) {
  if (!connected.has(form)) return;
  const dirty = capture(form) !== baselines.get(form);
  if (dirty === form.hasAttribute(ATTR)) return;
  form.toggleAttribute(ATTR, dirty);
  form.dispatchEvent(
    new CustomEvent(EVENTS.dirtyChange, { bubbles: true, detail: { form, dirty } }),
  );
}

function connectForm(form) {
  if (!baselines.has(form)) baselines.set(form, capture(form));
  connected.add(form);

  const controller = new AbortController();
  const options = { signal: controller.signal };
  const update = () => refresh(form);
  const onEdit = ({ target }) => {
    // A form-associated custom element exposes no .form on its host, but it
    // is listed in form.elements like any native control.
    if (target.form === form || Array.prototype.includes.call(formElements(form), target)) update();
  };

  // Listen on the root: a control associated through form="…" sits outside
  // the <form>, so its events never bubble through it.
  const root = form.getRootNode();
  root.addEventListener("input", onEdit, options);
  root.addEventListener("change", onEdit, options);
  // The reset event fires before the controls revert, and microtasks would
  // run between listeners of a user-initiated reset — still too early. A task
  // runs after the reset algorithm completes.
  form.addEventListener("reset", () => setTimeout(update), options);

  refresh(form);

  // Release listeners only: data-dirty and the baseline stay, like validation
  // state, so a reinserted form resumes where it was.
  return () => {
    controller.abort();
    connected.delete(form);
  };
}

// biome-ignore lint/complexity/noStaticOnlyClass: Stable public namespace, like FormValidator.
export class FormDirty {
  /**
   * Opaque snapshot of what the form would submit, or of FormData captured
   * at submit time. Pass the submitter too when it is part of that data. Give
   * the snapshot to markClean() once that submission is saved, so edits made
   * during the request stay dirty.
   */
  static capture(form, data, submitter) {
    return capture(form, data, submitter);
  }

  /**
   * Makes `snapshot` (default: current data) the new baseline. Also valid
   * before the form is enhanced: connection keeps an existing baseline.
   */
  static markClean(form, snapshot) {
    if (!isFormElement(form)) return;
    baselines.set(form, snapshot ?? capture(form));
    refresh(form);
  }

  /** Re-evaluates an enhanced form after programmatic edits or added controls. */
  static refresh(form) {
    if (isFormElement(form)) refresh(form);
  }
}

registerEnhancement("dirty", (el) => (isFormElement(el) ? connectForm(el) : undefined));
