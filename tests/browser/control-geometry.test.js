/*
 * Control geometry contract: text controls, buttons, addons, and spinners
 * share one block geometry per size so .join rows read as a single unit.
 * No new API — this locks the shared --control-size scale in place.
 */
import { expect } from "bun:test";
import { fixtureUrl, waitForBrowser } from "../../scripts/utils/browser.js";
import { browserSuite } from "./browser-suite.js";

const FIXTURE = "tests/browser/control-geometry.html";
const { it, withBrowserPage } = await browserSuite();

function measure(view, ids) {
  return view.evaluate(`(() => {
    const out = {};
    for (const id of ${JSON.stringify(ids)}) {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      out[id] = { h: r.height, fs: Number.parseFloat(cs.fontSize) };
    }
    return out;
  })()`);
}

const within = (a, b, tol = 1.5) => Math.abs(a - b) <= tol;

it("default row shares one block height across input, select, addon, and buttons", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const m = await measure(view, ["g-input", "g-select", "g-addon", "g-btn", "g-icon"]);
    for (const id of ["g-select", "g-addon", "g-btn", "g-icon"]) {
      expect(within(m[id].h, m["g-input"].h)).toBe(true);
    }
  });
});

it("sm and lg rows keep input and button heights together", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const m = await measure(view, ["g-input-sm", "g-btn-sm", "g-input-lg", "g-btn-lg"]);
    expect(within(m["g-btn-sm"].h, m["g-input-sm"].h)).toBe(true);
    expect(within(m["g-btn-lg"].h, m["g-input-lg"].h)).toBe(true);
    // Scale actually steps: sm < default < lg.
    const d = await measure(view, ["g-input"]);
    expect(m["g-input-sm"].h).toBeLessThan(d["g-input"].h);
    expect(m["g-input-lg"].h).toBeGreaterThan(d["g-input"].h);
  });
});

// multiple size="1" is a dropdown or a one-row list depending on the browser:
// it keeps the native arrow, which shows only where a dropdown is drawn.
it("single dropdowns take the chevron, multiple size=1 the native arrow, lists neither", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const r = await view.evaluate(`Object.fromEntries(
      [...document.querySelectorAll("#selects > select")].map((el) => {
        const cs = getComputedStyle(el);
        return [el.id, { chevron: cs.backgroundImage !== "none", native: cs.appearance === "auto" }];
      }),
    )`);
    expect(r).toEqual({
      "d-plain": { chevron: true, native: false },
      "d-size-1": { chevron: true, native: false },
      "d-multiple-1": { chevron: false, native: true },
      "d-multiple": { chevron: false, native: false },
      "d-size-3": { chevron: false, native: false },
    });
  });
});

// A field in a join shrinks before a button does: the input's 100% width once
// squeezed every button label into a column of letters, and an input held at
// its intrinsic width pushed the last face out of a narrow group.
it("a narrow join shrinks the field and keeps the button inside on one line", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const r = await view.evaluate(`(() => {
      // Plain numbers: a DOMRect does not serialize through every engine's evaluate.
      const rect = (id) => {
        const { right, height } = document.getElementById(id).getBoundingClientRect();
        return { right, height };
      };
      return { row: rect("narrow-row"), input: rect("g-input-narrow"), btn: rect("g-btn-narrow") };
    })()`);
    expect(r.btn.right).toBeLessThanOrEqual(r.row.right + 0.5);
    expect(within(r.btn.height, r.input.height)).toBe(true);
    expect(within(r.row.height, r.input.height)).toBe(true);
  });
});

// Trap: inline-size: auto on the field gave the group the input's intrinsic
// width as its minimum, so it overflowed a narrow card or page.
it("a join never pushes a narrow parent wider, and a button group keeps its width", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const overflow = await view.evaluate(`(() => {
      const right = (el) => el.getBoundingClientRect().right;
      const past = (id) => {
        const parent = document.getElementById(id);
        return right(parent.querySelector(".input")) - right(parent);
      };
      return {
        field: past("narrow-field"),
        grid: past("narrow-grid"),
        buttons: right(document.getElementById("crowded-last")) -
          right(document.getElementById("crowded-join")),
      };
    })()`);
    for (const [name, px] of Object.entries(overflow)) {
      expect(px, name).toBeLessThanOrEqual(0.5);
    }
  });
});

it("an application class sizes a field in a join", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const width = await view.evaluate(
      `document.getElementById("app-quantity").getBoundingClientRect().width`,
    );
    expect(width).toBeCloseTo(90, 0);
  });
});

it("a button matches the input height on its own, borders included", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const m = await measure(view, [
      "s-input",
      "s-btn",
      "s-input-sm",
      "s-btn-sm",
      "s-input-lg",
      "s-btn-lg",
      "s-btn-edge",
      "s-link",
      "s-file",
    ]);
    // Allow subpixel rounding between engines while still catching a 2px
    // mismatch from padding that accounts for the borders incorrectly.
    expect(m["s-btn"].h).toBeCloseTo(m["s-input"].h, 1);
    expect(m["s-btn-sm"].h).toBeCloseTo(m["s-input-sm"].h, 1);
    expect(m["s-btn-lg"].h).toBeCloseTo(m["s-input-lg"].h, 1);
    // A thicker block-end border (the edge theme's) is taken from the padding.
    expect(m["s-btn-edge"].h).toBeCloseTo(m["s-input"].h, 1);
    // .link has no border at all: none may be subtracted from it.
    expect(m["s-link"].h).toBeCloseTo(m["s-input"].h, 1);
    // The file selector button follows the same control scale.
    expect(m["s-file"].h).toBeCloseTo(m["s-input"].h, 1);
  });
});

it("spinner follows its context instead of imposing a size", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    // Stylesheet-applied gate: an unstyled span measures 0 and would fail
    // the 1em assertion before first paint.
    await waitForBrowser(
      view,
      `getComputedStyle(document.getElementById("g-spinner")).borderTopStyle === "solid"`,
    );
    const m = await measure(view, ["g-input", "g-btn", "g-btn-sm", "g-btn-lg"]);
    const s = await view.evaluate(`(() => {
      const sizes = {};
      for (const [key, id] of [["base", "g-spinner"], ["inBtn", null]]) {
        void key;
        void id;
      }
      // Layout boxes, not visual boxes: getBoundingClientRect() includes the
      // infinite rotation transform, so its height oscillates with the sample
      // phase (up to s√2). offsetHeight is the geometry this contract covers.
      const base = document.getElementById("g-spinner").offsetHeight;
      const inBtn = document.querySelector("#g-busy .spinner").offsetHeight;
      const inSm = document.querySelector("#g-busy-sm .spinner").offsetHeight;
      const inLg = document.querySelector("#g-busy-lg .spinner").offsetHeight;
      const fs = (el) => Number.parseFloat(getComputedStyle(el).fontSize);
      return {
        base,
        inBtn,
        inSm,
        inLg,
        baseFs: fs(document.getElementById("g-spinner")),
        btnFs: fs(document.getElementById("g-busy")),
      };
    })()`);
    // Spinner default is 1em of its context.
    expect(within(s.base, s.baseFs)).toBe(true);
    expect(within(s.inBtn, s.btnFs)).toBe(true);
    // Busy buttons keep the row height: spinner never stretches the button.
    expect(within(m["g-btn"].h, m["g-input"].h)).toBe(true);
    expect(s.inSm).toBeLessThan(s.inLg);
  });
});

/* .segmented reaches --control-size through its segments (track padding and
   border subtracted), so its outer box matches a .btn, .input and .select of
   the same size, in every density, whichever anatomy carries it. */
it("segmented matches btn, input and select at each size and density", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const rows = await view.evaluate(`(() => {
      const anatomies = {
        radios: '<fieldset class="segmented SIZE"><legend class="sr-only">t</legend><label class="segment"><input type="radio" name="NAME" checked>A</label><label class="segment"><input type="radio" name="NAME">B</label></fieldset>',
        tabs: '<div class="segmented SIZE" role="tablist" aria-label="t"><button class="segment" type="button" role="tab" aria-selected="true">A</button><button class="segment" type="button" role="tab" aria-selected="false">B</button></div>',
        links: '<nav class="segmented SIZE" aria-label="t"><a class="segment" href="#a" aria-current="page">A</a><a class="segment" href="#b">B</a></nav>',
      };
      const out = [];
      let n = 0;
      for (const density of ["", "compact", "spacious"]) {
        for (const size of ["sm", "", "lg"]) {
          const host = document.createElement("div");
          host.className = density;
          host.style.cssText = "display: flex; align-items: start; gap: 8px";
          host.innerHTML =
            '<button class="btn SIZE" type="button">B</button><input class="input SIZE" aria-label="t"><select class="select SIZE" aria-label="t"><option>S</option></select>'.replaceAll("SIZE", size) +
            Object.values(anatomies).map((html) => html.replaceAll("SIZE", size).replaceAll("NAME", "g" + n++)).join("");
          document.body.append(host);
          const [btn, ...rest] = [...host.children].map((el) => el.getBoundingClientRect().height);
          out.push({ density, size, btn, rest });
          host.remove();
        }
      }
      return out;
    })()`);
    for (const { density, size, btn, rest } of rows) {
      for (const h of rest) {
        expect({ density, size, h: Math.round(h * 10) / 10 }).toEqual({
          density,
          size,
          h: Math.round(btn * 10) / 10,
        });
      }
    }
  });
});
