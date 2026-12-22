/*
 * Ajax — optional fetch transport for HTML forms.
 *
 * Opt in with data-enhance="ajax". A submission the module can reproduce
 * faithfully is sent with fetch; anything else is left to the browser:
 * method="dialog", enctype="text/plain", a target other than the page itself,
 * or a cross-origin action. Refusing beats approximating, and the native path
 * always works.
 *
 * Transport: one request at a time per form, aria-busy on the form and the
 * submitter, and the request aborted when the form leaves the page.
 *
 * Display, kept apart: with data-ajax-target, an HTML response (2xx or 422)
 * replaces the target's content, extracting the element with the target's id
 * from a whole page. A followed redirect uses that extraction instead of
 * navigating when it can. A 2xx may close the closest dialog (data-ajax-close)
 * and refresh the zones selected by data-ajax-refresh, first from the same
 * answer and then from data-ajax-refresh-src. An Actual-Location answer
 * navigates without fetching the destination first. Everything else only
 * reaches the events.
 * Meaning stays opt-in: data-ajax-close treats a 2xx answer as success for its
 * dialog, and data-draft fields (draft.js) take it as saved, unless the
 * submitter has data-draft-keep.
 */

import { discardDrafts, draftsOf, keepDrafts, sentDrafts } from "./draft.js";
import { registerEnhancement } from "./enhance.js";
import { EVENTS } from "./events.js";
import { submissionSetting, submissionTarget } from "./form-submission.js";

const BUSY = "aria-busy";
const REDIRECT_HEADER = "Actual-Location";
const ENCODINGS = new Set(["application/x-www-form-urlencoded", "multipart/form-data"]);
const refreshStates = new WeakMap();
const busyStates = new WeakMap();

// A form submission and a zone refresh can overlap on the same element. The
// first owner remembers the authored state; the last owner restores it.
function holdBusy(el) {
  let state = busyStates.get(el);
  if (!state) {
    state = { rest: el.getAttribute(BUSY), count: 0 };
    busyStates.set(el, state);
  }
  state.count += 1;
  el.setAttribute(BUSY, "true");
}

function releaseBusy(el) {
  const state = busyStates.get(el);
  if (!state) return;
  state.count -= 1;
  if (state.count > 0) return;
  if (state.rest === null) el.removeAttribute(BUSY);
  else el.setAttribute(BUSY, state.rest);
  busyStates.delete(el);
}

function isFormElement(el) {
  return typeof HTMLFormElement !== "undefined" && el instanceof HTMLFormElement;
}

// URL encoding as a native submission does it: CRLF newlines, and a file
// sent as its name. URLSearchParams alone would send "[object File]".
function urlEncoded(data) {
  const params = new URLSearchParams();
  const crlf = (value) => value.replace(/\r\n?|\n/g, "\r\n");
  for (const [name, value] of data) {
    params.append(crlf(name), crlf(typeof value === "string" ? value : value.name));
  }
  return params;
}

/** Builds the request, or returns null for a submission left to the browser. */
function requestFor(form, submitter) {
  const method = submissionSetting(form, submitter, "method");
  const enctype = submissionSetting(form, submitter, "enctype");
  const target = submissionTarget(form, submitter).toLowerCase();
  if (method !== "get" && method !== "post") return null;
  if (target !== "" && target !== "_self") return null;
  if (method === "post" && !ENCODINGS.has(enctype)) return null;
  const url = new URL(submissionSetting(form, submitter, "action"));
  // Cross-origin would need CORS and send no cookies: the native submission
  // works where fetch would fail. (file: pages compare "null" to "null".)
  if (url.origin !== form.ownerDocument.location.origin) return null;

  const drafts = draftsOf(form);
  const data = new FormData(form, submitter);
  // De facto marker a server can use to recognize an ajax request.
  const init = { method, headers: { Accept: "text/html", "X-Requested-With": "XMLHttpRequest" } };
  if (method === "get") url.search = urlEncoded(data).toString();
  else init.body = enctype === "multipart/form-data" ? data : urlEncoded(data);
  return { url, init, drafts: sentDrafts(drafts, data) };
}

function targetElement(root, selector, warn = true) {
  try {
    return root.querySelector(selector);
  } catch {
    // A configuration error, not a failed request: keep it out of ajax-error.
    if (warn) console.warn(`data-ajax-target is not a valid selector: "${selector}"`);
    return null;
  }
}

// Best-effort target context for events. Display does its own lookup at
// response time and keeps the invalid-selector warning with that feature.
function configuredTarget(form, root) {
  const selector = form.dataset.ajaxTarget;
  return selector ? targetElement(root, selector, false) : null;
}

// The update removed the focused element (a re-rendered form, a confirmation
// in its place): without a new place, focus falls back to the body and a
// keyboard user starts over from the top. The answer says where to land: the
// first invalid field, or an element the server marked with autofocus, which
// the browser ignores in inserted HTML. A target with a tabindex catches the
// rest. Without a fallback, focus otherwise stays where the browser left it.
function refocus(target, fallback = false) {
  // Two queries, not one list: an invalid field wins over an autofocus that
  // comes before it in the answer.
  const next = target.querySelector('[aria-invalid="true"]') ?? target.querySelector("[autofocus]");
  if (next) next.focus();
  else if (target.hasAttribute("tabindex")) target.focus();
  else if (fallback) {
    target.setAttribute("tabindex", "-1");
    target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
    target.focus();
  }
}

function isHtml(response) {
  const type = response.headers.get("Content-Type")?.toLowerCase() ?? "";
  return type.includes("text/html");
}

// The clone leaves the original body readable by event listeners.
async function readAnswer(response) {
  const text = await response.clone().text();
  return { text, doc: new DOMParser().parseFromString(text, "text/html") };
}

function extractAnswer(answer, id) {
  const match = id ? answer.doc.getElementById(id) : null;
  let html = answer.text;
  if (match) html = match.innerHTML;
  // Fragment answers keep their exact parsing context; only a page loses its head.
  else if (/<!doctype|<(?:html|head|body)[\s>]/i.test(answer.text)) {
    html = answer.doc.body?.innerHTML ?? answer.text;
  }
  return { found: !!match, html };
}

function replaceHTML(el, html, fallback = false) {
  const rootNode = el.getRootNode();
  const focused = el.contains(rootNode.activeElement);
  el.innerHTML = html;
  if (focused && !el.contains(rootNode.activeElement)) refocus(el, fallback);
}

function cancelRefresh(zone) {
  const state = refreshStates.get(zone);
  if (!state) return;
  state.controller?.abort();
  // Invalidate continuations already past the fetch; their finally still
  // releases the busy hold.
  state.controller = null;
  refreshStates.delete(zone);
}

function refreshZone(zone) {
  const url = zone.dataset.ajaxRefreshSrc;
  if (!url) return;

  let state = refreshStates.get(zone);
  if (!state) {
    state = { controller: null };
    refreshStates.set(zone, state);
  }
  state.controller?.abort();
  const controller = new AbortController();
  state.controller = controller;
  holdBusy(zone);

  fetch(url, {
    headers: { Accept: "text/html", "X-Requested-With": "XMLHttpRequest" },
    signal: controller.signal,
  })
    .then(async (response) => {
      if (!response.ok || !isHtml(response)) return;
      const html = await response.text();
      // A slower stale answer must not overwrite a newer refresh.
      if (state.controller !== controller) return;
      replaceHTML(zone, html, true);
    })
    .catch(() => {
      // A refresh failure leaves the current content in place.
    })
    .finally(() => {
      releaseBusy(zone);
      if (state.controller === controller) refreshStates.delete(zone);
    });
}

function refreshZones(form, root, answer) {
  const selector = form.dataset.ajaxRefresh;
  if (!selector) return;
  let zones;
  try {
    zones = root.querySelectorAll(selector);
  } catch {
    console.warn(`data-ajax-refresh is not a valid selector: "${selector}"`);
    return;
  }
  for (const zone of zones) {
    const extracted = answer ? extractAnswer(answer, zone.id) : null;
    if (extracted?.found) {
      // The same-answer update supersedes a fallback refresh still in flight.
      cancelRefresh(zone);
      replaceHTML(zone, extracted.html, true);
    } else refreshZone(zone);
  }
}

function connectForm(form) {
  const root = form.getRootNode();
  const lifetime = new AbortController();
  let pending = false;

  // A target that contains the form (the server re-renders the whole form)
  // detaches it; the root still reaches document listeners.
  const emit = (name, detail) => {
    const origin = form.isConnected ? form : root;
    origin.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: { form, ...detail } }));
  };

  const send = async (submitter, { url, init, drafts }) => {
    pending = true;
    // Restored afterwards, not removed: an authored aria-busy="false" is what
    // keeps a last-child .spinner hidden at rest (busy.css).
    const busy = [form, submitter].filter(Boolean);
    for (const el of busy) holdBusy(el);
    emit(EVENTS.ajaxStart, { submitter, target: configuredTarget(form, root) });
    try {
      const response = await fetch(url, { ...init, signal: lifetime.signal });
      // Before display: a form re-rendered by the answer must not restore
      // what was just saved.
      const saved = response.ok && !submitter?.hasAttribute("data-draft-keep");
      if (saved) discardDrafts(drafts);
      const destination = response.headers.get(REDIRECT_HEADER);
      if (destination && response.ok) {
        const base = response.url || url.href;
        const next = new URL(destination, base);
        const local = next.protocol === "file:" && new URL(base).protocol === "file:";
        if (next.protocol !== "http:" && next.protocol !== "https:" && !local) {
          throw new TypeError(`Unsupported Actual-Location scheme: ${next.protocol}`);
        }
        emit(EVENTS.ajaxResponse, {
          submitter,
          response,
          target: configuredTarget(form, root),
        });
        location.assign(next.href);
        return;
      }

      const usable = isHtml(response) && (response.ok || response.status === 422);
      const target =
        usable && form.dataset.ajaxTarget ? targetElement(root, form.dataset.ajaxTarget) : null;
      const needsAnswer = usable && (target || (response.ok && form.dataset.ajaxRefresh));
      const answer = needsAnswer ? await readAnswer(response) : null;

      if (response.redirected) {
        const match = target?.id && answer?.doc.getElementById(target.id);
        if (!response.ok || !match) {
          emit(EVENTS.ajaxResponse, {
            submitter,
            response,
            target: configuredTarget(form, root),
          });
          location.assign(response.url);
          return;
        }
      }

      const dialog =
        response.ok && form.hasAttribute("data-ajax-close") ? form.closest("dialog[open]") : null;
      let displayedTarget = null;
      if (target && answer) {
        cancelRefresh(target);
        replaceHTML(target, extractAnswer(answer, target.id).html);
        if (!saved) keepDrafts(target, drafts);
        displayedTarget = target;
      }
      if (response.ok) refreshZones(form, root, answer);
      dialog?.close();
      const eventTarget =
        displayedTarget && root.contains(displayedTarget)
          ? displayedTarget
          : configuredTarget(form, root);
      emit(EVENTS.ajaxResponse, {
        submitter,
        response,
        target: eventTarget,
      });
    } catch (error) {
      // An abort means the form left the page: nobody is listening.
      if (!lifetime.signal.aborted) {
        emit(EVENTS.ajaxError, { submitter, error, target: configuredTarget(form, root) });
      }
    } finally {
      pending = false;
      for (const el of busy) releaseBusy(el);
    }
  };

  // Listen on the root, after the form's own listeners: validation (or the
  // application) cancels or stops an invalid submission before it gets here,
  // whatever order the enhancers started in.
  root.addEventListener(
    "submit",
    (event) => {
      if (event.target !== form || event.defaultPrevented) return;
      // Decide first: a submission left to the browser (a dialog's Cancel)
      // goes through even while a request runs.
      const request = requestFor(form, event.submitter);
      if (!request) {
        // The native contract applies: the server refills the form it answers.
        // A task, not now: a later listener may still cancel the submission,
        // and microtasks run between the listeners of a user's click. pagehide
        // backs the task up, in case the navigation replaces the page first.
        if (submissionSetting(form, event.submitter, "method") !== "dialog") {
          const sent = draftsOf(form);
          if (!sent.length) return;
          let data;
          const capture = (event) => {
            data = event.formData;
          };
          form.addEventListener("formdata", capture);
          const view = form.ownerDocument.defaultView;
          const discard = () => {
            clearTimeout(timer);
            view.removeEventListener("pagehide", discard);
            form.removeEventListener("formdata", capture);
            if (!event.defaultPrevented && data) discardDrafts(sentDrafts(sent, data));
          };
          const timer = setTimeout(discard);
          view.addEventListener("pagehide", discard);
        }
        return;
      }
      event.preventDefault();
      if (!pending) send(event.submitter, request); // one request at a time
    },
    { signal: lifetime.signal },
  );

  return () => lifetime.abort();
}

registerEnhancement("ajax", (el) => (isFormElement(el) ? connectForm(el) : undefined));
