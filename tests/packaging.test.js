import { expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { publicJsExports, sourceModuleForJsExport } from "./helpers/package-exports.js";

const ROOT = join(import.meta.dir, "..");

// The packed CLI imports its CSS engine from the declared dependency. Link
// whatever this checkout resolved (local file link or registry install) into
// the consumer tree: the tarball proves the package layout, not npm's
// resolution.
function linkWebUtils(modules) {
  mkdirSync(join(modules, "@lekoala"), { recursive: true });
  const source = dirname(fileURLToPath(import.meta.resolve("@lekoala/web-utils/package.json")));
  symlinkSync(source, join(modules, "@lekoala", "web-utils"), "junction");
}

// A published package must install from a registry version. Until web-utils
// 0.5.0 is published, the migration branch pins the sibling checkout; that one
// specifier is allowed, and nothing else may leak into a packed manifest.
function expectInstallableEngine(spec) {
  expect(spec, "@lekoala/web-utils must be a production dependency").toBeTruthy();
  expect(spec, "link: and workspace: are never publishable").not.toMatch(/^(?:link:|workspace:)/);
  if (spec.startsWith("file:")) {
    expect(spec, "only the migration's sibling checkout may use a file link").toBe(
      "file:../web-utils",
    );
    return;
  }
  expect(spec).toMatch(/^\^?\d+\.\d+\.\d+/);
}

function readJson(path) {
  return JSON.parse(readFileSync(join(ROOT, path), "utf8"));
}

function exportTarget(spec, exact, wildcards) {
  if (exact[spec]) return exact[spec];
  const matches = wildcards
    .filter(([key]) => {
      const [prefix, suffix] = key.split("*");
      return spec.startsWith(prefix) && spec.endsWith(suffix);
    })
    .sort(([a], [b]) => b.replace("*", "").length - a.replace("*", "").length);
  if (matches.length === 0) return null;
  const [key, target] = matches[0];
  const [prefix, suffix] = key.split("*");
  return target.replace("*", spec.slice(prefix.length, spec.length - suffix.length));
}

test("package ships built assets, not theme demo sources", () => {
  const pkg = readJson("package.json");
  const files = pkg.files;

  expect(files).toContain("dist");
  expect(files).toContain("src/css/*.css");
  expect(files).toContain("src/css/core");
  expect(files).toContain("src/css/layout");
  expect(files).toContain("src/css/typography");
  expect(files).toContain("src/css/forms");
  expect(files).toContain("src/css/components");
  expect(files).toContain("src/css/effects");
  expect(files).toContain("src/css/utilities");
  expect(files).toContain("src/cli");
  expect(files).toContain("src/tooling");
  expect(files).not.toContain("src/css/themes");
  expect(files).toContain("reserved-classes.json");
  expect(files).not.toContain("src/css");
  expect(files).not.toContain("src/css/optional");
  expect(pkg.exports["./reserved-classes.json"]).toBe("./reserved-classes.json");
  expect(existsSync(join(ROOT, pkg.exports["./reserved-classes.json"]))).toBe(true);
  for (const manifest of ["components.json", "forms.json", "tokens.json"]) {
    expect(files).toContain(manifest);
    expect(pkg.exports[`./${manifest}`]).toBe(`./${manifest}`);
    expect(existsSync(join(ROOT, manifest))).toBe(true);
  }
  expect(pkg.bin["actual-css"]).toBe("./src/cli/actual-css.js");
  expect(existsSync(join(ROOT, pkg.bin["actual-css"]))).toBe(true);
  expectInstallableEngine(pkg.dependencies?.["@lekoala/web-utils"]);

  // The preset palettes are reference/demo material, not importable
  // entrypoints and not shipped sources: the theme contract is the
  // deliverable. Asserted so restoring either has to be a deliberate change.
  expect(pkg.exports["./css/themes"]).toBeNull();
  expect(pkg.exports["./css/themes/*"]).toBeNull();
});

// The standalone bundles ship alongside declarations for the source exports.
test("dist contains the published bundles and declarations", () => {
  const files = readdirSync(join(ROOT, "dist")).sort();
  expect(files).toEqual(["actual.full.css", "actual.full.js", "actual.full.min.css", "types"]);
});

test("every JS export resolves to source and a generated declaration", () => {
  const pkg = readJson("package.json");

  for (const exportPath of publicJsExports()) {
    const module = sourceModuleForJsExport(exportPath);
    const target = pkg.exports[exportPath];
    expect(Object.keys(target)[0], exportPath).toBe("types");
    expect(target.types, exportPath).toBe(`./dist/types/${module}.d.ts`);
    expect(target.default, exportPath).toBe(`./src/js/${module}.js`);
    expect(existsSync(join(ROOT, target.types)), exportPath).toBe(true);
    expect(existsSync(join(ROOT, target.default)), exportPath).toBe(true);
  }
});

test("every non-null CSS export path resolves to an existing source file", () => {
  const pkg = readJson("package.json");

  for (const [exportPath, target] of Object.entries(pkg.exports)) {
    if (target === null) continue;
    if (!exportPath.startsWith("./css")) continue;
    // Skip glob patterns like ./css/* and ./css/themes/*
    if (exportPath.includes("*")) continue;

    const filePath = join(ROOT, target);
    expect(existsSync(filePath)).toBe(true);
  }
});

test("every CSS family leaf resolves through an export", () => {
  const pkg = readJson("package.json");
  const exact = {};
  const wildcards = [];
  for (const [exportPath, target] of Object.entries(pkg.exports)) {
    if (target === null || !exportPath.startsWith("./css")) continue;
    if (exportPath.includes("*")) wildcards.push([exportPath, target]);
    else exact[exportPath] = target;
  }

  const cssDir = join(ROOT, "src", "css");
  for (const family of ["layout", "typography", "forms", "components", "effects", "utilities"]) {
    const dir = join(cssDir, family);
    for (const entry of readdirSync(dir)) {
      if (!entry.endsWith(".css")) continue;
      const basename = entry.replace(/\.css$/, "");
      const spec = `./css/${family}/${basename}`;
      const target = exportTarget(spec, exact, wildcards);
      expect(target, `${spec} must resolve through an export`).toBeTruthy();
      expect(existsSync(join(ROOT, target)), `${spec} must resolve to an existing file`).toBe(true);
    }
  }
});

test("every public CSS wildcard export matches existing files", () => {
  const pkg = readJson("package.json");

  for (const [exportPath, target] of Object.entries(pkg.exports)) {
    if (target === null || !exportPath.startsWith("./css")) continue;
    if (!exportPath.includes("*")) continue;

    const [prefix, suffix] = exportPath.split("*");
    const [targetPrefix, targetSuffix] = target.split("*");
    const dir = join(ROOT, targetPrefix);
    expect(existsSync(dir), `directory for ${exportPath} must exist`).toBe(true);

    const files = readdirSync(dir).filter((file) => file.endsWith(targetSuffix));
    expect(files.length, `${exportPath} must match at least one file`).toBeGreaterThan(0);

    for (const file of files) {
      const basename = file.slice(0, -targetSuffix.length);
      const spec = `${prefix}${basename}${suffix}`;
      const resolved = join(ROOT, `${targetPrefix}${basename}${targetSuffix}`);
      expect(existsSync(resolved), `${spec} must resolve to an existing file`).toBe(true);
    }
  }
});

test("the js entry split keeps the loader and built-ins separate", () => {
  const indexJs = readFileSync(join(ROOT, "src/js/index.js"), "utf8");
  const fullJs = readFileSync(join(ROOT, "src/js/full.js"), "utf8");
  const imports = (src) =>
    [...src.matchAll(/import\s+(?:[^"']+\s+from\s+)?["']([^"']+)["']/g)].map((match) => match[1]);

  expect(imports(indexJs)).toEqual(["./enhancement-loader.js"]);

  const builtins = [
    "./flyout.js",
    "./context-menu.js",
    "./dialog.js",
    "./dismiss.js",
    "./tab.js",
    "./tooltip.js",
    "./scrollspy.js",
    "./in-view.js",
    "./filter.js",
    "./mask.js",
    "./password.js",
    "./range.js",
    "./validation.js",
    "./dirty.js",
    "./ajax.js",
    "./status.js",
  ];
  const fullImports = imports(fullJs);
  expect(fullImports.slice(0, -1)).toEqual(builtins);
  expect(fullImports.at(-1)).toBe("./index.js");

  // full.js is also the extension API: the same entry that enables every
  // built-in exposes enhance() and friends from the same module graph.
  expect(fullJs).toContain('from "./enhance.js"');
  for (const name of ["enhance", "applyEnhancement", "registerEnhancement"]) {
    expect(fullJs).toContain(name);
  }
});

/*
 * End-to-end packaging check: actually pack the package (npm pack honors the
 * `files` allowlist and runs no prepublishOnly), then inspect the tarball for
 * the files backing the critical public exports. This guards the real
 * distribution, not just the package.json manifest.
 */
async function spawn(cmd, args, opts = {}) {
  const proc = Bun.spawn([cmd, ...args], { stdout: "pipe", stderr: "pipe", ...opts });
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { code: await proc.exited, stdout, stderr };
}

let packTools;
async function packAvailable() {
  if (packTools !== undefined) return packTools;
  try {
    const npm = await spawn("npm", ["--version"]);
    const tar = await spawn("tar", ["--version"]);
    packTools = npm.code === 0 && tar.code === 0;
  } catch {
    packTools = false;
  }
  // CI must pack; locally the skip is said aloud, not left to the summary.
  if (!packTools && process.env.CI) throw new Error("packaging tests need npm and tar in CI");
  if (!packTools) console.warn("packaging tests skipped: npm or tar not found");
  return packTools;
}
const packTest = (await packAvailable()) ? test : test.skip;

packTest("packed tarball ships public exports with usable JS declarations", async () => {
  const dir = mkdtempSync(join(tmpdir(), "actual-pack-"));
  try {
    const pack = await spawn("npm", ["pack", "--pack-destination", dir], { cwd: ROOT });
    expect(pack.code, `npm pack failed:\n${pack.stderr}`).toBe(0);

    const tarball = readdirSync(dir).find((file) => file.endsWith(".tgz"));
    expect(tarball, "npm pack must produce a tarball").toBeTruthy();

    // Relative name plus cwd: GNU tar reads an absolute Windows path
    // ("C:\...") as a remote host spec and refuses to open it.
    const list = await spawn("tar", ["-tzf", tarball], { cwd: dir });
    expect(list.code, `tar must list the tarball:\n${list.stderr}`).toBe(0);
    const entries = list.stdout.split(/\r?\n/);

    const critical = [
      "package/dist/actual.full.min.css", // actual-css, actual-css/full
      "package/src/css/actual.css", // actual-css/css
      "package/dist/actual.full.js", // zero-config runtime
      ...publicJsExports().flatMap((exportPath) => {
        const module = sourceModuleForJsExport(exportPath);
        return [`package/src/js/${module}.js`, `package/dist/types/${module}.d.ts`];
      }),
      "package/src/cli/actual-css.js", // actual-css bin
      "package/src/css/layout/index.css", // actual-css/css/layout
      "package/src/css/layout/column-layout.css", // actual-css/css/layout/column-layout
      "package/src/tooling/css-source.js", // shared comment stripping for the tooling
      "package/src/css/actual.full.css", // measured by `actual-css design`
      "package/src/tooling/design-export.js", // actual-css design
      "package/src/tooling/penpot-plugin/plugin.js", // copied next to the export
      "package/src/tooling/theme-contrast.js", // actual-css contrast
      "package/src/tooling/color.js", // contrast math, shared with the reports
      "package/reserved-classes.json", // actual-css/reserved-classes.json
      "package/components.json", // actual-css/components.json
      "package/forms.json", // actual-css/forms.json
      "package/tokens.json", // actual-css/tokens.json
    ];
    for (const entry of critical) {
      expect(entries, `tarball must contain ${entry}`).toContain(entry);
    }

    // Design notes are contributor material, linked on GitHub, not shipped.
    expect(entries.filter((entry) => entry.startsWith("package/docs/design-notes/"))).toEqual([]);

    // A shipped document is read from node_modules by agents (llms.txt, the
    // skill): every relative link must land inside the tarball, so trimming
    // `files` cannot strand a link the way docs/design-notes would have.
    // Demo links are the exception: demo/ is published on the site, where
    // check:links and build:pages verify them.
    const shipped = new Set(entries);
    const docs = entries.filter((entry) => /\.md$|llms\.txt$/.test(entry));
    const broken = [];
    for (const doc of docs) {
      const text = readFileSync(join(ROOT, doc.slice("package/".length)), "utf8");
      for (const [, href] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(?:[a-z]+:|#)/i.test(href)) continue;
        const target = posix.join(posix.dirname(doc), href.split("#")[0]).replace(/\/$/, "");
        if (href.includes("demo/")) continue;
        const found =
          shipped.has(target) || entries.some((entry) => entry.startsWith(`${target}/`));
        if (!found) broken.push(`${doc} -> ${href}`);
      }
    }
    expect(broken, "shipped docs link to files outside the package").toEqual([]);

    const modules = join(dir, "node_modules");
    mkdirSync(modules);
    const extract = await spawn("tar", ["-xzf", tarball, "-C", "node_modules"], { cwd: dir });
    expect(extract.code, `tar failed:\n${extract.stderr}`).toBe(0);
    renameSync(join(modules, "package"), join(modules, "actual-css"));
    linkWebUtils(modules);
    const shippedManifest = JSON.parse(
      readFileSync(join(modules, "actual-css", "package.json"), "utf8"),
    );
    expectInstallableEngine(shippedManifest.dependencies?.["@lekoala/web-utils"]);
    const imports = publicJsExports().map((path) => `import "actual-css${path.slice(1)}";`);
    const fixture = readFileSync(join(ROOT, "tests/fixtures/consumer-types.mjs"), "utf8");
    writeFileSync(join(dir, "consumer.mjs"), [...imports, fixture].join("\n"));

    const run = await spawn(
      "node",
      [
        join(ROOT, "node_modules/typescript/bin/tsc"),
        "--module",
        "nodenext",
        "--allowJs",
        "--checkJs",
        "--strict",
        "--noEmit",
        "--noUncheckedSideEffectImports",
        "consumer.mjs",
      ],
      { cwd: dir },
    );
    expect(run.code, `consumer type check failed:\n${run.stdout}${run.stderr}`).toBe(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The CLI is only useful if bare specifiers resolve from an installed package:
// inside the repo they would resolve by self-reference, which proves nothing
// about what `files` and `exports` actually publish.
packTest("the packed CLI bundles a consumer stylesheet from node_modules", async () => {
  const dir = mkdtempSync(join(tmpdir(), "actual-consumer-"));
  try {
    const pack = await spawn("npm", ["pack", "--pack-destination", dir], { cwd: ROOT });
    expect(pack.code, `npm pack failed:\n${pack.stderr}`).toBe(0);

    const tarball = readdirSync(dir).find((file) => file.endsWith(".tgz"));
    expect(tarball, "npm pack must produce a tarball").toBeTruthy();

    const modules = join(dir, "node_modules");
    mkdirSync(modules, { recursive: true });
    const extract = await spawn("tar", ["-xzf", tarball, "-C", "node_modules"], { cwd: dir });
    expect(extract.code, `tar failed:\n${extract.stderr}`).toBe(0);
    renameSync(join(modules, "package"), join(modules, "actual-css"));
    linkWebUtils(modules);

    writeFileSync(
      join(dir, "entry.css"),
      [
        '@import "https://example.com/fonts.css";',
        '@import "actual-css/css" layer(actual);',
        '@import "actual-css/css/components/button" layer(actual);',
        '@import "app.css";',
        '@import "./theme.css";   /* project theme */',
      ].join("\n"),
    );
    writeFileSync(join(dir, "app.css"), ".app { color: red; }\n");
    writeFileSync(join(dir, "theme.css"), ":root { --brand: teal; }\n");

    const run = await spawn(
      "node",
      [
        join(modules, "actual-css", "src", "cli", "actual-css.js"),
        "bundle",
        "entry.css",
        "--out",
        join(dir, "out", "bundle.css"),
      ],
      { cwd: dir },
    );
    expect(run.code, `CLI failed:\n${run.stderr}`).toBe(0);

    const bundled = readFileSync(join(dir, "out", "bundle.css"), "utf8");
    expect(bundled.split("\n")[0]).toBe('@import "https://example.com/fonts.css";');
    expect(bundled.match(/@import/g), "only the remote import may survive").toHaveLength(1);
    expect(bundled).toContain(".app { color: red; }");
    expect(bundled).toContain("--brand: teal;");
    expect(bundled).toContain("@layer actual {");
    expect(bundled).toContain(".btn");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/*
 * The reserved-classes export is public API, but .gitattributes marks scripts/
 * (the tooling that generated it) as export-ignore — fine for a build script,
 * fatal for the file those exports point at. git archive resolves attributes
 * on the concrete path, so assert the contract by asking git about the file,
 * not by reading pattern order. Missing the file or flipping the flag must
 * fail here rather than break a git-archive-based distribution silently.
 */
let gitTools;
async function gitAvailable() {
  if (gitTools !== undefined) return gitTools;
  try {
    const git = await spawn("git", ["--version"]);
    gitTools = git.code === 0;
  } catch {
    gitTools = false;
  }
  return gitTools;
}

const gitTest = (await gitAvailable()) ? test : test.skip;

gitTest("the public reserved-classes export is never export-ignored", async () => {
  const pkg = readJson("package.json");
  const target = pkg.exports["./reserved-classes.json"];
  expect(target, "reserved-classes export must stay a repo-root file").toBe(
    "./reserved-classes.json",
  );
  expect(existsSync(join(ROOT, target)), "reserved-classes export target must exist").toBe(true);

  const attr = await spawn("git", ["check-attr", "export-ignore", "--", "reserved-classes.json"], {
    cwd: ROOT,
  });
  expect(attr.code, `git check-attr failed:\n${attr.stderr}`).toBe(0);
  expect(attr.stdout).not.toContain("set");
});
