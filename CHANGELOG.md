# Changelog

All notable changes to this project are documented in this file.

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