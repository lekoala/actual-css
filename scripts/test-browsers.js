const supportedEngines = ["firefox", "webkit"];
const requestedEngines = process.argv.slice(2);
const engines = requestedEngines.length ? requestedEngines : supportedEngines;

if (engines.some((engine) => !supportedEngines.includes(engine))) {
  console.error("Usage: bun run test:browsers [firefox] [webkit]");
  process.exit(1);
}

// Keep this subset independent of built assets and Chrome DevTools Protocol.
const files = [
  "./tests/browser/ajax-queue.test.js",
  "./tests/browser/app-nav-presentations.test.js",
  "./tests/browser/conditions.test.js",
  "./tests/browser/control-geometry.test.js",
  "./tests/browser/cyberdeck.test.js",
  "./tests/browser/data-list.test.js",
  "./tests/browser/dialog-initial-focus.test.js",
  "./tests/browser/dialog-size.test.js",
  "./tests/browser/dirty.test.js",
  "./tests/browser/field-treatments.test.js",
  "./tests/browser/grid.test.js",
  "./tests/browser/list-row-action.test.js",
  "./tests/browser/meter.test.js",
  "./tests/browser/nav-list-actions.test.js",
  "./tests/browser/rtl.test.js",
  "./tests/browser/status.test.js",
  "./tests/browser/surface-lifecycle.test.js",
  "./tests/browser/theme-hooks.test.js",
  "./tests/browser/timeline.test.js",
  "./tests/browser/todomvc.test.js",
  "./tests/browser/tooltip-tap.test.js",
];

for (const engine of engines) {
  console.log(`\nBrowser tests: ${engine}`);
  const run = Bun.spawn([process.execPath, "test", ...files], {
    env: { ...process.env, ACTUAL_TEST_BROWSER: engine },
    stdout: "inherit",
    stderr: "inherit",
  });
  if ((await run.exited) !== 0) process.exitCode = 1;
}
