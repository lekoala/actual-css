/*
 * Every live docs example, audited alone with axe in light and dark: the
 * markup we recommend, not fixtures written to pass. Each one is injected in
 * turn into a single page with the runtime loaded.
 *
 * An example is a fragment, so the rules about a whole page (landmarks, heading
 * levels) are off here; bun run report:a11y runs them on complete pages. Zero
 * violations is not proof of accessibility: axe leaves some nodes undecided,
 * and keyboard, focus and non-text contrast have their own tests.
 */
import { expect } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { scanCodeFences } from "../../scripts/docs/markdown.js";
import {
  audit,
  formatViolation,
  installAxe,
  SCHEMES,
  schemeMedia,
} from "../../scripts/utils/axe.js";
import { fixtureUrl, withBrowserPage } from "../../scripts/utils/browser.js";
import { browserSuite } from "./browser-suite.js";

const { it } = await browserSuite();

const PAGE_RULES = ["heading-order", "landmark-one-main", "page-has-heading-one", "region"];

const bundle = await Bun.build({ entrypoints: ["src/js/full.js"], format: "iife", write: false });
if (!bundle.success) throw new AggregateError(bundle.logs, "Runtime bundle failed");
const runtime = await bundle.outputs[0].text();

const DOCS = "docs/pages";
const examples = [];
for (const file of [...new Bun.Glob("**/*.md").scanSync(DOCS)].sort()) {
  const fences = scanCodeFences(await readFile(join(DOCS, file), "utf8"));
  const demos = fences.filter((fence) => fence.demo);
  demos.forEach((fence, index) => {
    examples.push({ name: `${file} · example ${index + 1}`, html: fence.content });
  });
}

const show = (view, html) =>
  view.evaluate(`(() => {
    document.getElementById("example").innerHTML = ${JSON.stringify(html)};
  })()`);

async function auditExamples(scheme, list) {
  const failures = [];
  await withBrowserPage(
    fixtureUrl("tests/browser/docs-examples-a11y.html"),
    async (view) => {
      await view.evaluate(`(() => { ${runtime} })()`);
      await installAxe(view);
      for (const { name, html } of list) {
        await show(view, html);
        // Semantics do not depend on the scheme; colors do.
        const only = scheme === "dark" ? ["color-contrast"] : undefined;
        const options = { selector: "#example", scheme, only, disable: only ? [] : PAGE_RULES };
        const { violations } = await audit(view, options);
        failures.push(...violations.map((entry) => `${name}: ${formatViolation(entry)}`));
      }
    },
    { mediaFeatures: schemeMedia(scheme) },
  );
  return failures;
}

it("the audit reports a violation, in the page and in what it opens", async () => {
  const failures = await auditExamples("light", [
    {
      name: "control",
      html: `<p style="color: #ccc; background: #fff">Pale</p>
        <button class="btn" type="button" commandfor="control" command="show-modal">Open</button>
        <dialog class="modal" id="control" aria-label="Control"><input class="input"></dialog>`,
    },
  ]);
  expect(failures).toHaveLength(2);
  expect(failures[0]).toContain("color-contrast (initial)");
  expect(failures[1]).toContain("label (open #control)");
});

for (const scheme of SCHEMES) {
  it(`docs examples have no axe violation in ${scheme}`, async () => {
    expect(examples.length).toBeGreaterThan(0);
    expect(await auditExamples(scheme, examples)).toEqual([]);
  });
}
