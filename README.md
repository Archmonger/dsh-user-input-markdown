# dsh-user-input-markdown

Render your submitted chat bubbles as markdown in [DeepSeek Harness](https://github.com/anthropics/dsh) (DSH) — using the exact native markdown path DSH uses for LLM responses.

By default DSH draws user input text verbatim (`PlainUserText`), so `**bold**` or fenced code blocks you type appear as raw source in your own bubbles. This plugin re-renders those bubbles through `MarkdownText`, the same component that renders assistant messages, with the same GFM+math parsing, code-fence chrome, and locale labels.

## How it works

DSH renders the body of a user message through the keyed slot
`conversation.user.text.node`. The built-in entry (key `text`, priority 100)
draws plain text nodes; a separate entry (key `session`) draws session
reference chips.

This plugin registers one entry for the same key `text` at **priority 0**.
The slot cell renders its lowest-priority live entry, so the markdown renderer
shadows the plain renderer — and if the plugin is unloaded, DSH restores the
built-in automatically. No core files are patched.

The markdown renderer:

- reads the exact same text source the built-in renderer uses
  (`node.data.display ?? node.data.text`), so whitespace-policy display data
  keeps working;
- leaves session reference chips and every other business node untouched —
  only plain `text` nodes become markdown;
- renders with `streaming: false` and label dictionaries registered under the
  `userInputMarkdown` namespace (copied from DSH's base locale dictionaries),
  so code-fence toolbar and footnote labels match assistant messages in all
  eight supported languages;
- benefits from `ChatView`'s existing `MarkdownDelegateProvider` around the
  conversation flow — fences, links, and file previews inside user bubbles
  behave exactly like assistant messages;
- degrades gracefully to a plain `<span>` if the UI primitives module is
  unavailable at boot, instead of crashing the bubble.

The client half is a plain script inside DSH's `window.__ModuleLoader__`
wrapper — no build step, no bundler, no dependencies of its own.

## Install

From a local folder with the DSH CLI:

```bash
dsh plugin add link:/path/to/dsh-user-input-markdown
```

Then restart the DSH host (or reload the Web GUI) and send a message containing
markdown, e.g. `**bold**`, a list, or a fenced code block.

## Development

```bash
node test/smoke.mjs   # structural + behavioural smoke tests (no browser needed)
```

The test loads `client.js` into a Node `vm` with a stubbed module loader and
cordis context, then asserts the package contract, the registered dictionaries
(8 languages × 6 keys), the slot entry (`key: 'text'`, `priority: 0`,
`locale: 'userInputMarkdown'`), the component's render output (text source,
labels, `streaming: false`), and both graceful-degradation paths.

## Known behavior notes

- DSH's markdown parser does not use `breaks: true`: a single newline inside a
  paragraph is a soft break. Inside user bubbles this is invisible either way,
  because the bubble's `white-space: pre-wrap` is inherited by the markdown
  root, so casual multi-line text keeps its line breaks.
- Markdown block elements (headings, lists, code fences) get their normal
  block styling inside the bubble, as in assistant messages.

## License

MIT — see [LICENSE](LICENSE).