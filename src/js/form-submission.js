/*
 * Form submission settings as the browser resolves them.
 *
 * A control named "action", "method", "enctype" or "target" shadows the
 * form's own property (form.action returns the <input>), so the values are
 * read through the HTMLFormElement prototype, never as form[name].
 */

function formProperty(form, name) {
  return Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, name).get.call(form);
}

// A control named "elements" also shadows the collection itself.
export function formElements(form) {
  return formProperty(form, "elements");
}

/**
 * Reads action, method, enctype or target: a submitter's form* attribute
 * overrides the form's own, as natively. Reflected values, so method and
 * enctype come back lowercase and action as an absolute URL.
 */
export function submissionSetting(form, submitter, name) {
  return submitter?.hasAttribute(`form${name}`)
    ? submitter[`form${name[0].toUpperCase()}${name.slice(1)}`]
    : formProperty(form, name);
}

/**
 * The browsing context name the submission goes to, "" for the page itself.
 * Without a target attribute the form falls back to <base target>; an empty
 * formtarget="" is still an attribute and means the page itself.
 */
export function submissionTarget(form, submitter) {
  if (submitter?.hasAttribute("formtarget") || form.hasAttribute("target")) {
    return submissionSetting(form, submitter, "target");
  }
  return form.ownerDocument.querySelector("base[target]")?.target ?? "";
}

const submitterEntries = new WeakMap();

// Entries a successful control contributes. Submit buttons only count when
// they are the submitter, so they are never counted in the controls before it.
function entryCount(el) {
  if (el.matches(":disabled")) return 0;
  if (el.localName === "select") {
    let count = 0;
    for (const option of el.selectedOptions) if (!option.matches(":disabled")) count += 1;
    return count;
  }
  if (el.localName === "textarea") return 1;
  if (el.localName !== "input") {
    // A form-associated custom element usually contributes one value, whether
    // or not it exposes that value as a property.
    return el.localName.includes("-") ? 1 : 0;
  }
  if (["submit", "image", "button", "reset"].includes(el.type)) return 0;
  if ((el.type === "checkbox" || el.type === "radio") && !el.checked) return 0;
  return el.type === "file" ? el.files.length || 1 : 1;
}

function submitterName(submitter) {
  if (!submitter || submitter.matches(":disabled")) return null;
  if (submitter.localName === "input" && submitter.type === "image") {
    return `${submitter.name ? `${submitter.name}.` : ""}x`;
  }
  return submitter.name &&
    ((submitter.localName === "button" && submitter.type === "submit") ||
      (submitter.localName === "input" && submitter.type === "submit"))
    ? submitter.name
    : null;
}

// Values do not identify an entry: a user field can carry the same name and
// value as the clicked button. Their order in the form does. Count successful
// same-name entries before the submitter, then keep that ordinal in the data.
function entryIndex(form, submitter, data, name) {
  let before = 0;
  for (const el of formElements(form)) {
    // form.elements omits image buttons, so tree position decides what
    // precedes the submitter rather than a break in collection order.
    const precedes = el.compareDocumentPosition(submitter) & Node.DOCUMENT_POSITION_FOLLOWING;
    if (precedes) {
      const count = entryCount(el);
      if (el.getAttribute("name") === name) before += count;
      // A dirname control emits its direction as a second, following entry.
      if (count && el.getAttribute("dirname") === name) before += 1;
    }
  }
  let seen = -1;
  let index = 0;
  let ordinal = null;
  let match = null;
  let matches = 0;
  const value = submitter.type === "image" ? null : submitter.value;
  for (const [entryName, entryValue] of data) {
    if (entryName === name) {
      seen += 1;
      if (seen === before) ordinal = index;
      if (value !== null && entryValue === value) {
        match = index;
        matches += 1;
      }
    }
    index += 1;
  }
  // A formdata listener can reorder entries. A unique name/value match still
  // identifies the action; equal duplicates fall back to their DOM ordinal.
  return matches === 1 ? match : ordinal;
}

/** Remembers which entries of this FormData are the clicked submitter action. */
export function markSubmitterEntries(form, submitter, data) {
  const name = submitterName(submitter);
  const index = name === null ? null : entryIndex(form, submitter, data, name);
  if (index === null) return;
  const indexes = [index];
  // An image button's x and y entries are adjacent.
  if (submitter.type === "image") indexes.push(index + 1);
  submitterEntries.set(data, indexes);
}

/** Indexes marked by markSubmitterEntries(), for transports that snapshot data. */
export function submitterEntriesOf(data) {
  return submitterEntries.get(data);
}
