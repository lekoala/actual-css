/*
 * Accessibility report — audits complete pages with axe, in light and dark:
 * every built docs page (site/) and every demo template, with their dialogs,
 * flyouts and invalid forms opened.
 *
 * Usage:
 *   bun scripts/report-a11y.js [page...]
 *
 * A report, not a gate: it always exits 0. It includes the page-level rules
 * (landmarks, heading order) that bun run test:a11y turns off for isolated
 * examples, where a docs page legitimately embeds an example's own <main>.
 * Some findings are deliberate, such as the failing pairs contrast-contexts
 * exists to show. "Undecided" nodes are those axe could not measure, mostly
 * text over a gradient or an image; they need a person or our contrast tools.
 *
 * site/ is build output: its markup is that of the last build:docs. Stylesheets
 * are swapped for their sources, as with --src-css.
 */
import { join } from "node:path";
import { audit, installAxe, SCHEMES, schemeMedia } from "./utils/axe.js";
import { fixtureUrl, withBrowserPage } from "./utils/browser.js";

const ROOT = join(import.meta.dirname, "..");
const TABS = 6;

// The stylesheet swap reports on stderr for every page; it is always on here.
process.env.NODE_ENV = "test";

const pages = process.argv.slice(2);
if (pages.length === 0) {
  for (const pattern of ["site/**/*.html", "demo/templates/*.html"]) {
    pages.push(...[...new Bun.Glob(pattern).scanSync(ROOT)].sort());
  }
}

const findings = new Map();
const failed = [];
let undecided = 0;
let states = 0;

async function auditPage(page, scheme) {
  const result = await withBrowserPage(
    fixtureUrl(page, ROOT),
    async (view) => {
      await installAxe(view);
      // Semantics do not depend on the scheme; colors do.
      return audit(view, { scheme, only: scheme === "dark" ? ["color-contrast"] : undefined });
    },
    { width: 1280, settleMs: 150, sourceCss: true, mediaFeatures: schemeMedia(scheme) },
  );
  undecided += result.undecided;
  states += result.states;
  for (const { rule, impact, target, html, detail } of result.violations) {
    const key = `${rule} [${impact}]`;
    if (!findings.has(key)) findings.set(key, new Map());
    const byPage = findings.get(key);
    const pageKey = rule === "color-contrast" ? `${page} (${scheme})` : page;
    if (!byPage.has(pageKey)) byPage.set(pageKey, []);
    byPage.get(pageKey).push(rule === "color-contrast" ? `${target}  ${detail}` : html);
  }
}

const queue = SCHEMES.flatMap((scheme) => pages.map((page) => [page, scheme]));
const worker = async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    try {
      await auditPage(...job);
    } catch (error) {
      failed.push(`${job.join(" ")}: ${error.message.split("\n")[0]}`);
    }
  }
};
await Promise.all(Array.from({ length: TABS }, worker));

for (const [rule, byPage] of [...findings].sort(([a], [b]) => a.localeCompare(b, "en"))) {
  console.log(`\n${rule}`);
  for (const [page, nodes] of [...byPage].sort(([a], [b]) => a.localeCompare(b, "en"))) {
    console.log(`  ${page} × ${nodes.length}\n      ${nodes[0]}`);
  }
}
const total = [...findings.values()].flatMap((byPage) => [...byPage.values()]).flat().length;
console.log(
  `\n${pages.length} pages, ${states} opened states: ${total} violations, ${undecided} undecided.`,
);
for (const line of failed) console.error(`Not audited: ${line}`);
