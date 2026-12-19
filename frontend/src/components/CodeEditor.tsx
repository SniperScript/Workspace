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

function detectLanguageExtension(filePath: string): Extension[] {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.tsx')) return [javascript({ jsx: true, typescript: true })];
  if (lower.endsWith('.ts') || lower.endsWith('.mts') || lower.endsWith('.cts'))
    return [javascript({ typescript: true })];
  if (lower.endsWith('.jsx')) return [javascript({ jsx: true })];
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs'))
    return [javascript()];
  if (lower.endsWith('.py') || lower.endsWith('.pyi')) return [python()];
  if (lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('.xml') || lower.endsWith('.svg'))
    return [html()];
  if (lower.endsWith('.css') || lower.endsWith('.scss')) return [css()];
  if (lower.endsWith('.json') || lower.endsWith('.jsonc')) return [json()];
  if (lower.endsWith('.md') || lower.endsWith('.mdx')) return [markdown()];
  if (lower.endsWith('.rs')) return [rust()];
  if (
    lower.endsWith('.cpp') ||
    lower.endsWith('.cc') ||
    lower.endsWith('.cxx') ||
    lower.endsWith('.c') ||
    lower.endsWith('.h') ||
    lower.endsWith('.hpp')
  )
    return [cpp()];
  if (lower.endsWith('.java')) return [java()];
  if (lower.endsWith('.sql')) return [sql()];
  return [];
}

export function detectLanguageLabel(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    ts: 'TypeScript',
    tsx: 'TypeScript React',
    js: 'JavaScript',
    jsx: 'JavaScript React',
    py: 'Python',
    rs: 'Rust',
    c: 'C',
    cpp: 'C++',
    h: 'C/C++ Header',
    java: 'Java',
    html: 'HTML',
    css: 'CSS',
    json: 'JSON',
    md: 'Markdown',
    sql: 'SQL',
    sh: 'Shell',
    yml: 'YAML',
    yaml: 'YAML',
  };
  return map[ext] || (ext ? ext.toUpperCase() : 'Plain Text');
}

function buildEditorTheme(settings: EditorSettings): Extension[] {
  const palettes = {
    obsidian: {
      bg: '#040507',
      gutterBg: '#06080B',
      gutterFg: '#52525b',
      activeLine: '#0d1018',
      selection: '#312e8166',
      caret: '#a78bfa',
      keyword: '#c084fc', // vibrant violet
      string: '#6ee7b7', // crisp emerald
      func: '#60a5fa', // bright sky blue
      type: '#fbbf24', // warm amber
      number: '#fb923c', // vivid orange
      prop: '#93c5fd', // soft blue
      comment: '#64748b', // cool slate
      operator: '#f472b6', // pink
      tag: '#f87171', // coral red
      variable: '#e4e4e7',
    },
    tokyo: {
      bg: '#0a0d16',
      gutterBg: '#080b12',
      gutterFg: '#565f89',
      activeLine: '#151929',
      selection: '#33467c77',
      caret: '#7aa2f7',
      keyword: '#bb9af7',
      string: '#9ece6a',
      func: '#7aa2f7',
      type: '#2ac3de',
      number: '#ff9e64',
      prop: '#73daca',
      comment: '#565f89',
      operator: '#89ddff',
      tag: '#f7768e',
      variable: '#c0caf5',
    },
    emerald: {
      bg: '#040807',
      gutterBg: '#060c0a',
      gutterFg: '#4b635b',
      activeLine: '#0b1714',
      selection: '#065f4670',
      caret: '#34d399',
      keyword: '#34d399',
      string: '#fde047',
      func: '#38bdf8',
      type: '#a78bfa',
      number: '#fb7185',
      prop: '#67e8f9',
      comment: '#527067',
      operator: '#2dd4bf',
      tag: '#fb923c',
      variable: '#e2e8f0',
    },
  };

  const p = palettes[settings.theme] || palettes.obsidian;

  const baseTheme = EditorView.theme(
    {
      '&': {
        backgroundColor: p.bg,
        color: p.variable,
        fontSize: `${settings.fontSize}px`,
        height: '100%',
        fontFamily:
          'ui-monospace, SFMono-Regular, "JetBrains Mono", "Fira Code", Menlo, Monaco, Consolas, monospace',
      },
      '.cm-scroller': {
        overflow: 'auto',
        lineHeight: '1.6',
      },
      '.cm-content': {
        caretColor: p.caret,
        padding: '12px 0',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: p.caret,
        borderLeftWidth: '2px',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: p.selection,
      },
      '.cm-activeLine': {
        backgroundColor: p.activeLine,
      },
      '.cm-gutters': {
        backgroundColor: p.gutterBg,
        color: p.gutterFg,
        borderRight: '1px solid rgba(255,255,255,0.06)',
        paddingRight: '6px',
      },
      '.cm-activeLineGutter': {
        backgroundColor: p.activeLine,
        color: '#e4e4e7',
      },
      '.cm-foldPlaceholder': {
        backgroundColor: '#1e1b4b',
        border: '1px solid #4c1d95',
        color: '#c4b5fd',
      },
      '.cm-panels': {
        backgroundColor: '#0c0e14',
        color: '#e4e4e7',
        borderTop: '1px solid rgba(255,255,255,0.08)',
      },
      '.cm-searchMatch': {
        backgroundColor: '#eab30833',
        outline: '1px solid #eab30888',
      },
    },
    { dark: true },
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
    { tag: [t.heading, t.strong], color: '#ffffff', fontWeight: '700' },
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

export const CodeEditor: React.FC<CodeEditorProps> = ({
  filePath,
  value,
  settings,
  onChange,
  onSave,
}) => {
  const extensions = useMemo(() => {
    const list: Extension[] = [
      ...buildEditorTheme(settings),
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
  }, [filePath, settings, onSave]);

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
        highlightActiveLineGutter: true,
        highlightActiveLine: true,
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
