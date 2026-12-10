# dsh-user-input-markdown

**English** | [简体中文](#简体中文)

Render your submitted chat bubbles as markdown in [DeepSeek Harness](https://github.com/anthropics/dsh) (DSH) — using the exact native markdown path DSH uses for LLM responses.

By default DSH draws user input text verbatim (`PlainUserText`), so `**bold**` or fenced code blocks you type appear as raw source in your own bubbles. This plugin re-renders those bubbles through `MarkdownText`, the same component that renders assistant messages, with the same GFM+math parsing, code-fence chrome, and locale labels.

Install: `dsh plugin --profile web add dsh-user-input-markdown`, or from a local
folder: `dsh plugin add link:/path/to/dsh-user-input-markdown`.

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

From npm:

```bash
dsh plugin --profile web add dsh-user-input-markdown
```

Or from a local folder with the DSH CLI:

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
  paragraph is a soft break and collapses to a space, exactly as in assistant
  messages. The chat bubble sets `white-space: pre-wrap` for plain text; that
  value would inherit into the markdown subtree and draw the parser's
  between-block newline text nodes as extra blank lines (large gaps), so the
  plugin resets `white-space: normal` on a box-less wrapper around
  `MarkdownText` — user bubbles lay out identically to LLM responses.
- Markdown block elements (headings, lists, code fences) get their normal
  block styling inside the bubble, as in assistant messages.
- Queued message previews are exempt: the session queue dock draws compact
  previews of its own (single line, ellipsised, dimmed 13px copy). The plugin
  detects the dock's `[data-queue-dock]` ancestry and draws those nodes as
  plain text there, preserving the dock's row metrics and action buttons
  (edit / remove / steer). Submitted bubbles keep full markdown rendering.

## Listing

This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this
repository and display its plugin information.

## License

MIT — see [LICENSE](LICENSE).

---

## 简体中文

将你在 [DeepSeek Harness](https://github.com/anthropics/dsh)（DSH）中发送的聊天消息气泡按 Markdown 渲染 —— 使用的正是 DSH 渲染 LLM 回复的原生 Markdown 管线。

默认情况下，DSH 会原样显示用户输入的文本（`PlainUserText`），因此你输入的 `**粗体**` 或围栏代码块在自己的气泡中只会显示为原始源码。本插件通过 `MarkdownText` 重新渲染这些气泡 —— 与渲染助手消息完全相同的组件 —— 具备相同的 GFM+数学公式解析、代码围栏装饰和多语言标签。

### 工作原理

DSH 通过带键槽位 `conversation.user.text.node` 渲染用户消息的正文。内置条目（键 `text`，优先级 100）渲染纯文本节点；另一个条目（键 `session`）渲染会话引用 chips。

本插件为同一个键 `text` 注册一个**优先级 0** 的条目。槽位单元格渲染其中优先级最低的活跃条目，因此 Markdown 渲染器会覆盖纯文本渲染器 —— 并且当插件被卸载时，DSH 会自动恢复内置渲染器。无需修补任何核心文件。

Markdown 渲染器：

- 读取与内置渲染器完全相同的文本来源（`node.data.display ?? node.data.text`），因此空白策略显示数据继续生效；
- 不触碰会话引用 chips 及任何其他业务节点 —— 只有纯 `text` 节点会被转换为 Markdown；
- 以 `streaming: false` 渲染，并在 `userInputMarkdown` 命名空间下注册标签字典（复制自 DSH 的基础 locale 字典），因此代码围栏工具栏和脚注标签在全部八种受支持语言中与助手消息保持一致；
- 受益于 `ChatView` 在对话流外围已有的 `MarkdownDelegateProvider` —— 用户气泡中的围栏、链接和文件预览的行为与助手消息完全一致；
- 若 UI primitives 模块在启动时不可用，则优雅降级为普通 `<span>`，而不会让气泡崩溃。

客户端部分是一个位于 DSH `window.__ModuleLoader__` 包装器内的纯脚本 —— 无构建步骤、无打包器、自身无任何依赖。

### 安装

从 npm 安装：

```bash
dsh plugin --profile web add dsh-user-input-markdown
```

或使用 DSH CLI 从本地文件夹安装：

```bash
dsh plugin add link:/path/to/dsh-user-input-markdown
```

然后重启 DSH 宿主（或重新加载 Web GUI），并发送一条包含 Markdown 的消息，
例如 `**粗体**`、列表或围栏代码块。

### 开发

```bash
node test/smoke.mjs   # 结构化 + 行为冒烟测试（无需浏览器）
```

测试将 `client.js` 加载到 Node `vm` 中，使用打桩的模块加载器和 cordis 上下文，
然后断言包契约、注册的字典（8 种语言 × 6 个键）、槽位条目
（`key: 'text'`、`priority: 0`、`locale: 'userInputMarkdown'`）、组件渲染输出
（文本来源、标签、`streaming: false`）以及两条优雅降级路径。

### 已知行为说明

- DSH 的 Markdown 解析器未启用 `breaks: true`：段落内的单个换行是软换行，
  会收敛为一个空格，与助手消息完全一致。聊天气泡为纯文本设置了
  `white-space: pre-wrap`；该值若被 Markdown 子树继承，解析器产生的
  块间换行文本节点就会被绘制成多余的空行（产生大间隙），因此插件在
  `MarkdownText` 外围的一层无盒包装元素上把 `white-space` 重置为
  `normal` —— 用户气泡的排版与 LLM 回复完全一致。
- Markdown 块级元素（标题、列表、代码围栏）在气泡中获得与助手消息
  相同的常规块级样式。
- 排队消息预览不受影响：会话队列 dock 自带紧凑预览（单行、省略号、
  13px 暗色文字）。插件会检测 dock 的 `[data-queue-dock]` 祖先节点，
  该上下文中的节点按纯文本绘制，保留 dock 的行高与操作按钮
  （编辑 / 移除 / 转向）。已提交的气泡仍渲染完整 Markdown。

### 收录声明

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

### 许可证

MIT —— 见 [LICENSE](LICENSE)。
