/*
 * axe-core in the test browser — shared by the blocking audit of the docs
 * examples (tests/browser/docs-examples-a11y.test.js) and the wider page
 * report (scripts/report-a11y.js).
 *
 * axe sees the DOM as it stands, so a closed panel is never checked. audit()
 * opens what the markup declares (dialogs, flyouts, invalid forms) and checks
 * each one while it is up. It uses programmatic activation: the subject is the
 * state reached, not the interaction.
 *
 * Trap: without a forced scheme the page follows the machine's preference. On a
 * dark desktop both passes ran dark and a light-only contrast failure stayed
 * hidden. Always open the page with schemeMedia() and audit both SCHEMES.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const SCHEMES = ["light", "dark"];

/* Reduced motion keeps entrances from being measured half-faded. */
export const schemeMedia = (scheme) => [
  { name: "prefers-color-scheme", value: scheme },
  { name: "prefers-reduced-motion", value: "reduce" },
];

/*
 * Findings we decided against, each with its reason. Matched per rule and
 * element, so the rule keeps working everywhere else.
 */
const ACCEPTED = [
  {
    // Initials stand for the person like an icon does; the button is named
    // after them in full, and adding "AM" would only be read out as noise.
    rule: "label-content-name-mismatch",
    selector: ".avatar, :has(> .avatar)",
  },
];

export async function installAxe(view) {
  const source = await readFile(fileURLToPath(import.meta.resolve("axe-core/axe.min.js")), "utf8");
  // Audited forms submit: a navigation would drop the page and the audit.
  await view.evaluate(`(() => {
    addEventListener("submit", (event) => event.preventDefault());
    ${source};
    window.__audit = ${auditInPage};
  })()`);
}

/*
 * Audits `selector` (the whole document by default) and every state it can
 * open. Returns { violations, undecided, states }: one entry per node, and the
 * number of nodes axe could not decide.
 *
 * `disable` turns rules off; `only` runs those alone.
 */
export function audit(view, options = {}) {
  return view.evaluate(`window.__audit(${JSON.stringify({ ...options, accepted: ACCEPTED })})`);
}

/* Serialized into the page: it cannot close over anything in this module. */
async function auditInPage({ selector, scheme, disable = [], only, accepted }) {
  const violations = [];
  let undecided = 0;
  let states = 0;

  const root = document.documentElement;
  // A page that picks a theme of its own keeps it.
  if (scheme && ["", "light", "dark"].includes(root.dataset.theme ?? "")) {
    root.dataset.theme = scheme;
  }

  const settle = async () => {
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
    for (const animation of document.getAnimations()) {
      // An infinite animation has no end to jump to.
      if (animation.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY) {
        animation.finish();
      }
    }
  };

  const check = async (context, state) => {
    await settle();
    const result = await axe.run(context, {
      resultTypes: ["violations", "incomplete"],
      rules: Object.fromEntries(disable.map((id) => [id, { enabled: false }])),
      ...(only ? { runOnly: only } : {}),
    });
    for (const { nodes } of result.incomplete) undecided += nodes.length;
    for (const { id, impact, nodes } of result.violations) {
      const exceptions = accepted.filter((entry) => entry.rule === id);
      for (const node of nodes) {
        const element = document.querySelector(node.target[0]);
        if (exceptions.some((entry) => element?.matches(entry.selector))) continue;
        const contrast = node.any.find((entry) => entry.data?.contrastRatio)?.data;
        violations.push({
          rule: id,
          impact,
          state,
          target: node.target.join(" "),
          html: node.html.replace(/\s+/g, " ").slice(0, 160),
          detail: contrast
            ? `${contrast.fgColor} on ${contrast.bgColor}: ${contrast.contrastRatio}, needs ${contrast.expectedContrastRatio}`
            : node.failureSummary.split("\n").slice(1, 2).join("").trim(),
        });
      }
    }
  };

  const scope = selector ? document.querySelector(selector) : document;
  await check(scope, "initial");

  const checkOpen = async (element, state) => {
    await settle();
    if (!element?.checkVisibility()) return;
    states++;
    await check(element, state);
  };

  const opened = new Set();
  for (const trigger of scope.querySelectorAll(
    '[command="show-modal"], [data-enhance~="flyout"]',
  )) {
    const id = trigger.getAttribute("commandfor") ?? trigger.getAttribute("aria-controls");
    if (!id || opened.has(id) || !trigger.checkVisibility()) continue;
    opened.add(id);
    trigger.click();
    const panel = document.getElementById(id);
    await checkOpen(panel, `open #${id}`);
    if (panel?.localName === "dialog") panel.close();
    else trigger.click();
  }

  for (const form of scope.querySelectorAll('form[data-enhance~="validation"]')) {
    if (!form.checkVisibility() || form.checkValidity()) continue;
    form.requestSubmit();
    await checkOpen(form, "invalid form");
    await checkOpen(document.querySelector("[data-status].is-open"), "status bar");
  }
  return { violations, undecided, states };
}

export function formatViolation({ rule, state, target, html, detail }) {
  return `${rule} (${state}) ${target}\n    ${html}\n    ${detail}`;
}
