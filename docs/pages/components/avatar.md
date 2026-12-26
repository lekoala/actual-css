# Avatar

> Initials or image representing a person or entity, composable with a status dot.

- Supports initials, images and icons.
- Takes the shared intents and variants: `.avatar.primary.soft` is a tinted icon disc.
- Can be an inert element, link, or button when the link/button has a real destination or action.
- Stack avatars with `.avatar-stack` for overlapping group displays.
- A status dot attaches as an empty `.badge` child; the badge carries an `aria-label` so the dot conveys its meaning to assistive tech.
- For a person chip (mention, assignee), put the avatar first in a `.badge`; see [Badge](badge.md#with-an-avatar).
- Does not support shape modifiers as public API. Shape is theme-level.
- Sizes can be adjusted with CSS variables and optional `.sm` or `.lg`.
- Background is an exposed css variable (and can use `data-tone`).

## Basic usage

```html demo
<div class="avatar" role="img" aria-label="John Doe, online">
  <span aria-hidden="true">JD</span>
  <span class="badge success"></span>
</div>

<div class="avatar lg" role="img" aria-label="John Doe, online">
  <span aria-hidden="true">JD</span>
  <span class="badge success"></span>
</div>

<div class="avatar sm" role="img" aria-label="John Doe, 2 errors">
  <span aria-hidden="true">JD</span>
  <span class="badge danger"></span>
</div>
```

`role="img"` reads as one image, so its label carries everything inside,
including the badge.

The avatar keeps the same visual box across semantics — as a link or button it
gains hover and pressed feedback.

For an accessible initials label, prefer `<abbr title="Full name">` so the
expansion is available to assistive tech; the UA dotted underline it would draw
is suppressed inside the avatar. Leave `role="img"` off here: it would hide
the `<abbr>`.

```html demo
<div class="avatar">
  <abbr title="Ada Meridian">AM</abbr>
</div>
```

```html demo
<a href="#" class="avatar">
  <img src="https://mockmind-api.uifaces.co/content/human/219.jpg" alt="Jane Doe" />
</a>

<div class="flyout-trigger">
  <button type="button"
          class="avatar"
          data-enhance="flyout"
          aria-haspopup="menu"
          aria-expanded="false"
          aria-controls="profile-menu"
          id="profile-trigger"
          aria-label="Jane Doe, open profile menu">
    <img src="https://mockmind-api.uifaces.co/content/human/219.jpg" alt="" />
  </button>
  <menu class="flyout menu" id="profile-menu" aria-labelledby="profile-trigger" hidden>
    <li><a class="menu-item" href="#profile">View profile</a></li>
    <li><button class="menu-item" type="button">Sign out</button></li>
  </menu>
</div>
```

An image trigger has no visible text, so its `aria-label` is the whole name.
A trigger that shows initials uses them as its visible label: keep them in the
accessible name, as in `aria-label="JD, Jane Doe: profile menu"`, so a speech
user can say what they see (WCAG 2.5.3, *Label in Name*). A name without the
initials fails that check even when the initials are `aria-hidden`.

## Class reference

| Class           | Kind        | Description                                |
| --------------- | ----------- | ------------------------------------------ |
| `.avatar`       | Component   | Initials or image in a circular box.       |
| `.avatar-stack` | Composition | Overlapping avatar group.                  |
| `.badge:empty`  | Composition | Status dot, at the bottom-end corner.      |
| Shared intents  | Intent      | `.primary`, `.success`, `.danger`, …       |
| Shared variants | Variant     | `.solid`, `.soft`, `.outline`, `.surface`. |
| `.sm` / `.lg`   | Size        | Optical size, on an avatar or a stack.     |

`.avatar` works on `div`, `a` and `button`. The status dot is an empty
`.badge` inside an `.avatar`, and needs an `aria-label` of its own.

## Icons and variants

An avatar holds an icon as well as a person: a feature, a file type, an event
in a list or a settings row (icon circle, icon badge, tinted icon). An intent
alone fills the disc; add `.soft` for a tint, `.outline` for a ring, `.surface`
for a neutral one. A direct `<svg>` or icon-font `<i>` reads at half the disc,
whatever the size.

```html demo
<span class="avatar"><i class="ti ti-calendar" aria-hidden="true"></i></span>
<span class="avatar primary"><i class="ti ti-calendar" aria-hidden="true"></i></span>
<span class="avatar primary soft"><i class="ti ti-calendar" aria-hidden="true"></i></span>
<span class="avatar primary outline"><i class="ti ti-calendar" aria-hidden="true"></i></span>
<span class="avatar success soft lg"><i class="ti ti-check" aria-hidden="true"></i></span>
<span class="avatar danger soft lg"><i class="ti ti-file-alert" aria-hidden="true"></i></span>
```

A treatment on an ancestor stops at the avatar: one inside a `.card.soft` or a
`.badge.solid` keeps its own colors. A photo covers the `.outline` ring.

## Avatar stack

Set `.sm` or `.lg` on `.avatar-stack` to size the group; its avatars inherit
that size without their own size classes. Child sizes do not resize the stack.

```html demo
<div class="avatar-stack" role="group" aria-label="Team members">
  <div class="avatar" role="img" aria-label="John Doe" style="--avatar-bg:#E5EEE4">
    <span aria-hidden="true">JD</span>
  </div>
  <div class="avatar" role="img" aria-label="Jane Doe" style="--avatar-bg:#F6F4E8">
    <span aria-hidden="true">JD</span>
  </div>
  <div class="avatar" role="img" aria-label="99 more team members" style="--avatar-bg:#744577;" data-tone="dark">
    <span aria-hidden="true">+99</span>
  </div>
</div>
```

### Filter by person

A stack of `button.avatar` with `aria-pressed` filters a list by assignee or
author. A pressed avatar keeps its color and takes a selected ring; the page
toggles `aria-pressed`.

```html demo
<div class="avatar-stack" role="group" aria-label="Filter by assignee">
  <button class="avatar primary" type="button" aria-pressed="true" aria-label="Ana Moreau">AM</button>
  <button class="avatar success" type="button" aria-pressed="false" aria-label="Ravi Mehta">RM</button>
  <button class="avatar warning" type="button" aria-pressed="false" aria-label="Tom Vidal">TV</button>
</div>
```

### Hooks

- `--avatar-size` — inline and block size.
- `--avatar-radius` — corner radius; set a smaller value for squared avatars.
- `--avatar-font-size` — initials size.
- `--avatar-bg` — background; `data-tone` adjusts the derived foreground.
- `--avatar-stack-size` — stack-scoped size that each avatar falls back to.
- `--avatar-stack-font-size` — stack-scoped initials size, paired with `--avatar-stack-size`.
- `--avatar-stack-overlap` — how far stacked avatars overlap.
- `--avatar-stack-ring` — separating ring width inside `.avatar-stack`.

Prefer intents for avatar colors. Inside `.avatar-stack`, `--avatar-size` and
`--avatar-font-size` fall back to the stack-scoped pair, which `.sm`/`.lg` on
the stack set, so the whole group resizes together; set `--avatar-size` on an
individual avatar to opt one out. `--avatar-stack-overlap` is derived from
`--avatar-stack-size`, not `--avatar-size`.

Wide two-letter initials (`MW`) fill most of a `.sm` disc, so even the default
overlap can graze the second letter there. Set `--avatar-stack-overlap: 0` on
that stack, or keep initials stacks at the default size.
