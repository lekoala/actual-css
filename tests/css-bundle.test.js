import { afterAll, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { minifyCss } from "@lekoala/web-utils/css";
import { bundleCss } from "@lekoala/web-utils/css/bundle";

const ROOT = join(import.meta.dir, "..");
const roots = [];

// Fixtures live inside the repo on purpose: bare specifiers such as
// "actual-css/css" then resolve through the package's own exports map, the
// same way they resolve from a consumer's node_modules.
async function fixture(files) {
  const parent = join(ROOT, "tmp");
  await mkdir(parent, { recursive: true });

  const root = await mkdtemp(join(parent, "actual-bundle-"));
  roots.push(root);

  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, content);
  }

  return root;
}

async function spawn(cmd, args, opts = {}) {
  const proc = Bun.spawn([cmd, ...args], { stdout: "pipe", stderr: "pipe", ...opts });
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);

  return { code: await proc.exited, stdout, stderr };
}

// A url() argument without its quotes, for resolving against the output file.
function urlValues(css) {
  return [...css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3],
  );
}

function resolveUrls(css, outputFile) {
  return urlValues(css).map((value) => new URL(value, pathToFileURL(outputFile)).href);
}

function fileUrl(path) {
  return pathToFileURL(path).href;
}

afterAll(async () => {
  await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

test("bundleCss resolves Actual CSS subpaths and relative files", async () => {
  const root = await fixture({
    "entry.css": ['@import "actual-css/css";', '@import "./local.css";'].join("\n"),
    "local.css": ".app { color: red; }\n",
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  expect(bundled).toContain(".app { color: red; }");
  expect(bundled).not.toContain('@import "actual-css/css";');
  expect(bundled).not.toContain('@import "./local.css";');
});

test("bundleCss resolves relative files written without a ./ prefix", async () => {
  const root = await fixture({
    "entry.css": '@import "local.css";\n',
    "local.css": ".app { color: red; }\n",
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  expect(bundled).toContain(".app { color: red; }");
  expect(bundled).not.toContain("@import");
});

test("bundleCss keeps imports carrying a trailing comment", async () => {
  const root = await fixture({
    "entry.css": '@import "./local.css";   /* my styles */\n',
    "local.css": ".app { color: red; }\n",
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  expect(bundled).toContain(".app { color: red; }");
  expect(bundled).not.toContain("@import");
});

test("legal repeated remote imports are preserved in order", async () => {
  const root = await fixture({
    "entry.css": [
      '@import "https://example.com/fonts.css";',
      '@import "https://example.com/theme.css";',
      '@import "https://example.com/fonts.css";',
      '@import "./local.css";',
      '@import "./other.css";',
    ].join("\n"),
    "local.css": ".app { color: red; }\n",
    "other.css": ".other { color: blue; }\n",
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  // All three imports stay above the first local rule, in source order.
  const positions = [
    bundled.indexOf('@import "https://example.com/fonts.css";'),
    bundled.indexOf('@import "https://example.com/theme.css";'),
    bundled.lastIndexOf('@import "https://example.com/fonts.css";'),
  ];
  expect(positions.every((position) => position !== -1)).toBe(true);
  expect(positions[0]).toBeLessThan(positions[1]);
  expect(positions[1]).toBeLessThan(positions[2]);
  expect(bundled.indexOf(".app { color: red; }")).toBeGreaterThan(positions[2]);
  expect(bundled).toContain(".other { color: blue; }");
});

test("a remote import after local rules is rejected", async () => {
  const root = await fixture({
    "entry.css": '.app { color: red; }\n@import "https://example.com/fonts.css";\n',
  });

  await expect(bundleCss(join(root, "entry.css"))).rejects.toThrow(/@import follows another rule/);
});

test("remote imports keep layer order after a layer statement", async () => {
  const root = await fixture({
    "entry.css": [
      "@layer base, theme;",
      '@import "/theme.css" layer(theme);',
      ".app { color: red; }",
    ].join("\n"),
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  // The order declaration must stay first: moving it after an import would
  // change the layer order the author declared.
  expect(bundled.startsWith("@layer base, theme;")).toBe(true);
  expect(bundled).toContain('@import "/theme.css" layer(theme);');
});

test("a remote import may follow a local import that emits no rule", async () => {
  const root = await fixture({
    "entry.css": [
      '@import "./order.css";',
      '@import "https://example.com/fonts.css";',
      ".app { color: red; }",
    ].join("\n"),
    "order.css": "@layer base, theme;\n",
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  // Only emitted rules close the window: a layer order statement does not.
  expect(bundled).toContain("@layer base, theme;");
  expect(bundled).toContain('@import "https://example.com/fonts.css";');
  expect(bundled.indexOf("@layer base, theme;")).toBeLessThan(
    bundled.indexOf('@import "https://example.com/fonts.css";'),
  );
});

test("a layered local import cannot precede a remote import", async () => {
  const root = await fixture({
    "entry.css": [
      '@import "./local.css" layer(base);',
      '@import "https://example.com/fonts.css";',
    ].join("\n"),
    "local.css": ".app { color: red; }\n",
  });

  await expect(bundleCss(join(root, "entry.css"))).rejects.toThrow(
    /External CSS @import cannot stay in cascade order/,
  );
});

test("bundleCss keeps @charset ahead of remote imports", async () => {
  const root = await fixture({
    "entry.css": [
      '@charset "utf-8";',
      '@import "https://example.com/fonts.css";',
      '@import "./local.css";',
    ].join("\n"),
    "local.css": ".app { color: red; }\n",
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  expect(bundled.startsWith('@charset "utf-8";\n@import "https://example.com/fonts.css";')).toBe(
    true,
  );
});

test("bundleCss flattens a layer(name) import into the matching @layer block", async () => {
  const root = await fixture({
    "entry.css": ["@layer reset, actual, app;", '@import "./core.css" layer(actual);'].join("\n"),
    "core.css": [
      ".base { color: red; }",
      "",
      "@layer overrides {",
      "  .base { color: blue; }",
      "}",
    ].join("\n"),
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  // The order statement keeps its place, the rules land in the named layer,
  // and a layer already inside the imported file becomes its sublayer.
  expect(bundled.trim().startsWith("@layer reset, actual, app;")).toBe(true);
  expect(bundled).toMatch(
    /@layer actual \{\s*\.base \{ color: red; \}\s*@layer overrides \{\s*\.base \{ color: blue; \}\s*\}\s*\}/,
  );
});

test("bundleCss flattens the css/layer entrypoint", async () => {
  const root = await fixture({
    "entry.css": '@import "actual-css/css/layer";\n',
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  expect(bundled).toContain("@layer actual {");
  expect(bundled).toContain("--icon-chevron:");
  expect(bundled).not.toContain("@import");
});

test("bundleCss flattens a bare layer import", async () => {
  const root = await fixture({
    "entry.css": '@import "./core.css" layer;\n',
    "core.css": ".base { color: red; }\n",
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  expect(bundled.trim()).toMatch(/^@layer \{\s*\.base \{ color: red; \}\s*\}$/);
});

test("bundleCss rejects the layer() spelling", async () => {
  const root = await fixture({
    "entry.css": '@import "./core.css" layer();\n',
    "core.css": ".base { color: red; }\n",
  });

  await expect(bundleCss(join(root, "entry.css"))).rejects.toThrow(
    /Unsupported CSS @import modifiers/,
  );
});

test("bundleCss rejects conditional import modifiers", async () => {
  const trailers = [
    "supports(display: grid)",
    "screen",
    "layer(actual) supports(display: grid)",
    "layer(actual) screen",
  ];

  for (const trailer of trailers) {
    const root = await fixture({
      "entry.css": `@import "./local.css" ${trailer};\n`,
      "local.css": ".app { color: red; }\n",
    });

    const failure = await bundleCss(join(root, "entry.css")).catch((error) => error);

    expect(failure.message, trailer).toContain("Unsupported CSS @import modifiers");
  }
});

test("a remote import under a layered import is rejected by name", async () => {
  const root = await fixture({
    "entry.css": '@import "./core.css" layer(actual);\n',
    "core.css": '@import "https://example.com/fonts.css";\n.base { color: red; }\n',
  });

  // The remote rules cannot be lifted out of the layer without changing
  // meaning; the diagnostic names the sheet and the reference.
  const failure = await bundleCss(join(root, "entry.css")).catch((error) => error);

  expect(failure.message).toContain("cannot stay in cascade order");
  expect(failure.message).toContain("https://example.com/fonts.css");
  expect(failure.message).toContain("core.css");
});

test("bundleCss reports unresolvable imports without leaking internals", async () => {
  const root = await fixture({
    "entry.css": '@import "not-a-real-package/style.css";\n',
  });

  const failure = await bundleCss(join(root, "entry.css")).catch((error) => error);

  expect(failure.message).toContain('Cannot resolve CSS @import "not-a-real-package/style.css"');
  expect(failure.message).not.toContain("__actual_css_resolve__");
});

test("bundleCss detects circular imports", async () => {
  const root = await fixture({
    "entry.css": '@import "./loop.css";\n',
    "loop.css": '@import "./entry.css";\n',
  });

  await expect(bundleCss(join(root, "entry.css"))).rejects.toThrow(/Circular CSS import/);
});

test("bundleCss keeps repeated local imports in order", async () => {
  const root = await fixture({
    "entry.css": '@import "./shared.css";\n@import "./shared.css";\n',
    "shared.css": ".shared { color: red; }\n",
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  expect(bundled.match(/\.shared \{ color: red; \}/g)).toHaveLength(2);
});

test("bundleCss reads a package subpath through the exports map", async () => {
  const root = await fixture({
    "entry.css": '@import "example/theme";\n',
    "node_modules/example/package.json": JSON.stringify({
      exports: { "./theme": "./theme.css" },
    }),
    "node_modules/example/theme.css": ".package { color: green; }\n",
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  expect(bundled).toContain(".package { color: green; }");
});

test("a neighbouring file wins over package resolution", async () => {
  const root = await fixture({
    "entry.css": '@import "theme.css";\n',
    "theme.css": ".local-wins { color: red; }\n",
    "node_modules/theme.css/package.json": JSON.stringify({ main: "index.css" }),
    "node_modules/theme.css/index.css": ".package-loses { color: blue; }\n",
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  expect(bundled).toContain(".local-wins { color: red; }");
  expect(bundled).not.toContain(".package-loses");
});

// Pass-through contract: the bundler flattens import graphs, it never rewrites
// the CSS language. Each snippet must come out of a real multi-file bundle
// character for character.
async function bundleSnippet(snippet) {
  const root = await fixture({
    "entry.css": '@import "actual-css/css/components/button";\n@import "./modern.css";\n',
    "modern.css": snippet,
  });

  return bundleCss(join(root, "entry.css"));
}

test("bundling preserves cascade layers and @scope", async () => {
  const snippet = [
    "@layer actual, app;",
    "",
    "@layer actual {",
    "  .card { padding: 1rem; }",
    "}",
    "",
    "@scope (.gallery) to (.gallery-item) {",
    "  :scope { display: grid; }",
    "",
    "  img { border-radius: 4px; }",
    "}",
  ].join("\n");

  expect(await bundleSnippet(snippet)).toContain(snippet);
});

test("bundling preserves native nesting", async () => {
  const snippet = [
    ".card {",
    "  color: red;",
    "",
    "  &:hover { color: blue; }",
    "",
    "  & .title { font-weight: 600; }",
    "",
    "  @media (width > 30rem) {",
    "    padding: 2rem;",
    "  }",
    "}",
  ].join("\n");

  expect(await bundleSnippet(snippet)).toContain(snippet);
});

test("bundling preserves container queries", async () => {
  const snippet = [
    ".panel { container: panel / inline-size; }",
    "",
    "@container panel (width > 30rem) {",
    "  .panel-body { display: flex; }",
    "}",
    "",
    "@container (width > 30rem) {",
    "  .panel-title { font-size: 1.5rem; }",
    "}",
  ].join("\n");

  expect(await bundleSnippet(snippet)).toContain(snippet);
});

test("bundling and minifying preserve modern color functions", async () => {
  const declarations = [
    "color: light-dark(#111, #eee);",
    "background: color-mix(in oklab, var(--brand) 60%, canvas);",
    "border-color: oklch(from var(--brand) l c h / 50%);",
    "outline-color: rgb(from var(--brand) r g b / 0.4);",
  ];
  const snippet = [".button {", ...declarations.map((line) => `  ${line}`), "}"].join("\n");

  const bundled = await bundleSnippet(snippet);
  expect(bundled).toContain(snippet);

  // Minifying only collapses comments and whitespace: no color function is
  // downgraded to an srgb fallback on the way out.
  const minified = minifyCss(bundled);
  for (const declaration of declarations) {
    expect(minified).toContain(declaration);
  }
});

test("bundling keeps authored fallback declarations and repeated values", async () => {
  const snippet = [
    ".fallback {",
    "  color: #123456;",
    "  color: oklch(30% 0.1 240);",
    "  background: red;",
    "  background: color-mix(in srgb, red 40%, blue);",
    "  --authored: 0px;",
    "}",
  ].join("\n");

  expect(await bundleSnippet(snippet)).toContain(snippet);
});

test("a modular consumer keeps layers, package subpaths and local fonts", async () => {
  const root = await fixture({
    "entry.css": [
      "@layer reset, actual, app;",
      '@import "https://example.com/fonts.css";',
      '@import "actual-css/css" layer(actual);',
      '@import "sample-kit/theme" layer(app);',
      '@import "./fonts.css";',
      '@import "./app.css";',
    ].join("\n"),
    "node_modules/sample-kit/package.json": JSON.stringify({
      exports: { "./theme": "./theme.css" },
    }),
    "node_modules/sample-kit/theme.css": ".kit { color: green; }\n",
    "fonts.css": '@font-face { src: url("./fonts/sans.woff2"); }\n',
    "app.css": '.app { background: url("./img/hero.webp"); }\n',
    "fonts/sans.woff2": "",
    "img/hero.webp": "",
  });
  const output = join(root, "public/build/app.css");

  const bundled = await bundleCss(join(root, "entry.css"), { outDir: dirname(output) });

  expect(bundled.startsWith("@layer reset, actual, app;")).toBe(true);
  expect(bundled).toContain('@import "https://example.com/fonts.css";');
  expect(bundled).toContain(".kit { color: green; }");
  expect(bundled).toMatch(/@layer actual \{[\s\S]*@layer app \{/);
  expect(resolveUrls(bundled, output)).toEqual(
    expect.arrayContaining([
      fileUrl(join(root, "fonts/sans.woff2")),
      fileUrl(join(root, "img/hero.webp")),
    ]),
  );
});

test("a full-framework recipe composes with local block CSS", async () => {
  const root = await fixture({
    // The source equivalent of the compiled `actual-css/full` a consumer
    // imports; the tarball's compiled artifact is exercised by the packaging
    // suite.
    "entry.css": '@import "actual-css/css/full";\n@import "./block.css";\n',
    "block.css": ".studio-hero { padding: 2rem; }\n",
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  expect(bundled).toContain(".studio-hero { padding: 2rem; }");
  expect(bundled).toContain(".btn {");
  expect(bundled).not.toContain("@import");
});

test("the CLI help documents the bundle command", async () => {
  const run = await spawn("node", [join(ROOT, "src", "cli", "actual-css.js"), "bundle", "--help"], {
    cwd: ROOT,
  });

  expect(run.code, run.stderr).toBe(0);
  expect(run.stdout).toContain("actual-css bundle INPUT --out FILE");
  expect(run.stdout).toContain("conditional modifiers are rejected");
});

test("the public CLI bundles custom stylesheets", async () => {
  const root = await fixture({
    "entry.css": '@import "actual-css/css/components/button";\n@import "./local.css";\n',
    "local.css": "/* remove me */\n.app { color: red; }\n",
  });
  const out = join(root, "dist", "custom.css");

  const run = await spawn(
    "node",
    [
      join(ROOT, "src", "cli", "actual-css.js"),
      "bundle",
      join(root, "entry.css"),
      "--out",
      out,
      "--minify",
    ],
    { cwd: ROOT },
  );

  expect(run.code, run.stderr).toBe(0);
  expect(run.stdout).toContain("Bundled");

  const bundled = await readFile(out, "utf8");
  // Braces are compact; the rule and its resolved import are present and the
  // ordinary comment is gone.
  expect(bundled).toContain(".app{color: red;}");
  expect(bundled).toContain("--btn-min-size:");
  expect(bundled).not.toContain("remove me");
  expect(bundled).not.toContain('@import "./local.css";');
});

test("url() targets resolve from the output file with query and fragment", async () => {
  const root = await fixture({
    "src/entry.css": '@import "./fonts/sans.css";\n.hero { background: url(img/hero.webp); }\n',
    "src/fonts/sans.css": [
      "@font-face {",
      '  src: url("./files/sans.woff2") format("woff2"),',
      "    url('files/sans.woff?#iefix') format(\"woff\");",
      "}",
    ].join("\n"),
  });
  const output = join(root, "public/build/app.css");

  const bundled = await bundleCss(join(root, "src/entry.css"), { outDir: dirname(output) });
  const resolved = resolveUrls(bundled, output);

  expect(resolved).toContain(fileUrl(join(root, "src/fonts/files/sans.woff2")));
  // A query and fragment are the author's: keep them on the resolved target.
  expect(resolved).toContain(`${fileUrl(join(root, "src/fonts/files/sans.woff"))}?#iefix`);
  expect(resolved).toContain(fileUrl(join(root, "src/img/hero.webp")));
});

test("bundleCss leaves absolute, data and fragment url() alone", async () => {
  const css = [
    ".a { background: url(data:image/svg+xml,%3Csvg%3E); }",
    '.b { background: url("/fonts/sans.woff2"); }',
    ".c { background: url(https://cdn.example/x.png); }",
    ".d { mask: url(#clip); }",
  ].join("\n");
  const root = await fixture({ "src/entry.css": `${css}\n` });

  const bundled = await bundleCss(join(root, "src/entry.css"), {
    outDir: join(root, "elsewhere"),
  });

  expect(bundled).toBe(`${css}\n`);
});

test("bundleCss leaves the framework's data URIs intact when rebasing", async () => {
  const file = join(ROOT, "src/css/components/rating.css");

  const rebased = await bundleCss(file, { outDir: join(ROOT, "tmp/out") });

  // The outline star clips with url(%23c) inside its quoted data URI.
  expect(rebased).toContain("clip-path='url(%23c)'");
  expect(rebased).toBe(await bundleCss(file));
});

test("bundleCss rebases only url() references, never text that looks like one", async () => {
  const css = [
    '.a::before { content: "url(img/a.png)"; }',
    "/* url(img/b.png) */",
    "/* a comment over",
    "   two lines: url(img/c.png) */",
    ".d { --myurl: myurl(img/d.png); }",
    ".e { background: url(''); }",
    ".f { background: url(img/f.png); }",
  ].join("\n");
  const root = await fixture({ "src/entry.css": `${css}\n` });

  const bundled = await bundleCss(join(root, "src/entry.css"), {
    outDir: join(root, "public"),
  });

  expect(bundled).toContain('content: "url(img/a.png)"');
  expect(bundled).toContain("url(img/b.png) */");
  expect(bundled).toContain("url(img/c.png) */");
  expect(bundled).toContain("myurl(img/d.png)");
  expect(bundled).toContain("url('')");
  expect(resolveUrls(bundled, join(root, "public/app.css"))).toContain(
    fileUrl(join(root, "src/img/f.png")),
  );
});

test("a query-only url() resolves against the source stylesheet", async () => {
  const root = await fixture({ "src/entry.css": ".a { list-style-image: url(?v=1); }\n" });
  const output = join(root, "public/app.css");

  const bundled = await bundleCss(join(root, "src/entry.css"), { outDir: dirname(output) });

  // The browser reads a bare query against the stylesheet that declares it,
  // so rebasing must follow the sheet, not the bundle.
  expect(resolveUrls(bundled, output)).toEqual([`${fileUrl(join(root, "src/entry.css"))}?v=1`]);
});

test("a rebased path with spaces stays a valid URL", async () => {
  const root = await fixture({ "my assets/entry.css": ".a { background: url(a.png); }\n" });
  const output = join(root, "public/app.css");

  const bundled = await bundleCss(join(root, "my assets/entry.css"), { outDir: dirname(output) });

  // Percent encoding is fine as long as it decodes to the same asset.
  expect(resolveUrls(bundled, output)).toEqual([fileUrl(join(root, "my assets/a.png"))]);
});

test("correctly decoded CSS escapes are accepted", async () => {
  const root = await fixture({ "entry.css": ".a { background: url(a\\ b.png); }\n" });
  const output = join(root, "public/app.css");

  const bundled = await bundleCss(join(root, "entry.css"), { outDir: dirname(output) });

  expect(resolveUrls(bundled, output)).toEqual([fileUrl(join(root, "a b.png"))]);
});

test("the CLI rejects package stylesheet assets even when the URL is escaped", async () => {
  const root = await fixture({
    "entry.css": '@import "pkg/style.css";\n',
    "node_modules/pkg/package.json": JSON.stringify({ exports: { "./style.css": "./style.css" } }),
    "node_modules/pkg/style.css": ".pkg { background: url(icon\\ svg.svg); }\n",
    "node_modules/pkg/icon svg.svg": "",
  });

  const out = join(root, "public", "app.css");
  const run = await spawn(
    "node",
    [join(ROOT, "src", "cli", "actual-css.js"), "bundle", join(root, "entry.css"), "--out", out],
    { cwd: ROOT },
  );

  expect(run.code).not.toBe(0);
  expect(run.stderr).toContain("node_modules");
  expect(run.stderr).toContain("cannot serve");
  // The policy runs before the write, so a rejected input leaves no artifact.
  expect(existsSync(out)).toBe(false);
});

test("the CLI rejects a local stylesheet referencing an asset inside node_modules", async () => {
  const root = await fixture({
    "entry.css": '.app { background: url("./node_modules/pkg/icon.svg"); }\n',
    "node_modules/pkg/icon.svg": "",
  });

  const out = join(root, "public", "app.css");
  const run = await spawn(
    "node",
    [join(ROOT, "src", "cli", "actual-css.js"), "bundle", join(root, "entry.css"), "--out", out],
    { cwd: ROOT },
  );

  expect(run.code).not.toBe(0);
  expect(run.stderr).toContain("node_modules");
  expect(existsSync(out)).toBe(false);
});

test("the CLI accepts a linked package that resolves into a workspace", async () => {
  const root = await fixture({
    "entry.css": '@import "linked/theme.css";\n',
    "packages/linked/package.json": JSON.stringify({
      name: "linked",
      exports: { "./theme.css": "./theme.css" },
    }),
    "packages/linked/theme.css": ".linked { background: url(icon.svg); }\n",
    "packages/linked/icon.svg": "",
  });
  await mkdir(join(root, "node_modules"), { recursive: true });
  // "junction": a Windows dir symlink needs Developer Mode; POSIX ignores the type.
  await symlink(join(root, "packages/linked"), join(root, "node_modules/linked"), "junction");
  const out = join(root, "public", "app.css");

  const run = await spawn(
    "node",
    [join(ROOT, "src", "cli", "actual-css.js"), "bundle", join(root, "entry.css"), "--out", out],
    { cwd: ROOT },
  );

  expect(run.code, run.stderr).toBe(0);
  // The package resolves to its physical workspace path, which is publishable.
  expect(resolveUrls(await readFile(out, "utf8"), out)).toEqual([
    fileUrl(join(root, "packages/linked/icon.svg")),
  ]);
});

test("the CLI accepts a local asset directory that symlinks into node_modules", async () => {
  const root = await fixture({
    "entry.css": '.app { background: url("./assets/icon.svg"); }\n',
    "node_modules/pkg/icon.svg": "",
  });
  await symlink(join(root, "node_modules/pkg"), join(root, "assets"), "junction");
  const out = join(root, "public", "app.css");

  const run = await spawn(
    "node",
    [join(ROOT, "src", "cli", "actual-css.js"), "bundle", join(root, "entry.css"), "--out", out],
    { cwd: ROOT },
  );

  expect(run.code, run.stderr).toBe(0);
  // The logical path is inside the served tree, so it passes even though the
  // physical target lives in node_modules.
  expect(resolveUrls(await readFile(out, "utf8"), out)).toEqual([
    fileUrl(join(root, "assets/icon.svg")),
  ]);
});

test("the CLI rebases url() from the --out directory", async () => {
  const root = await fixture({
    "src/entry.css": '@import "./fonts/sans.css";\n',
    "src/fonts/sans.css": '@font-face { src: url("files/sans.woff2"); }\n',
  });
  const out = join(root, "public", "build", "app.css");

  const run = await spawn(
    "node",
    [
      join(ROOT, "src", "cli", "actual-css.js"),
      "bundle",
      join(root, "src", "entry.css"),
      "--out",
      out,
    ],
    { cwd: ROOT },
  );

  expect(run.code, run.stderr).toBe(0);
  expect(resolveUrls(await readFile(out, "utf8"), out)).toContain(
    fileUrl(join(root, "src/fonts/files/sans.woff2")),
  );
});

test("bundleCss rebases url() to the entry directory without an output directory", async () => {
  const root = await fixture({
    "entry.css": '@import "./fonts/sans.css";\n',
    "fonts/sans.css": '@font-face { src: url("./files/sans.woff2"); }\n',
  });

  const bundled = await bundleCss(join(root, "entry.css"));

  // No --out means the bundle sits beside the entry, so an imported sheet's
  // relative asset is rewritten from that directory.
  expect(resolveUrls(bundled, join(root, "entry.css"))).toContain(
    fileUrl(join(root, "fonts/files/sans.woff2")),
  );
});
