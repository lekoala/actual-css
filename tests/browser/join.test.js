/*
 * Real-browser neutral-outline border contract, driven over Bun.WebView.
 *
 * A neutral outline button adopts the field border (--border-control via the
 * --intent fallback) everywhere, joined or not, while an explicit intent
 * (.danger, .neutral) keeps its own edge. The cases guard the "no intent" vs
 * ".neutral" distinction and the removed field-join special case.
 */
import { expect, test } from "bun:test";
import {
  browserAvailable,
  fixtureUrl,
  waitForBrowser,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

const FIXTURE = "tests/browser/join.html";
const TIMEOUT = 60_000;

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

it("a neutral outline matches the field border beside a field; intents keep theirs", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const result = await view.evaluate(`(() => {
        const border = (sel) => getComputedStyle(document.querySelector(sel)).borderColor;
        return {
          input: border("#join-input"),
          default: border("#join-default"),
          plainInput: border("#plain-input"),
          plain: border("#plain-outline"),
          surfaceBorder: border("#ref-border"),
          danger: border("#join-danger"),
          neutral: border("#join-neutral"),
          controlInput: border("#join-control-input"),
          controlDefault: border("#join-control-default"),
        };
      })()`);

      expect(result.default).toBe(result.input);
      expect(result.plain).toBe(result.surfaceBorder);
      expect(result.plain).not.toBe(result.plainInput);
      expect(result.controlInput).toBe("rgb(255, 0, 0)");
      expect(result.controlDefault).toBe(result.controlInput);
      expect(result.danger).not.toBe(result.input);
      expect(result.neutral).not.toBe(result.input);
    },
    { artifactName: "join" },
  );
});

it("filled buttons draw a seam that a plain application rule overrides", async () => {
  await withBrowserPage(fixtureUrl(FIXTURE), async (view) => {
    const seam = await view.evaluate(`(() => {
      const css = (id) => getComputedStyle(document.getElementById(id));
      return {
        defaultSeam: css("seam-default").borderInlineStartColor,
        defaultEnd: css("seam-default").borderInlineEndColor,
        outlineSeam: css("seam-outline").borderInlineStartColor,
        outlineEnd: css("seam-outline").borderInlineEndColor,
        app: css("seam-app").borderInlineStartColor,
      };
    })()`);

    expect(seam.defaultSeam).not.toBe(seam.defaultEnd);
    expect(seam.outlineSeam).toBe(seam.outlineEnd);
    // The seam rule weighs no more than .join > .btn + .btn, so no hook.
    expect(seam.app).toBe("rgb(255, 0, 0)");
  });
});

it("icon-only buttons stretch to the height of labelled siblings", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const result = await view.evaluate(`(() => ({
        labelled: document.querySelector("#join-labelled").getBoundingClientRect().height,
        icon: document.querySelector("#join-icon").getBoundingClientRect().height,
      }))()`);

      expect(result.icon).toBe(result.labelled);
    },
    { artifactName: "join-icon-only" },
  );
});

it("an icon-only button beside a full-width input stays square", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const result = await view.evaluate(`(() => {
        // DOMRect does not serialize: copy the edges.
        const box = (el) => {
          const { left, right, width, height } = el.getBoundingClientRect();
          return { left, right, width, height };
        };
        const input = document.getElementById("join-full-input");
        return {
          icon: box(document.getElementById("join-full-icon")),
          input: box(input),
          join: box(input.parentElement),
          field: box(input.closest(".field")),
        };
      })()`);

      // The join fills its field without an author width, and the input the row.
      expect(result.join.width).toBeCloseTo(result.field.width, 0);
      expect(result.input.left).toBeCloseTo(result.join.left, 0);
      expect(result.icon.right).toBeCloseTo(result.join.right, 0);
      // The input's 100% width does not squeeze the button.
      expect(result.icon.width).toBeCloseTo(result.icon.height, 0);
    },
    { artifactName: "join-full-width" },
  );
});

it("a keyboard-focused field stacks above the adjacent field", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      for (const type of ["keyDown", "keyUp"]) {
        await view.cdp("Input.dispatchKeyEvent", {
          type,
          key: "Tab",
          code: "Tab",
          windowsVirtualKeyCode: 9,
        });
      }
      await waitForBrowser(view, `document.activeElement?.id === "join-first"`);
      const z = await view.evaluate(`(() => {
        const z = (id) => Number(getComputedStyle(document.getElementById(id)).zIndex);
        return { focused: z("join-first"), neighbour: z("join-second") };
      })()`);

      // Equal z-index lets the later sibling paint over the shared 1px edge
      // of the focused field's inset line.
      expect(z.focused).toBeGreaterThan(z.neighbour);
    },
    { artifactName: "join-focus-stack" },
  );
});

it("hidden fields and children do not take the outer corners or first overlap", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const result = await view.evaluate(`(() => {
        const corners = (id) => {
          const s = getComputedStyle(document.getElementById(id));
          return {
            ss: s.borderStartStartRadius,
            se: s.borderStartEndRadius,
            es: s.borderEndStartRadius,
            ee: s.borderEndEndRadius,
          };
        };
        const rect = (id) => {
          const r = document.getElementById(id).getBoundingClientRect();
          return { left: r.left, right: r.right };
        };
        return {
          refFirstCorners: corners("ref-first"),
          refLastCorners: corners("ref-last"),
          hiddenFirstInputCorners: corners("hidden-first-input"),
          hiddenFirstButtonCorners: corners("hidden-first-button"),
          hiddenLastInputCorners: corners("hidden-last-input"),
          hiddenLastButtonCorners: corners("hidden-last-button"),
          soloCorners: corners("hidden-solo-input"),
          hiddenAttrFirstCorners: corners("hidden-attr-first"),
          hiddenAttrLastCorners: corners("hidden-attr-last"),
          refFirstRect: rect("ref-first"),
          refLastRect: rect("ref-last"),
          hiddenFirstJoin: rect("join-hidden-first"),
          hiddenFirstInputRect: rect("hidden-first-input"),
          hiddenFirstButtonRect: rect("hidden-first-button"),
        };
      })()`);

      expect(result.refFirstCorners.ss).not.toBe("0px");
      expect(result.refFirstCorners.se).toBe("0px");
      expect(result.refLastCorners.ss).toBe("0px");
      expect(result.refLastCorners.se).not.toBe("0px");

      expect(result.hiddenFirstInputCorners).toEqual(result.refFirstCorners);
      expect(result.hiddenFirstButtonCorners).toEqual(result.refLastCorners);
      expect(result.hiddenLastInputCorners).toEqual(result.refFirstCorners);
      expect(result.hiddenLastButtonCorners).toEqual(result.refLastCorners);
      expect(result.hiddenAttrFirstCorners).toEqual(result.refFirstCorners);
      expect(result.hiddenAttrLastCorners).toEqual(result.refLastCorners);
      for (const radius of Object.values(result.soloCorners)) {
        expect(radius).toBe(result.refFirstCorners.ss);
      }

      expect(result.hiddenFirstInputRect.left).toBeCloseTo(result.hiddenFirstJoin.left, 0);
      expect(result.refFirstRect.right - result.refLastRect.left).toBeCloseTo(
        result.hiddenFirstInputRect.right - result.hiddenFirstButtonRect.left,
        0,
      );
    },
    { artifactName: "join-hidden" },
  );
});

it("a wrapped field fills its stretched wrapper", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const result = await view.evaluate(`(() => {
        const h = (sel) => document.querySelector(sel).getBoundingClientRect().height;
        return { tall: h("#join-tall"), wrapper: h("#join-wrapper"), field: h("#join-wrapped") };
      })()`);

      expect(result.wrapper).toBe(result.tall);
      expect(result.field).toBe(result.wrapper);
    },
    { artifactName: "join-wrapped" },
  );
});
