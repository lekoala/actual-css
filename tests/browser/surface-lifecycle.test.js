import { expect } from "bun:test";
import { waitForBrowser } from "../../scripts/utils/browser.js";
import { browserSuite } from "./browser-suite.js";

const { it, setViewport, withBrowserPage } = await browserSuite();
const bundle = await Bun.build({ entrypoints: ["src/js/full.js"], format: "iife", write: false });
if (!bundle.success) throw new AggregateError(bundle.logs, "Runtime test bundle failed");
const runtime = `(() => {
  ${await bundle.outputs[0].text()}
})()`;

it("moving an open panel that the browser closes ends its opening and allows reopening", async () => {
  await withBrowserPage("about:blank", async (view) => {
    await view.evaluate(`document.body.innerHTML = \`
      <button id="trigger" data-enhance="flyout" aria-controls="panel">Open</button>
      <div id="host"><div id="panel" class="flyout">Panel</div></div>
      <div id="destination"></div>
    \``);
    await view.evaluate(runtime);
    await waitForBrowser(view, 'document.querySelector("#trigger[aria-expanded=false]") !== null');

    await view.evaluate('document.getElementById("trigger").click()');
    await waitForBrowser(view, 'document.querySelector("#panel:popover-open") !== null');

    await view.evaluate(
      `document.getElementById("destination").append(document.getElementById("host"))`,
    );
    await waitForBrowser(
      view,
      'document.querySelector("#destination #panel:not(.is-open):not(:popover-open)") !== null',
    );
    expect(
      await view.evaluate('document.getElementById("trigger").getAttribute("aria-expanded")'),
    ).toBe("false");

    await view.evaluate('document.getElementById("trigger").click()');
    await waitForBrowser(view, 'document.querySelector("#panel.is-open:popover-open") !== null');
    expect(
      await view.evaluate('document.getElementById("trigger").getAttribute("aria-expanded")'),
    ).toBe("true");
  });
});

it("reopening measures the panel without the previous opening's available height", async () => {
  await withBrowserPage("about:blank", async (view) => {
    await setViewport(view, { width: 500, height: 180 });
    await view.evaluate(`document.body.innerHTML = \`
      <style>
        body { margin: 0; }
        #trigger { position: fixed; left: 20px; bottom: 10px; height: 30px; }
        #panel { max-block-size: var(--available-height); overflow: auto; width: 12rem; }
        #panel > div { height: 400px; }
      </style>
      <button id="trigger" data-enhance="flyout" aria-controls="panel">Open</button>
      <div id="panel" class="flyout"><div>Panel</div></div>
    \``);
    await view.evaluate(runtime);
    await waitForBrowser(view, 'document.querySelector("#trigger[aria-expanded=false]") !== null');

    await view.evaluate('document.getElementById("trigger").click()');
    await waitForBrowser(view, 'document.querySelector("#panel:popover-open") !== null');
    const first = await view.evaluate(`(() => {
      const panel = document.getElementById("panel");
      return {
        height: panel.getBoundingClientRect().height,
        placement: panel.dataset.placement,
      };
    })()`);
    expect(first.placement).toBe("top-start");
    expect(first.height).toBeLessThan(200);

    await view.evaluate('document.getElementById("trigger").click()');
    await waitForBrowser(view, 'document.querySelector("#panel:not(:popover-open)") !== null');
    await setViewport(view, { width: 500, height: 500 });
    await view.evaluate(`(() => {
      const trigger = document.getElementById("trigger");
      trigger.style.bottom = "auto";
      trigger.style.top = "300px";
    })()`);

    await view.evaluate('document.getElementById("trigger").click()');
    await waitForBrowser(view, 'document.querySelector("#panel:popover-open") !== null');
    const second = await view.evaluate(`(() => {
      const panel = document.getElementById("panel");
      return {
        height: panel.getBoundingClientRect().height,
        placement: panel.dataset.placement,
      };
    })()`);
    expect(second.placement).toBe("top-start");
    expect(second.height).toBeGreaterThan(250);
  });
});
