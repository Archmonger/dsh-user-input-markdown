// dsh-user-input-markdown — host half.
//
// The plugin is client-only: it shadows the built-in plain-text renderer for
// submitted user chat bubbles with DSH's native markdown renderer
// (MarkdownText). Nothing registers on the host side; this entry point exists
// so the package's main resolves as a normal DSH plugin.
export function apply() {}