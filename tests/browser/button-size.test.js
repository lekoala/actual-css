/*
 * --btn-min-size is fallback-only: unset, a button follows --control-size
 * (.sm/.lg); set on a container, it sizes every button inside, which a
 * declaration on .btn itself used to reset.
 */
import { expect, test } from "bun:test";
import { browserAvailable, fixtureUrl, withBrowserPage } from "../../scripts/utils/browser.js";

const FIXTURE = "tests/browser/button-size.html";
const TIMEOUT = 60_000;

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

it("a container sets --btn-min-size for the buttons inside", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const box = await view.evaluate(`(() => {
      const out = {};
      for (const el of document.querySelectorAll("button[id]")) {
        const r = el.getBoundingClientRect();
        out[el.id] = { w: r.width, h: r.height };
      }
      const probe = document.createElement("div");
      probe.style.blockSize = "var(--control-size)";
      document.body.append(probe);
      out.control = probe.getBoundingClientRect().height;
      probe.style.blockSize = "var(--control-size-sm)";
      out.controlSm = probe.getBoundingClientRect().height;
      return out;
    })()`);

    // Unset: the control size and its .sm step.
    expect(box["default-icon"].h).toBeCloseTo(box.control, 1);
    expect(box["default-sm-icon"].h).toBeCloseTo(box.controlSm, 1);
    expect(box["default-sm-icon"].h).toBeLessThan(box["default-icon"].h);

    // Inherited from the row: 1.5rem squares, .sm included.
    for (const id of ["row-icon", "row-sm-icon"]) {
      expect(box[id].h, id).toBeCloseTo(24, 1);
      expect(box[id].w, id).toBeCloseTo(24, 1);
    }
    // A text button reads it as a minimum: it shrinks to its line and
    // padding floor, below the control size.
    expect(box["row-text"].h).toBeLessThan(box.control);

    // A button's own value still wins.
    expect(box["own-icon"].h).toBeCloseTo(48, 1);
    expect(box["own-icon"].w).toBeCloseTo(48, 1);
  });
});
