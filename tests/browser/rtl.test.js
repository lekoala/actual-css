/*
 * RTL contract (docs/design-notes/browser-support.md): logical geometry plus
 * one :dir(rtl) rule per physical value. :dir() reads the nearest dir
 * attribute, so an LTR island inside an RTL region and a dir changed at
 * runtime resolve without any undo rule.
 */
import { expect } from "bun:test";
import { fixtureUrl } from "../../scripts/utils/browser.js";
import { browserSuite } from "./browser-suite.js";

const { it, withBrowserPage } = await browserSuite();

/* Each answer is the side, "left" or "right", a physical detail sits on or
   starts from. */
const READ = `(scope) => {
  const part = (name) => document.querySelector(scope + ' [data-part="' + name + '"]');
  // A corner badge is anchored on one inline edge and shifted half its width
  // outward, so its center lands on that anchor. A shift in the wrong
  // direction centers it on its own far edge, which reads as the other side.
  const corner = (badge, box) => {
    const b = box.getBoundingClientRect();
    const r = badge.getBoundingClientRect();
    const style = getComputedStyle(badge);
    const center = r.left + r.width / 2;
    if (Math.abs(center - (b.left + parseFloat(style.left))) < 1.5) return "left";
    if (Math.abs(center - (b.right - parseFloat(style.right))) < 1.5) return "right";
    return "off";
  };
  // An overlapping badge starts at the box's inline middle and runs toward
  // its end edge.
  const overlap = (badge, box) => {
    const b = box.getBoundingClientRect();
    const r = badge.getBoundingClientRect();
    const middle = b.left + b.width / 2;
    if (Math.abs(r.left - middle) < 1.5) return "right";
    if (Math.abs(r.right - middle) < 1.5) return "left";
    return "off";
  };
  const knob = (el) => {
    const track = el.getBoundingClientRect();
    const style = getComputedStyle(el, "::before");
    const start = parseFloat(style.left);
    return start + parseFloat(style.width) / 2 < track.width / 2 ? "left" : "right";
  };
  const drawer = (el) =>
    getComputedStyle(el).getPropertyValue("--drawer-closed-direction").trim() === "1" ? "right" : "left";
  return {
    switch: knob(part("switch")),
    indicator: corner(part("indicator").querySelector(".indicator-item"), part("indicator")),
    indicatorStart: corner(part("indicator-start").querySelector(".indicator-item"), part("indicator-start")),
    indicatorOverlap: overlap(part("indicator-overlap").querySelector(".indicator-item"), part("indicator-overlap")),
    avatar: corner(part("avatar").querySelector(".badge"), part("avatar")),
    // Serialized as an offset from the left: "12px" or "calc(100% - 12px)".
    select: getComputedStyle(part("select")).backgroundPositionX.includes("100%") ? "right" : "left",
    range: getComputedStyle(part("range")).getPropertyValue("--range-fill-from").trim() === "to left" ? "right" : "left",
    // The sweep runs from the start edge; RTL plays it in reverse.
    progress: getComputedStyle(part("progress")).animationDirection === "reverse" ? "right" : "left",
    drawer: drawer(part("drawer")),
    drawerEnd: drawer(part("drawer-end")),
  };
}`;

/* Where each detail sits: the checked knob and the inline-end badges at the
   end edge, the fill starting at the start edge, the closed drawers off
   their own edge. */
const LTR = {
  switch: "right",
  indicator: "right",
  indicatorStart: "left",
  indicatorOverlap: "right",
  avatar: "right",
  select: "right",
  range: "left",
  progress: "left",
  drawer: "left",
  drawerEnd: "right",
};
const RTL = {
  switch: "left",
  indicator: "left",
  indicatorStart: "right",
  indicatorOverlap: "left",
  avatar: "left",
  select: "left",
  range: "right",
  progress: "right",
  drawer: "right",
  drawerEnd: "left",
};

it("RTL regions mirror, LTR islands inside them do not", async () => {
  await withBrowserPage(fixtureUrl("tests/browser/rtl.html"), async (view) => {
    const read = (scope) => view.evaluate(`(${READ})(${JSON.stringify(scope)})`);
    expect(await read("#ltr")).toEqual(LTR);
    expect(await read("#rtl-set")).toEqual(RTL);
    expect(await read("#island")).toEqual(LTR);
  });
}, 60_000);

it("a dir changed at runtime mirrors without a reload", async () => {
  await withBrowserPage(fixtureUrl("tests/browser/rtl.html"), async (view) => {
    const read = () => view.evaluate(`(${READ})("#flip")`);
    expect(await read()).toEqual(LTR);
    await view.evaluate(`document.getElementById("flip").dir = "rtl"`);
    expect(await read()).toEqual(RTL);
  });
}, 60_000);
