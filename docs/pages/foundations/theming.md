# Theming

Find a common customization below, then follow the reference for examples and
hook details. See [Tokens](tokens.md) for global settings and the theme contract.

## I want to…

### Split / spread / put two items apart / one left, one right

Use `.cluster` with `--cluster-justify: space-between`. There is no separate `.split` or `.spread` primitive.

→ Layout · Cluster

### Align cluster items / top-align a toolbar row

Set `--cluster-align`.

→ Layout · Cluster

### Change spacing without changing control size

Set `--gap` on the layout primitive to retune it and everything nested. To change only that element's rhythm without reaching nested primitives, set the `gap` property instead.

→ Layout

### Custom or asymmetric grid columns

Set `--grid-columns` on `.grid`. Use `--grid-min` to tune the responsive item width.

→ Layout · Grid

### Rounded card / change a card's radius

Set `--card-radius`. `--card-pad` also drives `.bleed` offsets.

→ Components · Card

### Wider or narrower modal / dialog

Set `--modal-size`.

→ Components · Dialog

### Resize a drawer or sidebar panel

Set `--drawer-size` for drawers, `--sidebar-layout-size` for sidebars.

→ Components · Drawer · Layout · Sidebar layout

### Right- or center-align form actions

Set `--form-actions-justify` (and `--form-actions-align`).

→ Forms · Form actions

### Customize a switch's size

Change `--switch-width`, `--switch-block-size`, and `--switch-knob-margin`; knob size and travel are derived from them. `--switch-knob-inline-size` widens the knob into a capsule. To rescale the whole row of inline choices at once, use `.sm` / `.lg` on `.choice`, or set `--choice-control-size` directly — the checkbox, the radio, and the switch track all follow it. Density contexts leave inline choices alone.

→ Forms · Switch

### Dim disabled controls

Set `--disabled-opacity`. All disabled-prone components — buttons, tabs, menu items, badges, avatars, choice cards, native inputs, and range sliders — read it for their dimmed state.

### Customize focus beyond the ring / focus background, text and border

Use an application class with `:focus-visible` to change a button's fill, text,
and border while keeping its framework outline. Load the rule after Actual CSS:

```css
.settings-action.btn:focus-visible:not(:where(:disabled, [aria-disabled="true"])) {
  background: var(--surface-solid);
  color: var(--surface-solid-fg);
  border-color: var(--focus);
  /* Hover paints an inset shadow over the background. */
  --btn-hover-overlay: transparent;
}
```

```html
<button class="btn primary settings-action" type="button">Settings</button>
```

Focus and hover can be active together. The selector takes precedence over the
generic hover fill; `--btn-hover-overlay` removes its extra tint while
preserving any `--btn-shadow` elevation. Check keyboard focus both with and
without the pointer over the button, in each color scheme and in forced colors.
Keep the outline visible against the surrounding surface when changing colors.

→ [Button hooks](../components/button.md#css-hooks) · [Focus tokens](./tokens.md#color)

### Field borders: quiet or strong / field contrast / WCAG 1.4.11

Fields rest on the quiet `--border` edge, like a neutral outline button. On a
fill equal to the surface that edge sits under 3:1, so the default does not
meet WCAG 1.4.11 (non-text contrast, AA): the field reads by its label and
place, which an audit does not count. `actual-css contrast` reports it as a
warning. Increased contrast (`prefers-contrast: more`) gives every field the
3:1 `--border-control` edge back, and forced colors draw it in a system color.
For a formal AA audit (EN 301 549, RGAA), use the strong recipe.

```css
/* Actual default: quiet fields. */
:root {
  --control-default-border: var(--border);
}

/* Strong field identification: a 3:1 edge on every side. */
:root {
  --control-default-border: var(--border-control);
}
```

The criterion asks for 3:1, not a width: a 1px edge passes. The checker reads
the stronger of a field's lower edge and its fill against the surface, so a
fill that reaches 3:1 identifies the field without an edge. A faint tint, as on
a raised panel (below), reads well on a good screen but does not count.
Checkboxes, radios and switches keep `--border-control`, their only cue.

### Underline fields / bottom border only

To keep the 3:1 cue on the lower side alone, set the lower-edge hook:

```css
:root {
  /* Quiet sides, 3:1 lower edge. */
  --control-default-border: var(--border);
  --control-border-block-end-color: var(--border-control);
}
```

For an underline-only field on a tinted fill, also set
`--control-default-bg: var(--surface-subtle)`,
`--control-default-border: transparent` and
`--control-hover-border: transparent`; without the last one, hover draws a full
frame around the field. Set `--control-hover-bg` for the hover cue instead. Readonly and disabled fields keep their quiet
`--border` frame on that tint; a theme that wants them frameless too sets
`--control-border: transparent` on those states. In forced colors every side
is drawn again in a system color.

The recipe covers `.input`, `.textarea`, `.select` and join addons; checkboxes,
radios and switches keep `--border-control`, their only cue. Readonly and
disabled fields drop the lower edge, and validation still colours every side.
Avoid lowering `--border-control-mix` instead: the default palette sits at
3.2:1, with no room under the threshold.

→ [Forms hooks](../forms/overview.md#hooks)

### Fields inside a card or panel / filled fields on a raised surface

The field hooks inherit, so a container retunes every field inside it. On a
raised panel, a tinted fill sets the fields apart from the panel:

```css
.settings-panel {
  --control-default-bg: var(--surface-subtle);

  background: var(--surface-raised);
}
```

The fill step sets the fields apart but stays under 3:1 on its own. For strict
identification, use the strong edge above; for a borderless filled field, move
the edge to the lower side as in the underline recipe.

→ [Forms hooks](../forms/overview.md#hooks) · Examples · Surface form

### Recessed, sunken or inset fields / relief / tactile

`--shadow-inset` presses fields and the switch, range, progress, meter and
segmented rails into the surface together. Pair it with a fill a step below
the surface around the fields:

```css
:root {
  --shadow-inset: inset 0 1px 2px color-mix(in oklch, var(--shadow-color) 14%, transparent);
  --control-default-bg: var(--surface-subtle);
}
```

The shade does not identify a field; keep its edge. `--shadow-control` raises
the moving parts on those rails, and `--finish` adds a sheen to every solid
fill. The `tactile` theme combines the three.

→ [Elevation tokens](./tokens.md#elevation)

### Restyle every control in one region / sketch / hand-drawn look

The radius scale, elevation, finish and decorative edge hooks inherit, so one
rule on a region restyles every component inside it, whatever the composition.
Set the scale first: fields, buttons, cards and checks all read it.

```css
.sketch {
  --radius-sm: 2px;
  --radius: 4px;
  --radius-lg: 6px;
  --badge-radius: var(--radius-sm);
  --bar-radius: var(--radius-sm);

  --switch-border: var(--text);
  --progress-border: var(--border-width) solid var(--border);

  --finish: none;
  --shadow-control: 0 0 #0000;
  --shadow-inset: 0 0 #0000;
}
```

Pills keep `--radius-full`; set their hook to reshape them, as `--badge-radius`
and `--bar-radius` do above. These component radius hooks inherit, for a part
that departs from the scale: `--btn-radius`, `--card-radius`, `--badge-radius`,
`--check-radius`, `--choice-card-radius`, `--range-thumb-radius`,
`--segmented-radius`, `--join-radius`, `--bar-radius`. `.join.circle` stays
round.

State colors stay with their component: `--choice-border` and `--switch-bg`
follow checked, hover and disabled, so set them on the component's selector.

### Keep bare native controls on-theme / accent-color

Bare checkboxes, radios, ranges, and `<progress>` follow the theme through
`accent-color: var(--primary)`. Styled controls such as `.check`, `.radio`,
and `.range` use their own appearance.

→ Forms · Overview · Foundations · Tokens (theme contract)

### Store a theme name without applying it

`data-theme` applies a theme to the element and its subtree. To store a theme
name without applying it, use `data-theme-value` or a form control's `value`.

### Loading / busy overlay on a container

Use `aria-busy="true"` with a direct last-child `.spinner`; tint the overlay with `--busy-overlay-bg`.

→ Components · Card

### Set card-rail item width in a scroll-snap row

Set `--scroll-snap-item-size`.

→ Layout · Scroll snap

### Resize an avatar or its stack

Set `--avatar-size` / `--avatar-radius`; tune overlap with `--avatar-stack-overlap` and `--avatar-stack-ring`.

→ Components · Avatar

### Make a dark (or light) section / inverted, inverse, contrasting band

Put `data-theme="dark"` (or `"light"`) on the section, footer, navbar or card.
The island recomputes every token — surfaces, text, fields, validation,
intents, focus and native controls — so a form or a `.primary.outline` inside
it reads correctly. In a branded application, `[data-theme="light"]` and
`[data-theme="dark"]` are the scheme roles of your brand: redefine them after
Actual CSS and the island follows your palette.

```html
<footer data-theme="dark">…</footer>
<article class="card" data-theme="dark">…</article>
```

The island recomputes tokens but paints nothing. A `.card` paints its own
surface; any other element needs `background: var(--surface)` and
`color: var(--text)`, or its ink lands on the page theme's background. A
`<legend>` straddles its fieldset's border, outside the fieldset's surface, so
put the island on a wrapper, not on the `<fieldset>`.

Actual has no class that inverts only part of a subtree. When all you need is
a painted band with neutral content and filled buttons, write it in
application CSS and keep forms and intent ink out of it:

```css
.site-band {
  --heading: var(--surface-solid-fg);
  background: var(--surface-solid);
  color: var(--surface-solid-fg);
}
```

Transparent inks (`.btn.outline`, `.ghost`, `.link`) and headings follow that
ink; a neutral `.btn.outline` draws its border with `--border`, so the edge
is not derived from the band. Fields, their labels
and help text, and intent colors keep the page palette, which nothing tunes for
`--surface-solid`. Focus lines stay readable there: the theme contract keeps
`--focus` at 3:1 on `--surface-solid`.

For a custom background, check the focus line against that background and
override `--focus` on the panel if the contrast falls below 3:1.

→ Foundations · Tokens (theme contract) · Examples · Contrast contexts

### Scope a theme to one section / microtheme / theme island

Any `data-theme` value is an island, not only `light` and `dark`:
`<aside data-theme="promo">` paints its subtree with that theme, nested inside
the page theme, without changing the markup. The same painting rule applies as
for a dark section. A theme can change radius, typography, shadow and motion as
well as color.

→ Foundations · Tokens (theme contract)

### Dark mode toggle / theme switcher / remember the user's choice

The default theme follows the OS. Set `data-theme="light"` or `"dark"` on
`<html>` to force a scheme; remove the attribute to follow the OS again.
Build the switcher and store the preference in application code. Apply a saved
choice from an inline script in `<head>` to avoid a flash of the wrong scheme.

### Force light or dark on a theme that has both / theme and color scheme

With a single brand theme, `data-theme="light"` and `"dark"` already are that
choice once you redefine them as your brand's two schemes (see the dark section
above).

A named theme that pairs both schemes through `light-dark()` follows the OS. To
pin one scheme, set `color-scheme` on the element that carries `data-theme`,
inline or in a rule more specific than the theme's own. `color-scheme` is the
scheme axis and `data-theme` the design axis, so there is no separate
`data-color-scheme` attribute.

```html
<html data-theme="ocean" style="color-scheme: dark">
```

On an ancestor it has no effect: the theme declares its own `color-scheme` on
its boundary. Leave single-scheme themes (`color-scheme: dark` only) alone —
their tokens have one value, so forcing the other scheme only flips native
controls and scrollbars.

→ Foundations · Tokens (theme contract)

### Replace the palette with my own brand / bring your own palette

Override the whole minimal recolor set (Tokens · Theme contract), not just
`--primary`. Every neutral of the default theme — surfaces, text, border,
`--neutral`, `--hover-overlay`, `--shadow-color` — is tinted toward the default
primary and never derived from `--primary` at runtime, so a partial override
leaves the default identity in the greys. `actual-css contrast` checks
contrast, not a leftover tint.

Soft ink is the other half. The default palette ships calibrated
`--*-soft-fg` hooks; any other theme falls back to the `--soft-fg-mix`
derivation, which is a single global percentage and therefore guarantees
nothing about your intents. Measure it, then lower `--soft-fg-mix` or declare
the per-role hooks for the intents that miss:

```sh
bunx --bun actual-css contrast --theme src/theme.css
```

It reads the theme in headless Chrome, in every scheme it declares, and exits 1
when a soft, control-edge, focus, invalid-focus or inverse pair misses its
threshold, so it can gate a CI job.

Starting from a color scale (Open Props, Radix Colors, Uchū, Tailwind
`--color-zinc-*`, a brand ramp): map one step per role rather than importing
the scale. Reference the library's variables in the theme or copy the few
values you use; components keep reading roles, never a scale step.

```css
[data-theme="brand"] {
  --primary: var(--indigo-9);
  --primary-fg: white;
  --danger: var(--red-9);
  --danger-fg: white;
  /* … the rest of the recolor set */
}
```

Actual ships no color scales (`blue-100` … `blue-900`). Colors with no
component role — chart series, illustrations, logo colors — are application
tokens.

→ Foundations · Tokens (theme contract) · Guides · Tailwind (Map the palette to theme roles)

### Make hover visible on a very dark solid fill / near-black primary

Solid fills hover through `--hover-overlay-solid`, a dark wash by default. On a
primary that is already near black, that wash can leave the hover almost
unchanged. When dark solid fills are the rule in the theme, choose a light wash
for every solid fill:

```css
[data-theme="brand"] {
  --hover-overlay-solid: rgb(255 255 255 / 0.16);
}
```

When only one intent is near black and the others are mid-tones, scope the
light wash to that intent instead of reversing the hover direction of every
fill:

```css
[data-theme="brand"] :is(.btn, .badge.solid).primary {
  --hover-overlay-solid: rgb(255 255 255 / 0.16);
}
```

A descendant selector also reaches a nested theme island inside `brand`; narrow
it further when themes nest. Check both schemes with the fill at rest and
hovered: the state change must stay visible, and the text must keep its
contrast. On a mid-tone fill, a light wash can make white ink fall below its
contrast requirement; lower the wash or keep it scoped to the near-black intent.

→ Foundations · Tokens (theme contract)

### Use a custom font / webfont / typeface with a theme

Load fonts in the application stylesheet with `@font-face` or a font service.
Set `--font-sans` and `--font-mono` on `:root` so the type stays consistent
across theme changes and islands. Set a separate heading face directly in
application CSS:

```css
:root {
  --font-sans: "Space Grotesk Variable", system-ui, sans-serif;
}

:is(h1, h2) {
  font-family: "Archivo Black", var(--font-sans);
}
```

→ Examples · Neo-brutalist

### Use or adapt a preset palette

`src/css/themes/` holds example palettes (`ocean`, `spruce`, `neon`, `brutalist`, …) as
reference material to copy into your own `[data-theme]` island — they are demo
assets, not package entrypoints. Each sets the intent/surface/text tokens and
lets the core derive everything else. Customize, in the docs header, previews a
preset on these pages, or adjusts the default theme's radius, borders, density, fields,
elevation, finish and font and copies the resulting CSS.

- `gradient`: outer focus halos on fields, and a button finish.
- `tactile`: raised cards, recessed fields and rails, domed buttons, all from
  the elevation and finish tokens.
- `plush`: borderless cards, fields and rails pressed in by an inner shade,
  tonal quiet actions, and press motion: squishing buttons, a stretching
  switch knob. Its fields have no 3:1 cue at rest, a documented exception: the
  outline returns under increased contrast and forced colors.
- `neo-brutalist`: hard shadows, pastel fills, and plus-shaped accordion
  markers. Use it as a page skin: its rules cross nested theme boundaries.
- `material`: filled underline fields, pill buttons, and a table hover that
  slides between rows.
- `glass`: translucent surfaces over a backdrop. Keep `--surface-opaque` and
  `--surface-solid-fg` opaque, and check soft fills against the actual backdrop.
