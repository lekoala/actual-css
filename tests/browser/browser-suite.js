import { afterAll, beforeAll, test } from "bun:test";
import {
  browserAvailable,
  clickSelector,
  hoverSelector,
  pressKey,
  setViewport,
  tabUntil,
  tapSelector,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

async function accessibleName(view, selector) {
  await view.cdp("DOM.enable");
  await view.cdp("Accessibility.enable");
  const { root } = await view.cdp("DOM.getDocument", { depth: 0 });
  const { nodeId } = await view.cdp("DOM.querySelector", {
    nodeId: root.nodeId,
    selector,
  });
  const { nodes } = await view.cdp("Accessibility.getPartialAXTree", {
    nodeId,
    fetchRelatives: false,
  });
  return nodes[0].name.value.replace(/\s+/g, " ").trim();
}

// Trap: WebKit on macOS follows the system setting, where Tab only reaches
// text fields and lists; buttons and links need Option+Tab. CI runs WebKit
// on macOS, so a test that tabbed to a button passed on Windows and failed there.
const tabKey = (engine) =>
  engine === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";

function mediaFeatureOptions(mediaFeatures) {
  const options = {};
  for (const { name, value } of mediaFeatures) {
    if (name === "forced-colors") options.forcedColors = value;
    else if (name === "prefers-contrast") options.contrast = value;
    else if (name === "prefers-color-scheme") options.colorScheme = value;
    else if (name === "prefers-reduced-motion") options.reducedMotion = value;
    else throw new Error(`Unsupported Playwright media feature: ${name}`);
  }
  return options;
}

// Opt in from suites that exercise the same contract in every engine.
export async function browserSuite() {
  const engine = process.env.ACTUAL_TEST_BROWSER;
  const baseTest = engine || (await browserAvailable()) ? test : test.skip;
  const it = (name, run) => baseTest(name, run, 60_000);

  if (!engine)
    return {
      it,
      engine,
      accessibleName,
      clickSelector,
      hoverSelector,
      pressKey,
      setViewport,
      tabUntil,
      tapSelector,
      withBrowserPage,
    };

  let browser;
  beforeAll(async () => {
    const { [engine]: browserType } = await import("playwright");
    browser = await browserType.launch();
  }, 60_000);
  // Same budget as the launch: under load Firefox can take over the default
  // 5s to close, which failed the file as an "(unnamed)" hook timeout.
  afterAll(() => browser?.close(), 60_000);

  return {
    it,
    engine,
    accessibleName: async (page, selector) => {
      const firstLine = (await page.locator(selector).ariaSnapshot()).split("\n")[0];
      const match = firstLine.match(/"((?:[^"\\]|\\.)*)"/);
      return match ? match[1].replace(/\\(["\\])/g, "$1") : "";
    },
    clickSelector: (page, selector) => page.locator(selector).click(),
    hoverSelector: (page, selector) => page.locator(selector).hover(),
    pressKey: (page, key) => page.keyboard.press(key === "Tab" ? tabKey(engine) : key),
    // Needs a page opened with { touch: true }: Playwright taps only where hasTouch is set.
    tapSelector: (page, selector) => page.locator(selector).tap(),
    // Real Tab presses, like the CDP helper: focus assertions need dispatched input.
    async tabUntil(page, expression, { max = 12 } = {}) {
      for (let i = 0; i < max; i++) {
        if (await page.evaluate(`!!(${expression})`)) return true;
        await page.keyboard.press(tabKey(engine));
      }
      return await page.evaluate(`!!(${expression})`);
    },
    setViewport: (page, { width, height = 900 }) => page.setViewportSize({ width, height }),
    async withBrowserPage(
      url,
      run,
      { width = 1100, height = 900, touch = false, mediaFeatures = [] } = {},
    ) {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: touch,
        ...mediaFeatureOptions(mediaFeatures),
      });
      try {
        await page.goto(url);
        return await run(page);
      } finally {
        await page.close();
      }
    },
  };
}
