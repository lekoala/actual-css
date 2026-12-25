/*
 * Measures dist/ plus the in-memory core and writes size-report.json.
 *
 * Runs before build:docs in build:all, never after: the docs home renders its
 * stat strip from this report, so a build that measures last publishes the
 * previous run's figures — and the deployed site, built once in CI, would
 * show them. It reads dist/ and src/css alone, so it fits anywhere after
 * build:dist and build:js.
 *
 * The report is a local artifact, git-ignored and regenerated on every run, so
 * it is never compared across commits: the budgets below are the guardrail,
 * and they are measured from a dist/ CI has just rebuilt.
 */
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync } from "node:zlib";
import { minifyCss } from "@lekoala/web-utils/css";
import { bundleCss } from "@lekoala/web-utils/css/bundle";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const SRC = join(ROOT, "src", "css");
const DIST = join(ROOT, "dist");

/*
 * Absolute brotli budgets. Edited by hand when the project deliberately grows;
 * build:size never rewrites its own limits, so a measurement run cannot raise
 * the bar.
 *
 * The core budget is the one that has to hurt: every composition, modular or
 * full, starts from it. It is measured by bundling src/css/actual.css in
 * memory, because the core is not published as a compiled artifact. The full
 * bundle is every family concatenated, so its budget guards against runaway
 * growth, not against a component gaining a layer.
 */
const BUDGETS = {
  coreCssBrotli: 3100, // src/css/actual.css, minified in memory (current 3045; .dashed stroke axis and its @property)
  fullCssBrotli: 24500, // actual.full.min.css (current 24370; .app-nav counters/sections/density, .nav-list-actions, .indicator overlap, badge/avatar/button fixes)
  fullJsBrotli: 24200, // actual.full.js (current 24095; ajax shared-target serialization and submission data)
};

async function collectCSS(root, base = "") {
  const entries = await readdir(root, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const full = join(root, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      files.push(...(await collectCSS(full, rel)));
    } else if (entry.name.endsWith(".css")) {
      files.push(rel);
    }
  }

  return files;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function distMetrics(names) {
  const metrics = {};

  for (const name of names) {
    try {
      const code = await readFile(join(DIST, name));
      metrics[name] = {
        bytes: code.length,
        brotli: brotliCompressSync(code).length,
      };
    } catch {
      metrics[name] = null;
    }
  }

  return metrics;
}

async function main() {
  const cssFiles = await collectCSS(SRC);

  const rows = [];
  let totalRaw = 0;

  for (const rel of cssFiles) {
    const st = await stat(join(SRC, rel));
    totalRaw += st.size;
    rows.push({ file: rel, raw: st.size });
  }

  rows.sort((a, b) => b.raw - a.raw || a.file.localeCompare(b.file, "en"));

  const coreCode = Buffer.from(minifyCss(await bundleCss(join(SRC, "actual.css"))));
  const core = { bytes: coreCode.length, brotli: brotliCompressSync(coreCode).length };

  const dist = await distMetrics(["actual.full.css", "actual.full.min.css", "actual.full.js"]);

  // ── Print source table ─────────────────────────────────
  const colFile = 38;
  const colRaw = 10;

  console.log();
  console.log("─".repeat(colFile + 3 + colRaw));
  console.log(`  ${"File".padEnd(colFile)}  ${"Raw".padStart(colRaw)}`);
  console.log("─".repeat(colFile + 3 + colRaw));

  for (const { file, raw } of rows) {
    console.log(`  ${file.padEnd(colFile)}  ${formatBytes(raw).padStart(colRaw)}`);
  }

  console.log("─".repeat(colFile + 3 + colRaw));
  const count = `${rows.length} source files`;
  console.log(`  ${count.padEnd(colFile)}  ${formatBytes(totalRaw).padStart(colRaw)}`);
  console.log();

  // ── Dist report ────────────────────────────────────────
  const sections = [];

  sections.push(
    `Core (src/css/actual.css, minified): ${formatBytes(core.bytes)} → ${formatBytes(core.brotli)} brotli`,
  );
  if (dist["actual.full.min.css"]) {
    const { bytes, brotli } = dist["actual.full.min.css"];
    sections.push(
      `Full (actual.full.min.css): ${formatBytes(bytes)} → ${formatBytes(brotli)} brotli`,
    );
  }
  if (dist["actual.full.js"]) {
    const { bytes, brotli } = dist["actual.full.js"];
    sections.push(
      `JS full (actual.full.js): ${formatBytes(bytes)} → ${formatBytes(brotli)} brotli`,
    );
  }

  for (const line of sections) {
    console.log(`  ${line}`);
  }
  console.log();

  // ── Report ─────────────────────────────────────────────
  const report = {
    totalRaw,
    core: { minified: core.bytes, brotli: core.brotli },
    full: dist["actual.full.min.css"]
      ? { minified: dist["actual.full.min.css"].bytes, brotli: dist["actual.full.min.css"].brotli }
      : null,
    js: {
      full: dist["actual.full.js"]
        ? { bytes: dist["actual.full.js"].bytes, brotli: dist["actual.full.js"].brotli }
        : null,
    },
    fileCount: rows.length,
    files: rows,
  };

  const guarded = [
    ["core CSS (in memory)", core.brotli, BUDGETS.coreCssBrotli],
    ["full CSS (actual.full.min.css)", dist["actual.full.min.css"]?.brotli, BUDGETS.fullCssBrotli],
    ["full JS (actual.full.js)", dist["actual.full.js"]?.brotli, BUDGETS.fullJsBrotli],
  ];

  const exceeded = [];
  for (const [label, brotli, limit] of guarded) {
    if (brotli == null) continue;
    const ok = brotli <= limit;
    // Exact bytes: budgets are set in bytes, and a one-decimal KB rounding
    // printed "2.9 KB (budget 2.8 KB)" for an overrun of a few dozen bytes.
    console.log(`  ${label}: ${brotli} B brotli (budget ${limit} B)${ok ? "" : " — EXCEEDED"}`);
    if (!ok) exceeded.push(label);
  }

  if (exceeded.length > 0) {
    console.error(`Size budget exceeded: ${exceeded.join(", ")}.`);
    process.exit(1);
  }

  const reportPath = join(ROOT, "size-report.json");
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log("Report written to size-report.json");
}

main();
