/*
 * Draft — keeps what a user typed in an ajax form until the server takes it.
 *
 * An extension of the ajax enhancer, loaded with it. data-draft="key" on a
 * textarea or text input of a data-enhance="ajax" form stores its value in
 * sessionStorage on each edit, and puts it back when the field returns: a
 * navigation away and back, a reload, a 422 answer that re-renders the form.
 *
 * A 2xx answer means saved: ajax discards the drafts it sent before showing
 * the answer. A submission ajax leaves to the browser discards them too, since
 * the native contract applies there: the server refills its form. A dialog
 * submission sends nothing and keeps them, and so does a submitter with
 * data-draft-keep: its answer, such as a preview, saves nothing.
 *
 * The key names the conversation, not the page ("comment:thread-42"): an id
 * repeats from one thread to the next, and the draft would follow it. One key
 * belongs to one field.
 */

import enhance from "./enhance.js";
import { EVENTS } from "./events.js";
import { formElements } from "./form-submission.js";

const PREFIX = "actual-css:draft:";
// Text a person writes. Never password, hidden or file.
const TEXT_TYPES = new Set(["text", "search", "email", "url", "tel"]);

// The last value a 2xx answer accepted, per field still on the page.
const savedValues = new WeakMap();
// An answer that saved nothing (a 422, a preview) can echo the sent text as the
// new default. Keep the original base for later edits and reloads, scoped to
// the fields inserted by that answer.
const keptBases = new WeakMap();

// Checked on every use, not only at connection: a type or key can change
// after the fact, and a password must never reach storage.
function draftKey(el) {
  const draftable =
    el.localName === "textarea" || (el.localName === "input" && TEXT_TYPES.has(el.type));
  return draftable ? el.dataset.draft || null : null;
}

// Storage can be missing or refuse reads and writes (sandboxed frame, quota,
// storage disabled): a draft is a convenience, never an error.
function read(key) {
  try {
    const draft = JSON.parse(sessionStorage.getItem(PREFIX + key));
    return typeof draft?.value === "string" && typeof draft.base === "string" ? draft : null;
  } catch {
    return null;
  }
}

function store(key, draft) {
  try {
    if (draft) sessionStorage.setItem(PREFIX + key, JSON.stringify(draft));
    else sessionStorage.removeItem(PREFIX + key);
  } catch {
    // See read().
  }
}

/*
 * A draft knows the server values it may return to: base, the value rendered
 * when it began, and saved, the last value a 2xx answer accepted. After a
 * save the server renders one or the other: the saved text in an edit form,
 * the empty value again in a composer. Any other value means the field moved
 * on without this draft, which is then stale. A value equal to either is no
 * draft at all.
 */
function save(field) {
  const key = draftKey(field);
  if (!key) return;
  const { value } = field;
  const base = keptBases.get(field) ?? field.defaultValue;
  const saved = savedValues.get(field);
  store(key, value === base || value === saved ? null : { base, saved, value });
}

function restore(field) {
  const key = draftKey(field);
  const draft = key && read(key);
  if (!draft) return;
  const base = keptBases.get(field) ?? field.defaultValue;
  if (base !== draft.base && base !== draft.saved) {
    store(key, null);
    return;
  }
  // A conditionally hidden or otherwise inactive control is not part of the
  // form. Keep the draft stored for a rendering where it is active, but do not
  // use it to bypass the control's reset state. The field itself is excluded
  // from the hidden check: an editor such as rich-text hides its source
  // textarea while keeping it active as the form-value owner.
  if (field.matches(":disabled") || field.parentElement?.closest("[hidden]")) return;
  // Never overwrite what the user or the browser's form restoration put there.
  if (field.value !== field.defaultValue || field.value === draft.value) return;
  field.value = draft.value;
  // change, not input: validation clears a server error on input, and a 422
  // answer that re-rendered this field shows one. change still reaches dirty
  // and editors that mirror the field (@lekoala/rich-text).
  field.dispatchEvent(new Event("change", { bubbles: true }));
  field.dispatchEvent(
    new CustomEvent(EVENTS.draftRestore, { bubbles: true, detail: { field, key } }),
  );
}

function connectField(field) {
  if (!draftKey(field) || !field.form?.matches('[data-enhance~="ajax"]')) {
    // Without ajax nothing would ever discard the draft: refuse, loudly.
    console.warn(
      'data-draft needs a key, a textarea or text input, and a data-enhance="ajax" form.',
      field,
    );
    return undefined;
  }
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const update = () => save(field);
  field.addEventListener("input", update, options);
  field.addEventListener("change", update, options);
  // reset fires before the controls revert; a task runs after.
  field.form.addEventListener(
    "reset",
    (event) =>
      setTimeout(() => {
        const key = draftKey(field);
        if (key && !event.defaultPrevented && field.value === field.defaultValue) store(key, null);
      }),
    options,
  );
  // After the other enhancers of the same pass, so dirty takes its baseline
  // from the server value and counts the draft as unsaved. A dirty module
  // loaded later, apart from this one, sees the draft as its baseline.
  queueMicrotask(() => {
    if (!controller.signal.aborted) restore(field);
  });
  return () => controller.abort();
}

/** Snapshot before formdata listeners can change the controls. */
export function draftsOf(form) {
  const sent = [];
  for (const el of formElements(form)) {
    const key = draftKey(el);
    if (key && el.name && !el.matches(":disabled")) {
      sent.push({ field: el, key, name: el.name, value: el.value });
    }
  }
  return sent;
}

// A formdata listener can remove or replace entries, including repeated names.
export function sentDrafts(drafts, data) {
  return drafts.filter(({ name, value }) => data.getAll(name).includes(value));
}

/** After display: the fields an unsaved answer re-rendered keep their drafts. */
export function keepDrafts(target, sent) {
  if (!sent.length) return;
  for (const field of target.querySelectorAll("[data-draft]")) {
    const key = draftKey(field);
    if (!sent.some((item) => item.key === key && item.value === field.defaultValue)) continue;
    const draft = read(key);
    if (draft) {
      keptBases.set(field, draft.base);
      savedValues.set(field, draft.saved);
    }
  }
}

/**
 * Discards the drafts that hold what was sent. An edit made during the
 * request stays a draft, and the sent value becomes one it may return to.
 */
export function discardDrafts(sent) {
  for (const { field, key, value } of sent) {
    savedValues.set(field, value);
    const draft = read(key);
    if (!draft) continue;
    store(key, draft.value === value ? null : { ...draft, saved: value });
  }
}

enhance({ "[data-draft]": connectField });
