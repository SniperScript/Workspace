import React, { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { rust } from '@codemirror/lang-rust';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { sql } from '@codemirror/lang-sql';
import type { Extension } from '@codemirror/state';
import type { EditorSettings } from '../types';
import type { SyntaxPalette } from '../themes';
import { useWorkspaceTheme } from '../themeContext';

function detectLanguageExtension(filePath: string): Extension[] {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.tsx')) return [javascript({ jsx: true, typescript: true })];
  if (/\.(ts|mts|cts)$/.test(lower)) return [javascript({ typescript: true })];
  if (lower.endsWith('.jsx')) return [javascript({ jsx: true })];
  if (/\.(js|mjs|cjs)$/.test(lower)) return [javascript()];
  if (/\.pyi?$/.test(lower)) return [python()];
  if (/\.(html?|xml|svg|vue)$/.test(lower)) return [html()];
  if (/\.(css|scss)$/.test(lower)) return [css()];
  if (/\.jsonc?$/.test(lower)) return [json()];
  if (/\.mdx?$/.test(lower)) return [markdown()];
  if (lower.endsWith('.rs')) return [rust()];
  if (/\.(cpp|cc|cxx|c|h|hpp)$/.test(lower)) return [cpp()];
  if (lower.endsWith('.java')) return [java()];
  if (lower.endsWith('.sql')) return [sql()];
  return [];
}

export function detectLanguageLabel(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    ts: 'TypeScript', tsx: 'TypeScript React', js: 'JavaScript', jsx: 'JavaScript React',
    py: 'Python', rs: 'Rust', c: 'C', cpp: 'C++', h: 'C/C++ Header', java: 'Java',
    html: 'HTML', css: 'CSS', json: 'JSON', md: 'Markdown', sql: 'SQL', sh: 'Shell',
    yml: 'YAML', yaml: 'YAML',
  };
  return map[ext] || (ext ? ext.toUpperCase() : 'Plain Text');
}

const FONT_STACKS: Record<string, string> = {
  jetbrains: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fira: '"Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  cascadia: '"Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  system: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
};

function buildEditorTheme(
  settings: EditorSettings,
  p: SyntaxPalette,
  isLight: boolean,
  scale: number,
  fontKey = 'jetbrains',
  highlightLine = true,
): Extension[] {
  const fontPx = Math.round(settings.fontSize * (scale / 100) * 10) / 10;
  const baseTheme = EditorView.theme(
    {
      '&': {
        backgroundColor: p.bg,
        color: p.variable,
        fontSize: `${fontPx}px`,
        height: '100%',
        fontFamily: FONT_STACKS[fontKey] || FONT_STACKS.jetbrains,
      },
      '.cm-scroller': { overflow: 'auto', lineHeight: '1.65' },
      '.cm-content': { caretColor: p.cursor, padding: '14px 0' },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: p.cursor, borderLeftWidth: '2px' },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: p.selection,
      },
      '.cm-activeLine': { backgroundColor: highlightLine ? p.activeLine : 'transparent' },
      '.cm-gutters': {
        backgroundColor: p.gutterBg,
        color: p.gutterFg,
        borderRight: '1px solid var(--ws-border)',
        paddingRight: '6px',
      },
      '.cm-activeLineGutter': { backgroundColor: p.activeLine, color: p.variable },
      '.cm-foldPlaceholder': { backgroundColor: p.activeLine, border: `1px solid ${p.gutterFg}`, color: p.keyword },
      '.cm-panels': {
        backgroundColor: 'var(--ws-bg-elevated)',
        color: 'var(--ws-text)',
        borderTop: '1px solid var(--ws-border-strong)',
      },
      '.cm-tooltip, .cm-tooltip-autocomplete': {
        backgroundColor: 'var(--ws-bg-elevated)',
        border: '1px solid var(--ws-border-strong)',
        color: 'var(--ws-text)',
      },
      '.cm-searchMatch': { backgroundColor: '#eab30833', outline: '1px solid #eab30888' },
    },
    { dark: !isLight },
  );

  const highlight = HighlightStyle.define([
    { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.definitionKeyword], color: p.keyword, fontWeight: '500' },
    { tag: [t.string, t.special(t.string), t.regexp], color: p.string },
    { tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName], color: p.func },
    { tag: [t.typeName, t.className, t.namespace, t.macroName], color: p.type },
    { tag: [t.number, t.bool, t.null, t.atom], color: p.number },
    { tag: [t.propertyName, t.attributeName], color: p.prop },
    { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: p.comment, fontStyle: 'italic' },
    { tag: [t.operator, t.punctuation, t.derefOperator], color: p.operator },
    { tag: [t.tagName, t.angleBracket], color: p.tag },
    { tag: [t.variableName, t.self], color: p.variable },
    { tag: [t.heading, t.strong], color: p.func, fontWeight: '700' },
    { tag: [t.link, t.url], color: p.func, textDecoration: 'underline' },
  ]);

  return [baseTheme, syntaxHighlighting(highlight)];
}

interface CodeEditorProps {
  filePath: string;
  value: string;
  settings: EditorSettings;
  onChange: (val: string) => void;
  onSave: () => void;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({ filePath, value, settings, onChange, onSave }) => {
  const { theme, scale, prefs } = useWorkspaceTheme();

  const extensions = useMemo(() => {
    const list: Extension[] = [
      ...buildEditorTheme(
        settings,
        theme.syntax,
        Boolean(theme.isLight),
        scale,
        settings.fontFamily || prefs.editorFontFamily,
        settings.highlightActiveLine ?? prefs.editorHighlightActiveLine,
      ),
      ...detectLanguageExtension(filePath),
      keymap.of([
        {
          key: 'Mod-s',
          preventDefault: true,
          run: () => {
            onSave();
            return true;
          },
        },
      ]),
    ];
    if (settings.wordWrap) list.push(EditorView.lineWrapping);
    return list;
  }, [filePath, settings, onSave, theme, scale, prefs.editorFontFamily, prefs.editorHighlightActiveLine]);

  return (
    <CodeMirror
      value={value}
      height="100%"
      className="h-full min-h-0 flex-1 overflow-hidden"
      theme="none"
      extensions={extensions}
      onChange={onChange}
      basicSetup={{
        lineNumbers: settings.lineNumbers,
        highlightActiveLineGutter: settings.highlightActiveLine ?? prefs.editorHighlightActiveLine,
        highlightActiveLine: settings.highlightActiveLine ?? prefs.editorHighlightActiveLine,
        foldGutter: true,
        bracketMatching: true,
        closeBrackets: true,
        autocompletion: true,
        indentOnInput: true,
        searchKeymap: true,
        tabSize: settings.tabSize,
      }}
    />
  );
};
