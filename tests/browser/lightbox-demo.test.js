/*
 * The lightbox recipe (demo/templates/lightbox.html) in Chromium: application
 * code over .modal, .scroll-snap and the dialog runtime. It guards the recipe
 * against changes in those three, on the paths a page would notice: where focus
 * returns, what a click at either end does, and a gallery re-rendered while the
 * viewer is open.
 */
import { expect, test } from "bun:test";
import {
  browserAvailable,
  clickSelector,
  fixtureUrl,
  pressKey,
  waitForBrowser,
  withBrowserPage,
} from "../../scripts/utils/browser.js";

const baseTest = (await browserAvailable()) ? test : test.skip;
const it = (name, run) =>
  baseTest(
    name,
    () => withBrowserPage(fixtureUrl("demo/templates/lightbox.html"), run, { sourceCss: true }),
    60_000,
  );

const RAIL = `document.querySelector(".lightbox-rail")`;
const thumb = (position) => `#gallery a:nth-child(${position})`;

/* Shown: the count says so and the rail has arrived there. */
const waitForImage = (view, position) =>
  waitForBrowser(
    view,
    `document.querySelector(".lightbox")?.open &&
     document.querySelector("[data-count]").textContent === "${position} of 6" &&
     Math.abs(${RAIL}.scrollLeft - ${position - 1} * ${RAIL}.clientWidth) < 1 &&
     !document.querySelector(".is-morphing")`,
  );

const waitForClose = (view) =>
  waitForBrowser(
    view,
    `!document.querySelector(".lightbox").open && !document.querySelector(".is-morphing")`,
  );

const focusedHref = (view) => view.evaluate(`document.activeElement.getAttribute("href")`);

it("opens the clicked image and returns focus to the last one seen", async (view) => {
  await clickSelector(view, thumb(2));
  await waitForImage(view, 2);
  await pressKey(view, "ArrowRight");
  await waitForImage(view, 3);
  await pressKey(view, "Escape");
  await waitForClose(view);
  expect(await focusedHref(view)).toEndWith("map-hong-kong.webp");
});

it("follows a scroll of the rail, and exposes only the current slide", async (view) => {
  await clickSelector(view, thumb(1));
  await waitForImage(view, 1);
  await view.evaluate(`${RAIL}.scrollTo({ left: 3 * ${RAIL}.clientWidth, behavior: "instant" })`);
  await waitForImage(view, 4);
  expect(await view.evaluate(`[...${RAIL}.children].map((slide) => slide.inert)`)).toEqual([
    true,
    true,
    true,
    false,
    true,
    true,
  ]);
});

it("keeps the viewer open when the unavailable side button is clicked", async (view) => {
  await clickSelector(view, thumb(1));
  await waitForImage(view, 1);
  await clickSelector(view, '.lightbox-nav[data-step="-1"]');
  expect(await view.evaluate(`document.querySelector(".lightbox").open`)).toBe(true);
  await clickSelector(view, '.lightbox-nav[data-step="1"]');
  await waitForImage(view, 2);
});

it("finds the thumbnail again in a gallery replaced while the viewer is open", async (view) => {
  await clickSelector(view, thumb(5));
  await waitForImage(view, 5);
  await view.evaluate(`(() => {
    const gallery = document.querySelector("#gallery");
    gallery.innerHTML = gallery.innerHTML;
  })()`);
  await pressKey(view, "Escape");
  await waitForClose(view);
  expect(await focusedHref(view)).toEndWith("side-gyoza.webp");
  // The new links open too, with nothing to wire.
  await clickSelector(view, thumb(6));
  await waitForImage(view, 6);
});

it("shows a single image with its caption and no navigation", async (view) => {
  await view.evaluate(`document.querySelector("figure .photo-link").scrollIntoView()`);
  await clickSelector(view, "figure .photo-link");
  await waitForBrowser(view, `document.querySelector(".lightbox")?.open`);
  expect(
    await view.evaluate(`({
      caption: ${RAIL}.querySelector("figcaption").textContent,
      count: document.querySelector(".lightbox-count").textContent,
      navs: [...document.querySelectorAll(".lightbox-nav")].filter((nav) => nav.checkVisibility()).length,
    })`),
  ).toEqual({ caption: "Tonkotsu, the house bowl", count: "", navs: 0 });
});
