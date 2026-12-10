// Smoke tests for dsh-user-input-markdown.
//
// The client half is a plain script that calls window.__ModuleLoader__.load()
// with a factory. These tests load that script into a Node vm with a stub
// module loader, run the factory against stubbed `react` and
// `@deepseek-ai/dsh-client-ui-primitives/client`, and assert:
// - the package.json contract DSH's loader relies on (exports, inject list),
// - the client factory's exports (name / inject / apply),
// - the dictionaries registered for all eight languages,
// - the slot entry: key 'text' at priority 0 on 'conversation.user.text.node'
//   (lowest priority renders, so it shadows the built-in PlainUserText @100),
// - the component wraps MarkdownText in a box-less white-space:normal wrapper
//   (layout parity with the assistant area) and renders
//   node.data.display ?? node.data.text with reference-stable labels and
//   streaming: false,
// - the queue gate: nodes mounted under [data-queue-dock] (the session queue
//   dock's compact previews) degrade to plain inherited text instead of
//   markdown, and flip back when moved out of the dock,
// - graceful degradation when the primitives module is unavailable.
//
// Run with: node test/smoke.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const LANGS = ['zh', 'en', 'ja', 'es', 'fr', 'de', 'ru', 'pt'];
const DICT_KEYS = [
  'copy',
  'copied',
  'codeBlock.title',
  'codeBlock.wrap',
  'codeBlock.unwrap',
  'markdown.footnotes',
];

// --- package.json contract ---
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
assert.equal(pkg.name, 'dsh-user-input-markdown');
assert.equal(pkg.type, 'module');
assert.equal(pkg.main, 'index.js');
assert.equal(pkg.exports['.'], './index.js');
assert.equal(pkg.exports['./client'], './client.js');
assert.equal(pkg.dsh.client.platform, 'web');
assert.ok(
  pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-primitives'),
  'must declare the primitives boot dependency',
);
assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-locale'));

// --- host half is a no-op apply ---
const indexSrc = readFileSync(join(root, 'index.js'), 'utf8');
assert.match(indexSrc, /export function apply\(\)/);

// --- load the client script into a vm with a stub module loader ---
const captured = [];
const sandbox = {
  window: {
    __ModuleLoader__: {
      load: (config) => captured.push(config),
    },
  },
};
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(root, 'client.js'), 'utf8'), sandbox);
assert.equal(captured.length, 1, 'client.js must call __ModuleLoader__.load once');
const config = captured[0];
assert.equal(config.id, 'dsh-user-input-markdown');
assert.equal(typeof config.factory, 'function');

// --- stubs ---
// Minimal hook runner: a render scope per component invocation batch so the
// queue-gate scenario can mount, run the layout effect against a fake DOM
// ancestor, and re-render from the recorded state.
let scope = null;
function resetScope() {
  scope = { idx: 0, refs: [], states: [], effects: [] };
}
resetScope();
function resetEffects() {
  scope.effects = [];
}
const reactStub = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  useMemo: (fn) => fn(),
  useRef: (init) => {
    const i = scope.idx++;
    if (!(i in scope.refs)) scope.refs[i] = { current: init };
    return scope.refs[i];
  },
  useState: (init) => {
    const i = scope.idx++;
    if (!(i in scope.states)) scope.states[i] = init;
    return [
      scope.states[i],
      (update) => {
        scope.states[i] = typeof update === 'function' ? update(scope.states[i]) : update;
      },
    ];
  },
  useLayoutEffect: (fn) => {
    scope.effects.push(fn);
  },
};
function MarkdownTextStub() {}
const primitivesStub = { MarkdownText: MarkdownTextStub };

/** Run the factory with a stubbed require. */
function runFactory({ primitives = primitivesStub, subpathThrows = false, rootThrows = false } = {}) {
  const require = (spec) => {
    if (spec === 'react') return reactStub;
    if (spec === '@deepseek-ai/dsh-client-ui-primitives/client') {
      if (subpathThrows) throw new Error(`Cannot find module '${spec}'`);
      return primitives;
    }
    if (spec === '@deepseek-ai/dsh-client-ui-primitives') {
      if (rootThrows) throw new Error(`Cannot find module '${spec}'`);
      return primitives;
    }
    throw new Error(`unexpected require: ${spec}`);
  };
  return config.factory(require);
}

/** Stub cordis context capturing registrations. */
function makeCtx() {
  const registrations = { locale: [], slots: [], effects: [] };
  return {
    registrations,
    ctx: {
      effect: (fn, label) => {
        registrations.effects.push(label);
        fn();
        return () => {};
      },
      locale: {
        register: (ns, dictionaries) => {
          registrations.locale.push({ ns, dictionaries });
          return () => {};
        },
      },
      slots: {
        inject: (seat, fn) => fn(),
        register: (options, component) => {
          registrations.slots.push({ options, component });
          return () => {};
        },
      },
    },
  };
}

// --- factory exports ---
const exportsObj = runFactory();
assert.equal(exportsObj.name, 'user-input-markdown');
// vm-sandbox arrays cross realms, so compare contents, not identity
assert.equal(Array.from(exportsObj.inject).join(','), 'slots,locale');
assert.equal(typeof exportsObj.apply, 'function');

// --- apply: dictionaries + slot entry ---
const { registrations, ctx } = makeCtx();
exportsObj.apply(ctx);

assert.equal(registrations.locale.length, 1);
const { ns, dictionaries } = registrations.locale[0];
assert.equal(ns, 'userInputMarkdown');
for (const lang of LANGS) {
  const dict = dictionaries[lang];
  assert.ok(dict, `missing dictionary for ${lang}`);
  for (const key of DICT_KEYS) {
    assert.equal(typeof dict[key], 'string', `${lang}.${key} must be a string`);
    assert.ok(dict[key].length > 0, `${lang}.${key} must be non-empty`);
  }
}

assert.equal(registrations.slots.length, 1);
const { options, component } = registrations.slots[0];
assert.equal(options.name, 'conversation.user.text.node');
assert.equal(options.key, 'text');
assert.equal(options.priority, 0, 'priority 0 shadows the built-in PlainUserText @100');
assert.equal(options.locale, 'userInputMarkdown');
assert.equal(typeof component, 'function');
assert.ok(registrations.effects.includes('user-input-markdown: dictionaries'));

// --- component: renders MarkdownText from the right text source ---
const t = (key) => `t:${key}`;
const element = component({ node: { data: { text: '**bold**' } }, t });
assert.equal(element.type, 'div');
assert.equal(element.props.style.display, 'contents');
assert.equal(element.props.style.whiteSpace, 'normal');
const markdownElement = Array.from(element.children)[0];
assert.equal(markdownElement.type, MarkdownTextStub);
assert.equal(markdownElement.props.text, '**bold**');
assert.equal(markdownElement.props.streaming, false);
assert.equal(markdownElement.props.labels.code.copyLabel, 't:copy');
assert.equal(markdownElement.props.labels.code.copiedLabel, 't:copied');
assert.equal(markdownElement.props.labels.code.toolbarLabels.codeLabel, 't:codeBlock.title');
assert.equal(markdownElement.props.labels.code.toolbarLabels.wrapLabel, 't:codeBlock.wrap');
assert.equal(markdownElement.props.labels.code.toolbarLabels.unwrapLabel, 't:codeBlock.unwrap');
assert.equal(markdownElement.props.labels.footnotes, 't:markdown.footnotes');

// whitespace-policy display wins over raw text, exactly like PlainUserText
const displayElement = component(
  { node: { data: { text: 'raw', display: 'shown' } }, t },
);
assert.equal(Array.from(displayElement.children)[0].props.text, 'shown');

// --- queue gate: dock previews stay plain text, bubbles keep markdown ---
const node = { data: { text: '**bold**' } };

// 1. Mount outside the dock: layout effect confirms plain ancestry absence.
resetScope();
const bubbleElement = component({ node, t });
assert.equal(bubbleElement.type, 'div');
assert.equal(bubbleElement.props.style.whiteSpace, 'normal');
assert.equal(Array.from(bubbleElement.children)[0].type, MarkdownTextStub);
scope.refs[0].current = {
  closest: (selector) => (selector === '[data-queue-dock]' ? null : null),
};
scope.effects.forEach((fn) => fn());
resetEffects();

// 2. Mount inside the queue dock: after the pre-paint layout effect flips the
//    state, the same node renders as plain inherited text (no white-space
//    override, no MarkdownText) so the dock keeps its compact single-line
//    ellipsised preview and stable row metrics.
resetScope();
component({ node, t });
scope.refs[0].current = {
  closest: (selector) => (selector === '[data-queue-dock]' ? { fake: true } : null),
};
scope.effects.forEach((fn) => fn());
assert.equal(scope.states[1], true, 'queue ancestry must flip the gate state');
resetEffects();
scope.idx = 0;
const dockElement = component({ node, t });
assert.equal(dockElement.type, 'div');
assert.equal(dockElement.props.style.display, 'contents');
assert.equal(dockElement.props.style.whiteSpace, undefined, 'dock preview must inherit the preview span nowrap');
assert.equal(Array.from(dockElement.children).join(''), '**bold**', 'dock preview must be plain text');

// 3. Moving back out of the dock restores markdown on the next layout pass.
scope.refs[0].current = { closest: () => null };
scope.effects.forEach((fn) => fn());
assert.equal(scope.states[1], false, 'leaving the dock must clear the gate state');
resetEffects();
scope.idx = 0;
const backElement = component({ node, t });
assert.equal(Array.from(backElement.children)[0].type, MarkdownTextStub);

// --- graceful degradation when primitives are unavailable ---
const degraded = runFactory({ subpathThrows: true, rootThrows: true });
const { registrations: degradedRegs, ctx: degradedCtx } = makeCtx();
degraded.apply(degradedCtx);
const degradedComponent = degradedRegs.slots[0].component;
const spanElement = degradedComponent({ node: { data: { text: 'plain text' } }, t });
assert.equal(spanElement.type, 'span');
assert.equal(Array.from(spanElement.children).join(','), 'plain text');

// subpath throws but root resolves: still renders markdown
const rootFallback = runFactory({ subpathThrows: true });
const { registrations: rootRegs, ctx: rootCtx } = makeCtx();
rootFallback.apply(rootCtx);
const rootElement = rootRegs.slots[0].component({ node: { data: { text: 'x' } }, t });
assert.equal(Array.from(rootElement.children)[0].type, MarkdownTextStub);

console.log('ok - dsh-user-input-markdown smoke tests passed');
