/*
 * Launch options of the headless Chrome every Bun.WebView opens.
 *
 * Media queries describe the machine: a Linux CI runner has no mouse, so
 * `(hover: hover)` and `(pointer: fine)` read false there and hover rules
 * never applied. These flags pin a desktop with a mouse (2 is hover, 4 a fine
 * pointer); touch emulation still flips both. Never turn it off again with
 * setTouchEmulationEnabled({ enabled: false }): that drops these flags and
 * reads the machine's own devices. Open a new view instead.
 *
 * Bun starts one Chrome per process and the first view's flags win, so every
 * `new Bun.WebView` takes this backend.
 */
export const CHROME = {
  type: "chrome",
  argv: [
    "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4",
  ],
};
