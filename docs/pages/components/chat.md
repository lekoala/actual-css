# Chat

Chat lays out message metadata, an optional avatar, and a content-sized bubble
at either edge of a conversation.

> **Module** — import `actual-css/css/components/chat` or `actual-css/css/components`.

```html demo
<div class="stack" role="group" aria-label="Conversation">
  <div class="chat chat-start">
    <div class="chat-avatar avatar sm" role="img" aria-label="Thomas">
      <span aria-hidden="true">T</span>
    </div>
    <div class="chat-header">
      Thomas <time datetime="2026-08-18T21:30">21:30</time>
    </div>
    <div class="chat-bubble">Are we still shipping today?</div>
    <div class="chat-footer">Delivered</div>
  </div>

  <div class="chat chat-end">
    <div class="chat-header">You</div>
    <div class="chat-bubble primary">Yes, the checks are green.</div>
  </div>
</div>
```

Use `.chat-start` and `.chat-end` for logical inline placement, so the layout
also follows right-to-left writing direction. The avatar is optional. Bubble
colors compose with intents and shared variants: `.primary`, `.primary.soft`,
`.primary.outline` and `.surface.dashed` all work without chat-specific
classes.

The avatar sits beside the last line by default, as in messaging. For a long
message with a footer — an assistant answer, a comment with its actions — set
`--chat-avatar-align: start` to keep it beside the header.

```html demo
<div class="chat chat-start" style="--chat-avatar-align: start">
  <div class="chat-avatar avatar sm" role="img" aria-label="Assistant">
    <span aria-hidden="true">A</span>
  </div>
  <div class="chat-header">Assistant <time datetime="2026-08-18T21:31">21:31</time></div>
  <div class="chat-bubble">
    Three invoices are overdue. The largest, INV-2041, is 47 days late; I drafted a
    reminder for it and left the other two for review.
  </div>
  <div class="chat-footer">Sources: Invoices, Customer contacts</div>
</div>
```

## Events

A `.chat-event` is a line about the thread rather than a message in it: a day
change, a task created, a deadline moved, someone joining (system message,
activity, date separator). Put it between `.chat` rows. It is neutral by
default; a shared variant gives it a frame, and it wraps when the sentence is
long.

```html demo
<div class="stack" role="log" aria-label="Task activity">
  <p class="chat-event"><time datetime="2026-12-14">Today</time></p>
  <p class="chat-event">Ada created the task · <time datetime="2026-12-14T08:52">08:52</time></p>

  <div class="chat chat-start">
    <div class="chat-header">Ada <time datetime="2026-12-14T08:53">08:53</time></div>
    <div class="chat-bubble surface">The client picks it up tomorrow morning.</div>
  </div>

  <p class="chat-event surface">
    Ada moved the deadline to today 18:00 and assigned
    <a href="#chat">the review</a> to Tomás · <time datetime="2026-12-14T10:12">10:12</time>
  </p>

  <div class="chat chat-end">
    <div class="chat-bubble primary soft">I'll take it today.</div>
  </div>
</div>
```

## Unpainted messages

Every child of `.chat` except the avatar is message content. Use a plain
`<p>` or a `.prose` block instead of `.chat-bubble` for a message without a
surface: an assistant answer, a comment thread, a review note.

```html demo
<div class="stack" role="group" aria-label="Comments">
  <div class="chat chat-start" style="--chat-avatar-align: start">
    <div class="chat-avatar avatar sm" role="img" aria-label="Ines">
      <span aria-hidden="true">I</span>
    </div>
    <div class="chat-header">Ines <time datetime="2026-12-14T09:10">09:10</time></div>
    <p>Signed the contract. The client wants the invoice by Friday.</p>
    <div class="chat-footer">Edited</div>
  </div>
  <p class="chat-event surface dashed">Ines marked the task done</p>
</div>
```

## Conversation container

For a live conversation, put an appropriate live-region or `role="log"` on the
conversation container according to the product's announcement needs. Do not
put `role="log"` on individual messages.

For the message input itself, keep a native `<textarea>` inside a surface with
an actions row — see the [composer template](../../demo/templates/composer.html).
Formatting needs a hosted editor instead — see the
[rich-text template](../../demo/templates/rich-text.html).

## Class reference

| Class                           | Description                                      |
| ------------------------------- | ------------------------------------------------ |
| `.chat`                         | Message row grid.                                |
| `.chat-start` / `.chat-end`     | Logical inline placement.                        |
| `.chat-avatar`                  | Avatar grid slot; compose it with `.avatar`.     |
| `.chat-header` / `.chat-footer` | Muted message metadata.                          |
| `.chat-bubble`                  | Content-sized message surface.                   |
| `.chat-event`                   | Centered line between messages: an event, a day. |

## CSS hooks

Each hook inherits: set it on one row, or on the thread for every row inside.

- `--chat-gap` — gap between the avatar and message content.
- `--chat-max-size` — maximum inline size of a bubble.
- `--chat-avatar-align` — the avatar's block alignment: `end` (default) beside
  the last line, `start` beside the header for long messages with a footer.
