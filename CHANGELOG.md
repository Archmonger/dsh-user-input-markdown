# Changelog

All notable changes to this project are documented in this file.

## 0.1.1 — 2026-12-09

- Queue dock gate: queued and sending message previews inside the session
  queue dock (`[data-queue-dock]`) now render as plain inherited text instead
  of markdown. Markdown blocks there inflated queue rows (measured 57-80px+
  against the native 36px), leaked the assistant font size into the dimmed
  13px preview, and broke the inline single-line ellipsis span, which pushed
  the row-centered action buttons (edit / remove / steer) toward and past the
  dock's list clip. Submitted chat bubbles keep full markdown rendering.

## 0.1.0 — 2026-12-08

- Initial public release.
- Render submitted user chat bubbles through DSH's native `MarkdownText`
  renderer (keyed slot `conversation.user.text.node`, key `text`, priority 0),
  with GFM+math parsing, code-fence chrome, and locale labels in all eight
  supported languages.
- Reset `white-space` to `normal` on the markdown wrapper so bubble layout
  matches assistant messages: the bubble's `pre-wrap` would otherwise turn the
  parser's inter-block newline text nodes into large blank gaps.
- Graceful degradation to a plain span when the UI primitives module is
  unavailable at boot.
