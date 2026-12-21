/*
 * With .text-break, an unbroken button label wraps inside the button instead
 * of widening it past its container, standalone and as a flex item in a
 * cluster or join. Without it, a short label is never broken.
 */
import { expect, test } from "bun:test";
import { browserAvailable, fixtureUrl, withBrowserPage } from "../../scripts/utils/browser.js";

const FIXTURE = "tests/browser/button-wrap.html";
const TIMEOUT = 60_000;

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) => baseTest(name, run, TIMEOUT);

it(".text-break wraps an unbroken button label within its container", async () => {
  await withBrowserPage(
    fixtureUrl(FIXTURE),
    async (view) => {
      const result = await view.evaluate(`(() => {
        const ref = document.getElementById("create-ref").getBoundingClientRect().width;
        document.getElementById("crowded").style.inlineSize = ref + 24 + "px";
        const box = (id) => {
          const el = document.getElementById(id);
          const r = el.getBoundingClientRect();
          return {
            left: r.left,
            right: r.right,
            width: r.width,
            height: r.height,
            clientWidth: el.clientWidth,
            scrollWidth: el.scrollWidth,
          };
        };
        return {
          refBtn: box("ref-btn"),
          narrow: box("narrow"),
          narrowBtn: box("narrow-btn"),
          cluster: box("cluster"),
          clusterBtn: box("cluster-btn"),
          join: box("join"),
          joinBtn: box("join-btn"),
          crowdedBtn: box("crowded-btn"),
          createRef: box("create-ref"),
        };
      })()`);

      expect(result.narrowBtn.right).toBeLessThanOrEqual(result.narrow.right + 1);
      expect(result.narrowBtn.height).toBeGreaterThan(result.refBtn.height);
      expect(result.narrowBtn.scrollWidth).toBeLessThanOrEqual(result.narrowBtn.clientWidth + 1);

      expect(result.clusterBtn.right).toBeLessThanOrEqual(result.cluster.right + 1);
      expect(result.clusterBtn.height).toBeGreaterThan(result.refBtn.height);
      expect(result.clusterBtn.scrollWidth).toBeLessThanOrEqual(result.clusterBtn.clientWidth + 1);

      expect(result.joinBtn.right).toBeLessThanOrEqual(result.join.right + 1);
      expect(result.joinBtn.scrollWidth).toBeLessThanOrEqual(result.joinBtn.clientWidth + 1);

      // A word that fits the container stays whole: the field gives way.
      expect(result.crowdedBtn.height).toBe(result.createRef.height);
      expect(result.crowdedBtn.width).toBe(result.createRef.width);
    },
    { artifactName: "button-wrap" },
  );
});
