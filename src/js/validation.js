/*
 * Validation — optional form validation enhancer.
 *
 * Native HTML constraint validation runs first. This enhancer prevents
 * premature error display, adds invalid state on submit, focuses the first
 * invalid field, and supports a few small custom rules through
 * data-validation-rules. It is a progressive enhancement, not a validation
 * framework: server / AJAX validation lives in app code and feeds results
 * back through FormValidator.setErrors().
 *
 * Opt in with data-enhance="validation". The .needs-validation class
 * remains valid for presentation-only (CSS :user-invalid feedback without
 * the JS behavior). Importing the module registers the behavior; there is
 * no init call. To opt existing forms in by selector, use
 * applyEnhancement("validation", selector) so they join the enhance()
 * lifecycle (inserted forms connect, removed forms tear down).
 *
 * The marker is a static, init-time contract. Removing the form from the
 * DOM tears down everything, including the managed novalidate attribute.
 */

import { registerEnhancement } from "./enhance.js";
import { EVENTS } from "./events.js";
import { formElements } from "./form-submission.js";
import { CLASSES } from "./selectors.js";

const NOVALIDATE = "novalidate";
const WAS_VALIDATED_CLASS = CLASSES.wasValidated;
const FIELD_CLASS = CLASSES.field;
const DANGER_CLASS = CLASSES.danger;
const MANAGED_NOVALIDATE_ATTR = "validationManagedNovalidate";
const connectedForms = new WeakMap();
const warnedRules = new WeakMap();
const authorMessages = new WeakMap();
// An invalid control has null for client feedback or a string for server feedback.
const errors = new WeakMap();
// The last custom validity message written by this module. Native validity has
// no owner marker, so a foreign component's message is recognized by mismatch.
const ownedCustomValidity = new WeakMap();

function writeCustomValidity(el, message) {
  el.setCustomValidity(message);
  if (message) ownedCustomValidity.set(el, message);
  else ownedCustomValidity.delete(el);
}

function clearOwnedCustomValidity(el) {
  const owned = ownedCustomValidity.get(el);
  if (owned === undefined) return;
  // A disabled control reports an empty validationMessage even for the message
  // this module wrote. Keep the ownership marker until it can be compared.
  if (el.willValidate === false) return;
  ownedCustomValidity.delete(el);
  // Another component may have replaced the message since validation wrote it.
  if (el.validity?.customError && el.validationMessage === owned) el.setCustomValidity("");
}

function hasForeignCustomError(el) {
  if (!el.validity?.customError) return false;
  const owned = ownedCustomValidity.get(el);
  // While disabled, a control hides even the message validation wrote itself.
  // Treat that write as still owned until re-enabling makes the message visible.
  if (owned !== undefined && el.willValidate === false) return false;
  return owned === undefined || el.validationMessage !== owned;
}

function validDateParts(year, month, day) {
  if (month < 1 || month > 12 || day < 1) return false;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= days;
}

function isValidDate(value, format) {
  const v = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (iso) {
    return (
      (format === undefined || format === "yyyy-mm-dd") &&
      validDateParts(Number(iso[1]), Number(iso[2]), Number(iso[3]))
    );
  }

  const local = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})$/.exec(v);
  if (!local) return false;

  const [, firstPart, separator, secondPart, yearPart] = local;
  if (format !== undefined && (firstPart.length !== 2 || secondPart.length !== 2)) return false;

  const dayFirst = format === undefined || format === `dd${separator}mm${separator}yyyy`;
  const monthFirst = format === undefined || format === `mm${separator}dd${separator}yyyy`;
  const first = Number(firstPart);
  const second = Number(secondPart);
  const year = Number(yearPart);
  return (
    (dayFirst && validDateParts(year, second, first)) ||
    (monthFirst && validDateParts(year, first, second))
  );
}

function warnUnknownRuleOnce(el, name) {
  let warned = warnedRules.get(el);
  if (!warned) {
    warned = new Set();
    warnedRules.set(el, warned);
  }
  if (warned.has(name)) return;
  warned.add(name);
  console.warn(`Unknown validation rule "${name}" on ${el.name || el.id || "field"}`);
}

function sameTarget(el, selector) {
  if (!selector || !el.form) return null;
  try {
    const target = el.form.querySelector(selector);
    return target?.form && target.form !== el.form ? null : target;
  } catch {
    return null;
  }
}

function* fieldRules(el) {
  for (const entry of el.dataset.validationRules.split(",")) {
    const rule = entry.trim();
    if (rule) yield rule.split(/\s+/);
  }
}

const rules = {
  same(v, el, selector) {
    const target = sameTarget(el, selector);
    return !!target && v === target.value;
  },
  // A user-entered decimal: optional sign, digits with optional fraction,
  // optional exponent. Rejects JS-isms that Number() would accept (0x10,
  // Infinity, scientific shorthand, whitespace).
  number(v) {
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v);
  },
  digits(v) {
    return /^\d+$/.test(v);
  },
  alnum(v) {
    return /^[a-z0-9]+$/i.test(v);
  },
  // Options are literal tokens: no quoting, no escaping, no whitespace. A
  // missing option is a configuration error and fails rather than passing
  // silently. Comparison is case-sensitive; the value is trimmed to compare.
  "starts-with"(v, _el, ...prefixes) {
    const value = v.trim();
    return prefixes.length > 0 && prefixes.some((prefix) => value.startsWith(prefix));
  },
  "ends-with"(v, _el, ...suffixes) {
    const value = v.trim();
    return suffixes.length > 0 && suffixes.some((suffix) => value.endsWith(suffix));
  },
  /**
   * @param {string} v
   * @param {Element | null} [_el]
   * @param {string} [format]
   */
  date(v, _el, format) {
    return isValidDate(v, format);
  },
  // Telephone origin policy, not telephone validation. A local number carries
  // nothing but its digits after the usual separators are ignored, so a value
  // with letters or stray symbols is not a number and fails instead of reading
  // as local. Local numbering still belongs to the application and the server;
  // an explicit international number must match an allowed prefix. No prefixes
  // means local-only: local input passes, any explicit international notation
  // fails. The entered value is analyzed, never rewritten.
  "tel-prefix"(value, _el, ...prefixes) {
    let v = value.trim().replace(/[\s()./-]+/g, "");
    if (v.startsWith("00")) {
      v = `+${v.slice(2)}`;
    }
    if (!/^\+?\d+$/.test(v)) {
      return false;
    }
    if (!v.startsWith("+")) {
      return true;
    }
    return prefixes.some((prefix) => v.startsWith(prefix));
  },
};

function isFormElement(el) {
  return typeof HTMLFormElement !== "undefined" && el instanceof HTMLFormElement;
}

function ignoreField(field) {
  return (
    !field ||
    field.disabled ||
    field.willValidate === false ||
    typeof field.checkValidity !== "function" ||
    typeof field.setCustomValidity !== "function"
  );
}

function fieldContainer(el) {
  return el.closest?.(`.${FIELD_CLASS}`) || null;
}

// .field.danger added by validation is tracked in a WeakSet so that only
// validation-owned state is removed. A .danger applied manually by app code
// for an unrelated reason is left alone: validation claims ownership only
// when it introduces the class itself.
const dangerOwned = new WeakSet();

function markDangerOwned(field) {
  if (!field.classList.contains(DANGER_CLASS)) {
    dangerOwned.add(field);
  }
  field.classList.add(DANGER_CLASS);
}

function syncFieldDangerState(el) {
  const field = fieldContainer(el);
  if (!field) return;

  if (field.querySelector('[aria-invalid="true"], [data-validation-errors]')) {
    markDangerOwned(field);
  } else if (dangerOwned.has(field)) {
    field.classList.remove(DANGER_CLASS);
    dangerOwned.delete(field);
  }
}

function checkRules(el) {
  if (hasServerError(el)) return false;
  if (hasForeignCustomError(el)) {
    // The foreign error is the cause now; validation-owned markers from an
    // earlier failure are stale and must not outlive it.
    ownedCustomValidity.delete(el);
    delete el.dataset.validationErrors;
    return false;
  }
  clearOwnedCustomValidity(el);
  delete el.dataset.validationErrors;

  const nativeValid = el.checkValidity();
  if (!el.dataset.validationRules || !el.value.trim()) return nativeValid;

  const failed = [];
  for (const [name, ...opts] of fieldRules(el)) {
    const handler = rules[name];
    if (!handler) {
      warnUnknownRuleOnce(el, name);
      failed.push(name);
      continue;
    }

    let result = false;
    try {
      result = handler(el.value, el, ...opts);
    } catch (error) {
      console.warn(`Validation rule "${name}" failed on ${el.name || el.id || "field"}`, error);
    }

    if (!result) failed.push(name);
  }

  if (!failed.length) return nativeValid;
  if (nativeValid) writeCustomValidity(el, errorMessage(errorEl(el)).trim() || "Invalid value.");
  el.dataset.validationErrors = failed.join(",");
  return false;
}

function errorEl(el) {
  const ids = el.getAttribute("aria-describedby");
  if (!ids) return null;
  for (const id of ids.split(/\s+/)) {
    const node = el.ownerDocument.getElementById(id);
    if (node?.matches(`.${CLASSES.fieldError}, [data-field-error]`)) {
      return node;
    }
  }
  return null;
}

function errorMessage(error, render) {
  if (!error) return "";
  let author = authorMessages.get(error);
  if (!render && author !== undefined) return author;
  let server = "";
  let native = "";
  let hydrated = false;
  for (const peer of error.ownerDocument.querySelectorAll(
    '[aria-invalid="true"][aria-describedby]',
  )) {
    if (errorEl(peer) !== error) continue;
    if (!errors.has(peer) && author === undefined && !hasForeignCustomError(peer)) {
      errors.set(peer, error.textContent);
      hydrated = true;
    }
    const state = errors.get(peer);
    if (state === null) native ||= nativeMessage(peer);
    else server ||= state;
  }
  if (author === undefined) {
    author = hydrated ? "" : error.textContent;
    authorMessages.set(error, author);
  }
  if (render) {
    const text = server || (author.trim() ? author : native);
    if (error.textContent !== text) error.textContent = text;
  }
  return author;
}

const hasServerError = (el) => errors.get(el) != null;

function nativeMessage(el) {
  if (!el.validity?.customError) return el.validationMessage || "";
  return hasForeignCustomError(el) ? el.validationMessage || "" : "";
}

function markInvalid(el) {
  const error = errorEl(el);
  errorMessage(error);
  if (!hasServerError(el)) errors.set(el, null);
  el.setAttribute("aria-invalid", "true");
  errorMessage(error, true);
  const field = fieldContainer(el);
  if (field) {
    markDangerOwned(field);
  }
}

function markValid(el) {
  const error = errorEl(el);
  errorMessage(error);
  clearOwnedCustomValidity(el);
  delete el.dataset.validationErrors;
  // A foreign custom error is still the field's state; its owner clears it,
  // then the next validation pass removes the feedback validation added.
  if (hasForeignCustomError(el)) {
    errors.set(el, null);
    errorMessage(error, true);
    return;
  }
  errors.delete(el);
  el.removeAttribute("aria-invalid");
  errorMessage(error, true);
  syncFieldDangerState(el);
}

function hydrateServerErrors(form) {
  for (const el of formElements(form)) {
    if (ignoreField(el)) continue;
    if (
      el.getAttribute("aria-invalid") === "true" &&
      errors.get(el) !== null &&
      !hasForeignCustomError(el)
    ) {
      const error = errorEl(el);
      errorMessage(error);
      if (!errors.has(el)) errors.set(el, error?.textContent ?? "");
      el.dataset.validationErrors = "server";
    }
    syncFieldDangerState(el);
  }
}

function releaseManagedNoValidate(form) {
  if (form.dataset[MANAGED_NOVALIDATE_ATTR] === undefined) return;
  form.removeAttribute(NOVALIDATE);
  delete form.dataset[MANAGED_NOVALIDATE_ATTR];
}

function validateField(el, trigger) {
  if (ignoreField(el)) return;
  if (trigger === "dependency" && hasServerError(el)) return;

  const validationTrigger = el.dataset.validationTrigger || "";
  const alreadyInvalid =
    el.getAttribute("aria-invalid") === "true" ||
    el.dataset.validationErrors ||
    errors.has(el) ||
    ownedCustomValidity.has(el);
  const wantsTrigger =
    trigger === "blur" ||
    (trigger === "dependency"
      ? el.value.length > 0 || el.form.classList.contains(WAS_VALIDATED_CLASS)
      : validationTrigger.includes(trigger) && el.value.length > 0);

  if (!wantsTrigger && !alreadyInvalid) return;

  if (trigger === "input" && hasServerError(el)) errors.set(el, null);
  const valid = checkRules(el);
  for (const member of radioGroup(el)) {
    if (trigger === "dependency" && hasServerError(member)) continue;
    if (valid) markValid(member);
    else markInvalid(member);
  }
}

function validateSameDependents(form, source) {
  for (const el of formElements(form)) {
    if (el === source || !el.dataset.validationRules || ignoreField(el)) continue;
    for (const [rule, selector] of fieldRules(el)) {
      if (rule !== "same" || sameTarget(el, selector) !== source) continue;
      validateField(el, "dependency");
      break;
    }
  }
}

// A control disabled in a hidden part (data-visible-when) no longer takes part
// in validation: shown again, it starts without its old error. A disabled
// control still on screen keeps the error the application set on it.
function clearHidden(form) {
  for (const el of formElements(form)) {
    if (!el.matches("[hidden] :disabled, [hidden]:disabled")) continue;
    // The attribute alone: an error the server rendered, never hydrated.
    if (!errors.has(el) && el.getAttribute("aria-invalid") !== "true") continue;
    markValid(el);
  }
}

// A radio's validity is its group's: picking one fills a required group, so
// the result applies to every radio of the name. Marking only the picked one
// left its siblings aria-invalid and the field error showing.
function radioGroup(el) {
  if (el.type !== "radio" || !el.name || !el.form) return [el];
  return [...formElements(el.form)].filter(
    (other) => other.type === "radio" && other.name === el.name,
  );
}

function connectForm(form) {
  const existing = connectedForms.get(form);
  if (existing) return existing;

  const controller = new AbortController();

  if (!form.hasAttribute(NOVALIDATE)) {
    form.setAttribute(NOVALIDATE, "");
    form.dataset[MANAGED_NOVALIDATE_ATTR] = "";
  }

  hydrateServerErrors(form);

  // Now for the parts already hidden, then on each change: either module can
  // connect first.
  clearHidden(form);
  form.addEventListener(EVENTS.visibleChange, () => clearHidden(form), {
    signal: controller.signal,
  });

  form.addEventListener(
    "focusout",
    (event) => {
      const el = event.target;
      if (el instanceof Element && el.form === form) {
        validateField(el, "blur");
      }
    },
    { signal: controller.signal },
  );

  form.addEventListener(
    "input",
    (event) => {
      const el = event.target;
      if (el instanceof Element && el.form === form) {
        validateField(el, "input");
        validateSameDependents(form, el);
      }
    },
    { signal: controller.signal },
  );

  form.addEventListener(
    "reset",
    () => {
      form.classList.remove(WAS_VALIDATED_CLASS);
      for (const el of formElements(form)) {
        if (ignoreField(el)) continue;
        markValid(el);
      }
    },
    { signal: controller.signal },
  );

  form.addEventListener(
    "submit",
    (event) => {
      if (event.submitter?.formNoValidate) return;

      let firstInvalid = null;

      for (const el of formElements(form)) {
        if (ignoreField(el)) continue;

        if (checkRules(el)) {
          markValid(el);
          continue;
        }

        markInvalid(el);
        if (!firstInvalid) firstInvalid = el;
      }

      form.classList.add(WAS_VALIDATED_CLASS);

      if (!firstInvalid) return;

      event.preventDefault();
      event.stopPropagation();

      try {
        firstInvalid.focus();
      } catch {
        // Some environments do not implement focus on detached elements.
      }

      form.dispatchEvent(
        new CustomEvent(EVENTS.invalid, {
          bubbles: true,
          detail: {
            form,
            firstInvalid,
            message: form.dataset.validationMessage ?? "",
          },
        }),
      );
    },
    { signal: controller.signal },
  );

  // Disconnect contract: release resources only. Validation-owned classes,
  // aria-invalid, custom validity, and rendered errors are intentionally left
  // in place, so a move/remove/reinsert of the form does not erase business
  // state. A full reset goes through the reset event, not teardown.
  const cleanup = () => {
    controller.abort();
    releaseManagedNoValidate(form);
    connectedForms.delete(form);
  };
  connectedForms.set(form, cleanup);
  return cleanup;
}

// biome-ignore lint/complexity/noStaticOnlyClass: Stable public namespace for validation helpers and rules.
export class FormValidator {
  static get rules() {
    return rules;
  }

  static registerRule(name, callback) {
    if (typeof name !== "string" || name.trim() === "") {
      throw new TypeError("registerRule() requires a non-empty rule name.");
    }
    if (typeof callback !== "function") {
      throw new TypeError(`registerRule("${name}") requires a function callback.`);
    }
    rules[name] = callback;
  }

  static setFieldError(el, message) {
    errorMessage(errorEl(el));
    errors.set(el, message || errors.get(el) || "");
    writeCustomValidity(el, message || "invalid");
    el.dataset.validationErrors = "server";
    markInvalid(el);
  }

  static clearFieldError(el) {
    delete el.dataset.validationErrors;
    markValid(el);
  }

  static setErrors(form, errors) {
    if (!isFormElement(form)) return;
    for (const [name, message] of Object.entries(errors)) {
      const found = formElements(form).namedItem(name);
      if (!found) continue;
      if (found instanceof Element) {
        FormValidator.setFieldError(found, message);
        continue;
      }
      for (const el of found) {
        FormValidator.setFieldError(el, message);
      }
    }
  }
}

// Registered by name, not through a bare enhance(), so applyEnhancement()
// refreshes it like the other token behaviors. The token only means
// something on a form.
registerEnhancement("validation", (el) => (isFormElement(el) ? connectForm(el) : undefined));
