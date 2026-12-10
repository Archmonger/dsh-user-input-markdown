// dsh-user-input-markdown — browser half.
//
// DSH renders submitted user input text through the keyed slot
// 'conversation.user.text.node'. Its built-in entry (key 'text', priority 100,
// PlainUserText in @deepseek-ai/dsh-client-ui-conversation) draws each plain
// text node verbatim inside the chat bubble. This plugin registers its own
// entry for the same key at priority 0 — the cell renders its lowest-priority
// live entry, so this one shadows the plain renderer (and is restored
// automatically if this plugin is unloaded) — and draws the very same node
// text through MarkdownText, the native markdown component DSH uses for LLM
// responses (the same component, with the same markdownLabels wiring as
// dsh-client-ui-chat's AssistantMarkdown).
//
// What is deliberately left alone:
// - Session reference chips (key 'session') and every other business node keep
//   rendering through their own slot entries; only plain 'text' nodes become
//   markdown.
// - The exact text source the built-in plain renderer uses:
//   node.data.display ?? node.data.text (whitespace-policy display first).
// - ChatView already mounts MarkdownDelegateProvider around the whole
//   conversation flow, so fences, links, file previews and the code-fence
//   chrome inside user bubbles behave exactly like assistant messages.
// - If the primitives module is unavailable at boot the entry degrades to a
//   plain <span> with the same text the built-in renderer would have drawn,
//   rather than crashing the bubble.
//
// Layout parity: the chat bubble sets `white-space: pre-wrap` so plain text
// keeps the sender's line breaks. That value inherits into every descendant,
// and the markdown parser emits literal newline text nodes between block
// nodes — under pre-wrap each of those would draw as an extra visible blank
// line, producing large gaps the assistant area (white-space: normal) never
// shows. The renderer below therefore resets white-space to normal on a
// box-less wrapper, so user bubbles lay out exactly like LLM responses.
//
// Queue gate: the same 'conversation.user.text' factory also draws the
// queued-message previews inside the session queue dock
// (@deepseek-ai/dsh-client-ui-conversation QueueDock.tsx, both the queued and
// the sending row). Those previews are deliberately compact: single line,
// ellipsised, 13px dimmed copy, in rows ~36px tall whose action buttons
// (edit / remove / steer) the dock centers inside a 180px list window.
// Markdown blocks there inflate the row (measured 57-80px+ for ordinary
// queued text), leak the assistant font size into the dimmed preview, and
// break the inline ellipsis span (block boxes inside an inline box), which
// pushes the centered action buttons toward and past the list clip — the
// "buttons disappear" symptom. The dock root carries `data-queue-dock=""`,
// so the renderer below detects that ancestry after mount (useLayoutEffect,
// pre-paint) and draws those nodes as plain inherited text instead — exactly
// what the built-in renderer would have drawn there.
//
// Plain JavaScript inside DSH's module wrapper, so this package needs no build
// step: React and the markdown primitives come from the shell's module table.
window.__ModuleLoader__.load({
  id: 'dsh-user-input-markdown',
  factory: (require) => {
    var module = { exports: {} };
    const React = require('react');
    const h = React.createElement;

    let MarkdownText = undefined;
    try {
      ({ MarkdownText } = require('@deepseek-ai/dsh-client-ui-primitives/client'));
    } catch (_clientSubpath) {
      try {
        ({ MarkdownText } = require('@deepseek-ai/dsh-client-ui-primitives'));
      } catch (_root) {
        MarkdownText = undefined;
      }
    }

    const NS = 'userInputMarkdown';

    // Chrome copy for the markdown renderer, copied verbatim from the base
    // locale dictionaries (@deepseek-ai/dsh-client-locale) so that the
    // code-fence toolbar and footnote labels inside user bubbles match
    // assistant messages in all eight languages.
    const zh = {
      copy: '复制',
      copied: '复制成功',
      'codeBlock.title': '代码块',
      'codeBlock.wrap': '自动换行',
      'codeBlock.unwrap': '取消自动换行',
      'markdown.footnotes': '脚注',
    };
    const en = {
      copy: 'Copy',
      copied: 'Copied',
      'codeBlock.title': 'Code block',
      'codeBlock.wrap': 'Wrap lines',
      'codeBlock.unwrap': 'Do not wrap lines',
      'markdown.footnotes': 'Footnotes',
    };
    const ja = {
      copy: 'コピー',
      copied: 'コピーしました',
      'codeBlock.title': 'コードブロック',
      'codeBlock.wrap': '行を折り返す',
      'codeBlock.unwrap': '行を折り返さない',
      'markdown.footnotes': '脚注',
    };
    const es = {
      copy: 'Copiar',
      copied: 'Copiado',
      'codeBlock.title': 'Bloque de código',
      'codeBlock.wrap': 'Ajustar líneas',
      'codeBlock.unwrap': 'No ajustar líneas',
      'markdown.footnotes': 'Notas a pie de página',
    };
    const fr = {
      copy: 'Copier',
      copied: 'Copié',
      'codeBlock.title': 'Bloc de code',
      'codeBlock.wrap': 'Activer le retour à la ligne',
      'codeBlock.unwrap': 'Désactiver le retour à la ligne',
      'markdown.footnotes': 'Notes de bas de page',
    };
    const de = {
      copy: 'Kopieren',
      copied: 'Kopiert',
      'codeBlock.title': 'Codeblock',
      'codeBlock.wrap': 'Zeilen umbrechen',
      'codeBlock.unwrap': 'Zeilen nicht umbrechen',
      'markdown.footnotes': 'Fußnoten',
    };
    const ru = {
      copy: 'Копировать',
      copied: 'Скопировано',
      'codeBlock.title': 'Блок кода',
      'codeBlock.wrap': 'Переносить строки',
      'codeBlock.unwrap': 'Не переносить строки',
      'markdown.footnotes': 'Сноски',
    };
    const pt = {
      copy: 'Copiar',
      copied: 'Copiado',
      'codeBlock.title': 'Bloco de código',
      'codeBlock.wrap': 'Quebrar linhas',
      'codeBlock.unwrap': 'Não quebrar linhas',
      'markdown.footnotes': 'Notas de rodapé',
    };

    // Mirrors dsh-client-ui-chat's markdownLabels(): the label object
    // MarkdownText expects for its code-block toolbar and footnotes section.
    function markdownLabels(t) {
      return {
        code: {
          copyLabel: t('copy'),
          copiedLabel: t('copied'),
          toolbarLabels: {
            codeLabel: t('codeBlock.title'),
            wrapLabel: t('codeBlock.wrap'),
            unwrapLabel: t('codeBlock.unwrap'),
          },
        },
        footnotes: t('markdown.footnotes'),
      };
    }

    /**
     * Native markdown renderer for one plain 'text' business node of a
     * submitted user message. `t` is the framework-synthesized locale seat
     * (the registration below declares `locale: NS`).
     */
    function MarkdownUserText({ node, t }) {
      // Labels must be reference-stable per locale revision: MarkdownText
      // memoizes its component table on the labels object, so a fresh object
      // every render would rebuild the whole vocabulary (same contract as
      // AssistantMarkdown, which memoizes on [t]).
      const labels = React.useMemo(() => markdownLabels(t), [t]);
      // Same source the built-in PlainUserText reads, so whitespace-policy
      // display data keeps working.
      const text = node.data.display ?? node.data.text;
      // Queue-dock ancestry, re-checked after every render so a node moving
      // between placements follows its container. useLayoutEffect runs
      // pre-paint, so the switch never flashes markdown first.
      const hostRef = React.useRef(null);
      const [inQueueDock, setInQueueDock] = React.useState(false);
      React.useLayoutEffect(() => {
        const el = hostRef.current;
        const inside = el ? !!el.closest('[data-queue-dock]') : false;
        setInQueueDock((prev) => (prev === inside ? prev : inside));
      });
      if (MarkdownText === undefined) {
        // Primitives unavailable at boot: degrade to the plain-text look.
        return h('span', null, text);
      }
      if (inQueueDock) {
        // Compact preview inside the queue dock: plain inherited text, so the
        // dock's single-line ellipsis, 13px dimmed copy and row metrics stay
        // exactly as the built-in renderer left them. No white-space override
        // here — the preview span's own nowrap must keep applying.
        return h('div', { ref: hostRef, style: { display: 'contents' } }, text);
      }
      // Box-less (display:contents) wrapper resetting the bubble's inherited
      // white-space:pre-wrap back to normal — see the layout-parity note at
      // the top of this file. Without it the parser's between-block newline
      // text nodes would render as extra blank lines. The ref stays on the
      // wrapper so the queue gate keeps working in bubble placements too.
      return h(
        'div',
        { ref: hostRef, style: { display: 'contents', whiteSpace: 'normal' } },
        h(MarkdownText, { text, streaming: false, labels }),
      );
    }

    function apply(ctx) {
      ctx.effect(
        () => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }),
        'user-input-markdown: dictionaries',
      );
      // 'conversation.user.text.node' key 'text' at priority 0: the cell draws
      // its lowest-priority live entry, so this shadows the built-in
      // PlainUserText (priority 100) while leaving the 'session' chip entry
      // untouched. Same key + same priority would throw, which is exactly why
      // the priority differs.
      ctx.slots.inject('conversation.user.text.node', () => ctx.slots.register({
        name: 'conversation.user.text.node',
        key: 'text',
        priority: 0,
        locale: NS,
      }, MarkdownUserText));
    }

    module.exports.name = 'user-input-markdown';
    module.exports.inject = ['slots', 'locale'];
    module.exports.apply = apply;
    return module.exports;
  },
});
