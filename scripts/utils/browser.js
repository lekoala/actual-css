/*
 * Actual CSS browser ergonomics on top of Bun.WebView.
 *
 * Bun owns the Chrome lifecycle (one headless Chrome per Bun process, one tab
 * per view, temp profile, cleanup at exit). This module only encodes the
 * project's conventions on top of it: fixture URLs, availability gating,
 * reduced-motion/color-scheme emulation, failure artifacts (screenshot + page
 * console), and the full-page `capture` used by the shot: scripts.
 *
 * Interaction helpers encode the tmp/0.11 conventions: exact viewports with
 * `setViewport`, forced pseudo-states with `forceStates`, real dispatched
 * input with `clickAt`/`clickSelector`/`pressKey`/`tabUntil` (never `.click()`
 * for focus paths), and measured crops with `elementRect`.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";
import { CHROME } from "../../src/tooling/chrome.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* Wait for an observable browser state rather than guessing how many
 * animation frames or positioning ticks a machine will need. */
export function waitForBrowser(view, expression, { timeoutMs = 5000 } = {}) {
  return view.evaluate(`new Promise((resolve, reject) => {
    const deadline = performance.now() + ${timeoutMs};
    const check = () => {
      if (${expression}) return resolve(true);
      if (performance.now() >= deadline) {
        return reject(new Error("Timed out waiting for: " + ${JSON.stringify(expression)}));
      }
      requestAnimationFrame(check);
    };
    check();
  })`);
}

/*
 * Jumps every animation and transition under `selector` to its end. A test
 * asserting that an effect starts and then ends needs neither its real
 * duration: waiting it out made a replay suite spend ~15s watching motion.
 * finish() throws on an infinite animation, so a runaway loop still fails.
 */
export function finishAnimations(view, selector) {
  return view.evaluate(`document.querySelector(${JSON.stringify(selector)})
    .getAnimations({ subtree: true }).forEach((animation) => animation.finish())`);
}

/*
 * Computed value of a transitioned property at a fraction of the transition's
 * duration. Seeks the animation instead of sleeping: before the first frame
 * after the state change the computed value is still the transition's start
 * value, so a wall-clock sample of an exit fade read the opacity it started
 * from (fully opaque) on a throttled tab, and an entry sample read 0 — both
 * passed an inequality that described no interpolation. Seeking is
 * deterministic and asserts the motion the transition declares.
 *
 * Returns null when the property is not transitioning, so a caller fails on
 * the missing motion rather than on an unrelated value.
 */
export async function sampleTransition(view, selector, { property = "opacity", at = 0.5 } = {}) {
  return view.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const transition = el?.getAnimations().find(
      (animation) => animation.transitionProperty === ${JSON.stringify(property)}
    );
    if (!transition) return null;
    const { duration } = transition.effect.getComputedTiming();
    transition.currentTime = duration * ${at};
    return getComputedStyle(el)[${JSON.stringify(property)}];
  })()`);
}

/* A query or hash stays one: pathToFileURL would escape `?` into the file name
 * and the page would load without its parameters (or not at all). */
export function fixtureUrl(page, cwd = process.cwd()) {
  if (/^https?:/.test(page)) return page;
  const [, path, suffix = ""] = page.match(/^([^?#]*)(.*)$/);
  return pathToFileURL(isAbsolute(path) ? path : join(cwd, path)).href + suffix;
}

/*
 * Consumes flags out of `args` (in place) and returns them keyed by flag.
 * A `--flag value` pair falls back to `fallback` when absent; a
 * `{ boolean: true }` flag takes no value and reads as true or false.
 */
export function readFlags(args, spec) {
  const values = {};
  for (const [flag, { fallback, boolean = false }] of Object.entries(spec)) {
    const index = args.indexOf(flag);
    if (boolean) {
      values[flag] = index !== -1;
      if (index !== -1) args.splice(index, 1);
      continue;
    }
    values[flag] = index === -1 ? fallback : args[index + 1];
    if (index !== -1) args.splice(index, 2);
  }
  return values;
}

/*
 * Built stylesheets and their sources. Demo pages link dist/ and the demo
 * themes bundle, which agents do not rebuild, so a probe or shot of a demo
 * silently measured stale CSS. CSS only: dist/actual.full.js maps to an ES
 * module entry, a different load model and execution timing.
 */
const SOURCE_CSS = [
  [/\/dist\/actual\.full(?:\.min)?\.css$/, "/src/css/actual.full.css"],
  [/\/(?:demo|site)\/assets\/actual-themes\.min\.css$/, "/src/css/themes/index.css"],
];

/*
 * Answers each request for a built stylesheet with its source, so the page's
 * own scripts already run against the working tree. The swap after load
 * (useSourceCss) alone left them on the built CSS: contrast-contexts measured
 * on load and kept the built sheet's numbers under a source-rendered screen.
 * Rewriting the link's href from a document-start script did not help: the
 * new load no longer blocks scripts.
 *
 * The sheet keeps the built URL as its base, so the source's own @import
 * rules are made absolute; nested imports load from src/ and resolve there.
 * Bun.WebView allows one cdp() call at a time and pauses both sheets at
 * once, so the handlers run in turn. A handler that throws fails its request
 * instead of leaving it paused, keeps the queue alive for the next one, and
 * the stop function rethrows the first error. The stop function waits for the
 * handlers and disables the interception, which a test's own cdp() calls
 * would otherwise race. The patterns end in `*` so a cache-busting query
 * still matches; answer() checks the pathname and lets the rest through.
 */
async function serveSourceCss(view) {
  let queue = Promise.resolve();
  let failure = null;
  const answer = async ({ requestId, request }) => {
    const built = new URL(request.url);
    const entry = SOURCE_CSS.find(([pattern]) => pattern.test(built.pathname));
    if (!entry) return view.cdp("Fetch.continueRequest", { requestId });
    const source = new URL(built.pathname.replace(entry[0], entry[1]), built);
    const response = await fetch(source);
    if (!response.ok) throw new Error(`--src-css: ${source.href} answered ${response.status}`);
    const css = (await response.text()).replace(
      /@import\s+(url\(\s*)?(["'])([^"']+)\2/g,
      (_, url, quote, href) => `@import ${url ?? ""}${quote}${new URL(href, source).href}${quote}`,
    );
    return view.cdp("Fetch.fulfillRequest", {
      requestId,
      responseCode: 200,
      responseHeaders: [{ name: "Content-Type", value: "text/css" }],
      body: Buffer.from(css).toString("base64"),
    });
  };
  const onPaused = (event) => {
    const { requestId } = event.data;
    queue = queue.then(() =>
      answer(event.data).catch((error) => {
        failure ??= error;
        return view.cdp("Fetch.failRequest", { requestId, errorReason: "Failed" }).catch(() => {});
      }),
    );
  };
  view.addEventListener("Fetch.requestPaused", onPaused);
  await view.cdp("Fetch.enable", {
    patterns: [
      { urlPattern: "*/actual.full.css*", requestStage: "Request" },
      { urlPattern: "*/actual.full.min.css*", requestStage: "Request" },
      { urlPattern: "*/actual-themes.min.css*", requestStage: "Request" },
    ],
  });
  return async () => {
    // Stop queueing first, so no request paused meanwhile outlives the wait.
    view.removeEventListener("Fetch.requestPaused", onPaused);
    await queue;
    await view.cdp("Fetch.disable");
    if (failure) throw failure;
  };
}

/*
 * Points every built stylesheet link of the loaded page at its source and
 * resolves once each replacement (imports included) has loaded, so the caller
 * never reads a style computed between the two sheets. Returns the swaps.
 * withBrowserPage serves the sources from the first request (serveSourceCss);
 * this pass catches a link a script added later, and is the whole swap for a
 * caller that uses it on its own, where page scripts have already run.
 *
 * Chrome for Testing 137 never fired `load` after the href change although
 * the source tree had loaded, and the promise hung the caller forever. The
 * event stays the fast path; polling the @import tree is the fallback, and
 * the deadline turns a sheet that truly never loads into an error naming it.
 * The poll needs readable cssRules (same origin, so not file://), where the
 * deadline alone applies.
 */
export async function useSourceCss(view, { timeoutMs = 15_000 } = {}) {
  const map = SOURCE_CSS.map(([pattern, source]) => [pattern.source, source]);
  return view.evaluate(`(async () => {
    const map = ${JSON.stringify(map)};
    const deadline = performance.now() + ${timeoutMs};
    // An import still loading has no styleSheet, or an empty one.
    const pending = (sheet) => {
      try {
        return [...sheet.cssRules]
          .filter((rule) => rule instanceof CSSImportRule)
          .flatMap((rule) => rule.styleSheet?.cssRules.length ? pending(rule.styleSheet) : [rule.href]);
      } catch {
        return [sheet.href + " (cssRules unreadable)"];
      }
    };
    const swaps = [];
    const loads = [];
    for (const link of document.querySelectorAll('link[rel~="stylesheet"][href]')) {
      const built = new URL(link.href);
      const entry = map.find(([pattern]) => new RegExp(pattern).test(built.pathname));
      if (!entry) continue;
      const source = new URL(built.pathname.replace(new RegExp(entry[0]), entry[1]), built);
      loads.push(new Promise((resolve, reject) => {
        let settled = false;
        const settle = (done) => (value) => {
          settled = true;
          done(value);
        };
        link.addEventListener("load", settle(resolve), { once: true });
        link.addEventListener("error", () => settle(reject)(new Error("--src-css could not load " + source.href)), { once: true });
        const poll = () => {
          if (settled) return;
          const sheet = link.sheet?.href === source.href ? link.sheet : null;
          const missing = sheet ? pending(sheet) : [source.href];
          if (missing.length === 0) return settle(resolve)();
          if (performance.now() >= deadline) {
            // One line: view.evaluate only surfaces an error's first line.
            return settle(reject)(new Error("--src-css timed out after ${timeoutMs}ms; not loaded: " + missing.join(", ")));
          }
          requestAnimationFrame(poll);
        };
        requestAnimationFrame(poll);
      }));
      link.href = source.href;
      swaps.push(decodeURI(built.pathname) + " -> " + decodeURI(source.pathname));
    }
    await Promise.all(loads);
    /* The swap is a style change, so every transitioned property starts
       animating from the built sheet's value: a shot then caught filled
       buttons half-faded, which no visitor sees. getAnimations() flushes
       style, so the transitions exist by now; settle them at their end. */
    for (const animation of document.getAnimations()) {
      if (animation instanceof CSSTransition) animation.finish();
    }
    return swaps;
  })()`);
}

let available;
export async function browserAvailable(createView = () => new Bun.WebView({ backend: CHROME })) {
  if (available !== undefined) return available;
  try {
    const view = createView();
    view.close();
    available = true;
  } catch (error) {
    if (process.env.CI) throw error;
    available = false;
  }
  return available;
}

/*
 * Opens a headless-Chrome tab, navigates to `url`, and runs `run(view)`.
 * Resolves to the value returned by `run`. The tab is closed on the way out.
 *
 * `media` overrides the media type (`screen`, `print`) and `mediaFeatures`
 * (e.g. prefers-reduced-motion) are emulated before fixture navigation so the
 * page sees them from the first render. `touch` flips `(hover: hover)` to none
 * through touch emulation, which `Emulation.setEmulatedMedia` ignores.
 * `sourceCss` swaps
 * built stylesheets for their sources before `run` (see useSourceCss) and
 * reports the swaps on stderr outside `bun test`. Page `console.*`
 * calls are captured; on failure they are appended to the error and, when
 * `artifactName` is set, a screenshot is written under `artifactsDir`.
 */
export async function withBrowserPage(
  url,
  run,
  {
    width = 1100,
    height = 900,
    media,
    mediaFeatures = [],
    settleMs = 0,
    sourceCss = false,
    touch = false,
    artifactName,
    artifactsDir = "tmp/0.4/screenshots",
  } = {},
) {
  const consoleLines = [];
  await using view = new Bun.WebView({
    backend: CHROME,
    width,
    height,
    console: (type, ...args) => consoleLines.push([type, ...args.map(String)]),
  });

  const emulate = media || mediaFeatures.length > 0 || touch;
  if (emulate || sourceCss) {
    // Bun.WebView creates its CDP session on first navigation. Use a blank
    // document so the fixture itself still loads only once, already under
    // emulation and with its stylesheets swapped at document start.
    await view.navigate("about:blank");
  }
  if (media || mediaFeatures.length > 0) {
    await view.cdp("Emulation.setEmulatedMedia", {
      ...(media ? { media } : {}),
      features: mediaFeatures,
    });
  }
  if (touch) {
    // setEmulatedMedia ignores hover; touch emulation is what flips
    // (hover: hover) to none, as a real touch screen does.
    await view.cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  }
  const stopServing = sourceCss ? await serveSourceCss(view) : null;
  try {
    await view.navigate(url);
  } finally {
    // Always release the interception, also when navigation failed.
    await stopServing?.();
  }
  if (sourceCss) {
    // Also points the links at the sources, for a sheet a script adds later
    // and for a caller that reads the hrefs or their @import tree.
    const swaps = await useSourceCss(view);
    // The report is for a person reading a probe or shot; stderr keeps probe's
    // stdout pure JSON. A test asserts the swap itself, so the report would
    // only print red noise into the suite (bun test sets NODE_ENV=test).
    if (process.env.NODE_ENV !== "test") {
      console.error(
        swaps.length > 0
          ? `--src-css:\n  ${swaps.join("\n  ")}`
          : "--src-css: no built stylesheet on this page; it already renders its sources",
      );
    }
  }
  if (settleMs > 0) await wait(settleMs);

  try {
    return await run(view);
  } catch (error) {
    if (artifactName) {
      const png = await view.screenshot().catch(() => null);
      if (png) {
        await mkdir(artifactsDir, { recursive: true });
        await Bun.write(join(artifactsDir, `${artifactName}.png`), png);
      }
    }
    if (consoleLines.length > 0) {
      const dump = consoleLines.map(([type, ...args]) => `${type}: ${args.join(" ")}`).join("\n");
      error.message = `${error.message}\n[browser console]\n${dump}`;
    }
    throw error;
  }
}

/*
 * Opens a headless-Chrome tab, navigates to `pageUrl`, applies the given media
 * emulation, and saves a full-page screenshot to `out`. Returns `out`.
 *
 * `width` forces the exact layout viewport with device metrics — more reliable
 * than the view size alone, because headless Chrome clamps window dimensions
 * to a platform minimum. `beforeShot(view)` runs after load/settle and before
 * the capture — use it to set state a screenshot needs (e.g. a theme).
 */
export async function capture(
  pageUrl,
  {
    out,
    mediaFeatures = [],
    settleMs = 400,
    width,
    beforeShot,
    sourceCss = false,
    touch = false,
  } = {},
) {
  await withBrowserPage(
    pageUrl,
    async (view) => {
      if (width) {
        await setViewport(view, { width });
      }
      if (beforeShot) await beforeShot(view);
      const shot = await view.cdp("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: true,
      });
      await mkdir(dirname(out), { recursive: true });
      await writeFile(out, Buffer.from(shot.data, "base64"));
    },
    { mediaFeatures, settleMs, sourceCss, touch },
  );
  return out;
}

/*
 * Exact layout viewport with device metrics — more reliable than the view
 * size alone, because headless Chrome clamps window dimensions to a platform
 * minimum (e.g. ~512px on Windows makes a "360px" probe silently render wide).
 */
export async function setViewport(view, { width, height = 900, scale = 1 } = {}) {
  await view.cdp("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: scale,
    mobile: false,
  });
}

/*
 * Force pseudo-states (focus, hover, focus-visible…) on every node matching
 * each selector. Compact form of the DOM.getDocument + querySelectorAll +
 * CSS.forcePseudoState block copied across the tmp/0.11 focus shots.
 */
export async function forceStates(view, entries) {
  const selectors = Object.keys(entries);
  if (selectors.length === 0) return 0;
  await view.cdp("DOM.enable");
  await view.cdp("CSS.enable");
  const { root } = await view.cdp("DOM.getDocument", { depth: -1 });
  let forced = 0;
  for (const [selector, pseudos] of Object.entries(entries)) {
    const { nodeIds } = await view.cdp("DOM.querySelectorAll", { nodeId: root.nodeId, selector });
    for (const nodeId of nodeIds ?? []) {
      await view.cdp("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: pseudos });
      forced += 1;
    }
  }
  return forced;
}

/*
 * Parses `--force "sel1:pseudo+pseudo; sel2:hover"`. Entries split on `;`
 * (selectors may contain commas); selector and pseudos split on the last
 * `=` or `:` so selectors with `:has()` use the `sel=pseudos` form.
 */
export function parseForceFlag(spec) {
  const entries = {};
  if (!spec) return entries;
  for (const chunk of spec.split(";")) {
    const entry = chunk.trim();
    if (!entry) continue;
    const cut = Math.max(entry.lastIndexOf("="), entry.lastIndexOf(":"));
    if (cut === -1)
      throw new Error(`--force expects "selector:pseudo+pseudo", received "${entry}".`);
    const selector = entry.slice(0, cut).trim();
    const pseudos = entry
      .slice(cut + 1)
      .split("+")
      .map((p) => p.trim())
      .filter(Boolean);
    if (!selector || pseudos.length === 0) {
      throw new Error(`--force expects "selector:pseudo+pseudo", received "${entry}".`);
    }
    entries[selector] = pseudos;
  }
  return entries;
}

/*
 * Real dispatched click. `.click()` runs the handler without focusing the
 * element, so any focus assertion written against it describes a path no
 * user takes — always dispatch through CDP once focus is involved.
 */
export async function clickAt(view, x, y) {
  for (const type of ["mousePressed", "mouseReleased"]) {
    await view.cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  }
}

export async function clickSelector(view, selector) {
  const point = await view.evaluate(`(() => {
    const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  })()`);
  await clickAt(view, point.x, point.y);
  return point;
}

/* Real pointer move onto the element's center, so :hover matches as it does
   for a user; no press, so focus stays where it was. */
export async function hoverSelector(view, selector) {
  const point = await view.evaluate(`(() => {
    const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  })()`);
  await view.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
  return point;
}

/*
 * Real dispatched tap: touch events, from which Chrome derives the pointer
 * (pointerType "touch") and compatibility mouse events a phone would send.
 */
export async function tapSelector(view, selector) {
  const point = await view.evaluate(`(() => {
    const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  })()`);
  await view.cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
  await view.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  await view.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  return point;
}

/* `rawKeyDown` + `keyUp` is the CDP pair the tmp/0.11 Tab walkers converge on.
   Enter also needs its `char` event: Chrome activates a button or a link on
   the keypress, so without it Enter reached keydown handlers but never
   clicked a native command button (the docs Menu stayed shut). */
export async function pressKey(view, key = "Tab", { code, windowsVirtualKeyCode, modifiers } = {}) {
  const defaults = { Tab: 9, Enter: 13, Escape: 27, " ": 32 };
  const virtual = windowsVirtualKeyCode ?? defaults[key];
  const event = { key, code: code ?? (key === " " ? "Space" : key) };
  if (virtual !== undefined) event.windowsVirtualKeyCode = virtual;
  if (modifiers !== undefined) event.modifiers = modifiers;
  await view.cdp("Input.dispatchKeyEvent", { type: "rawKeyDown", ...event });
  if (key === "Enter") {
    await view.cdp("Input.dispatchKeyEvent", { type: "char", text: "\r", ...event });
  }
  await view.cdp("Input.dispatchKeyEvent", { type: "keyUp", ...event });
}

/* Tab until `expression` holds (e.g. the right input is focused). */
export async function tabUntil(view, expression, { max = 12 } = {}) {
  for (let i = 0; i < max; i++) {
    if (await view.evaluate(`!!(${expression})`)) return true;
    await pressKey(view, "Tab");
  }
  return await view.evaluate(`!!(${expression})`);
}

/*
 * Measured rect of `selector` in page coordinates, expanded by `padding` and
 * clamped to the document. Throws when nothing matches so a crop never
 * silently captures 0x0.
 *
 * The clamp is load-bearing: Page.captureScreenshot drops the whole clip
 * origin when x or y is negative and captures from the page's top-left, so
 * padding past the document edge (a full-width section) returned the top of
 * the page at the clip's size.
 */
export async function elementRect(view, selector, { padding = 0 } = {}) {
  const rect = await view.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const doc = document.documentElement;
    return {
      x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height,
      pageWidth: doc.scrollWidth, pageHeight: doc.scrollHeight,
    };
  })()`);
  if (!rect) throw new Error(`No match for selector ${JSON.stringify(selector)}.`);
  const x = Math.max(0, rect.x - padding);
  const y = Math.max(0, rect.y - padding);
  return {
    x,
    y,
    width: Math.min(rect.pageWidth, rect.x + rect.width + padding) - x,
    height: Math.min(rect.pageHeight, rect.y + rect.height + padding) - y,
  };
}

/* Media presets shared by shot:states (and ad-hoc tmp/ captures). `touch` is
   not a media feature: Emulation.setEmulatedMedia ignores hover, so capture
   turns on touch emulation for it instead, flipping (hover: hover) to none. */
export const MEDIA_STATES = {
  motion: [],
  reduced: [{ name: "prefers-reduced-motion", value: "reduce" }],
  forced: [{ name: "forced-colors", value: "active" }],
  contrast: [{ name: "prefers-contrast", value: "more" }],
  transparency: [{ name: "prefers-reduced-transparency", value: "reduce" }],
  touch: [],
};
