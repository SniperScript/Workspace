export interface SyntaxPalette {
  bg: string;
  gutterBg: string;
  gutterFg: string;
  activeLine: string;
  selection: string;
  caret: string;
  keyword: string;
  string: string;
  func: string;
  type: string;
  number: string;
  prop: string;
  comment: string;
  operator: string;
  tag: string;
  variable: string;
}

export interface WorkspaceTheme {
  id: string;
  name: string;
  tagline: string;
  isLight?: boolean;
  swatches: [string, string, string, string];
  vars: {
    '--ws-bg-activity': string;
    '--ws-bg-sidebar': string;
    '--ws-bg-canvas': string;
    '--ws-bg-header': string;
    '--ws-bg-panel': string;
    '--ws-bg-elevated': string;
    '--ws-bg-card': string;
    '--ws-bg-input': string;
    '--ws-bg-hover': string;
    '--ws-bg-statusbar': string;
    '--ws-bubble-me': string;
    '--ws-bubble-me-border': string;
    '--ws-bubble-peer': string;
    '--ws-border': string;
    '--ws-border-strong': string;
    '--ws-text': string;
    '--ws-text-secondary': string;
    '--ws-text-muted': string;
    '--ws-accent': string;
    '--ws-accent-hover': string;
    '--ws-accent-soft': string;
    '--ws-accent-fg': string;
    '--ws-accent-text': string;
  };
  syntax: SyntaxPalette;
}

export const GUI_SCALES = [
  { id: 95, label: '95%', desc: 'Compact' },
  { id: 105, label: '105%', desc: 'Standard' },
  { id: 112, label: '112%', desc: 'Comfortable' },
  { id: 120, label: '120%', desc: 'Large' },
  { id: 128, label: '128%', desc: 'Extra Large' },
];

export const WORKSPACE_THEMES: WorkspaceTheme[] = [
  {
    id: 'antigravity-obsidian',
    name: 'Antigravity Obsidian',
    tagline: 'Deep carbon surfaces with electric violet & emerald accents',
    swatches: ['#090B10', '#121621', '#8B5CF6', '#10B981'],
    vars: {
      '--ws-bg-activity': '#06080C',
      '--ws-bg-sidebar': '#0A0D14',
      '--ws-bg-canvas': '#0D1017',
      '--ws-bg-header': '#0A0D14',
      '--ws-bg-panel': '#0B0E16',
      '--ws-bg-elevated': '#131824',
      '--ws-bg-card': '#111520',
      '--ws-bg-input': '#121723',
      '--ws-bg-hover': 'rgba(255, 255, 255, 0.055)',
      '--ws-bg-statusbar': '#07090E',
      '--ws-bubble-me': '#132620',
      '--ws-bubble-me-border': 'rgba(16, 185, 129, 0.28)',
      '--ws-bubble-peer': '#151A27',
      '--ws-border': 'rgba(255, 255, 255, 0.075)',
      '--ws-border-strong': 'rgba(255, 255, 255, 0.14)',
      '--ws-text': '#F4F6FB',
      '--ws-text-secondary': '#CBD5E1',
      '--ws-text-muted': '#7C889E',
      '--ws-accent': '#7C3AED',
      '--ws-accent-hover': '#8B5CF6',
      '--ws-accent-soft': 'rgba(139, 92, 246, 0.16)',
      '--ws-accent-fg': '#FFFFFF',
      '--ws-accent-text': '#C4B5FD',
    },
    syntax: {
      bg: '#090C12',
      gutterBg: '#070A0F',
      gutterFg: '#525E75',
      activeLine: '#121724',
      selection: '#4C1D9566',
      caret: '#A78BFA',
      keyword: '#C084FC',
      string: '#6EE7B7',
      func: '#60A5FA',
      type: '#FBBF24',
      number: '#FB923C',
      prop: '#93C5FD',
      comment: '#64748B',
      operator: '#F472B6',
      tag: '#F87171',
      variable: '#E2E8F0',
    },
  },
  {
    id: 'vscode-dark-modern',
    name: 'VS Code Dark Modern',
    tagline: 'Authentic Visual Studio Code workbench & Azure blue',
    swatches: ['#181818', '#1F1F1F', '#0078D4', '#4EC9B0'],
    vars: {
      '--ws-bg-activity': '#181818',
      '--ws-bg-sidebar': '#181818',
      '--ws-bg-canvas': '#1F1F1F',
      '--ws-bg-header': '#181818',
      '--ws-bg-panel': '#181818',
      '--ws-bg-elevated': '#252526',
      '--ws-bg-card': '#252526',
      '--ws-bg-input': '#2A2D2E',
      '--ws-bg-hover': 'rgba(255, 255, 255, 0.06)',
      '--ws-bg-statusbar': '#0078D4',
      '--ws-bubble-me': '#10304A',
      '--ws-bubble-me-border': 'rgba(0, 120, 212, 0.45)',
      '--ws-bubble-peer': '#262629',
      '--ws-border': '#2B2B2B',
      '--ws-border-strong': '#3C3C3C',
      '--ws-text': '#CCCCCC',
      '--ws-text-secondary': '#E2E2E2',
      '--ws-text-muted': '#8B949E',
      '--ws-accent': '#0078D4',
      '--ws-accent-hover': '#1A8AD4',
      '--ws-accent-soft': 'rgba(0, 120, 212, 0.20)',
      '--ws-accent-fg': '#FFFFFF',
      '--ws-accent-text': '#6CB6FF',
    },
    syntax: {
      bg: '#1F1F1F',
      gutterBg: '#181818',
      gutterFg: '#6E7681',
      activeLine: '#282828',
      selection: '#264F7888',
      caret: '#AEAFAD',
      keyword: '#569CD6',
      string: '#CE9178',
      func: '#DCDCAA',
      type: '#4EC9B0',
      number: '#B5CEA8',
      prop: '#9CDCFE',
      comment: '#6A9955',
      operator: '#C586C0',
      tag: '#569CD6',
      variable: '#D4D4D4',
    },
  },
  {
    id: 'tokyo-night-storm',
    name: 'Tokyo Night Storm',
    tagline: 'Midnight indigo glass with neon periwinkle & lavender',
    swatches: ['#16161E', '#1A1B26', '#7AA2F7', '#BB9AF7'],
    vars: {
      '--ws-bg-activity': '#13141C',
      '--ws-bg-sidebar': '#16161E',
      '--ws-bg-canvas': '#1A1B26',
      '--ws-bg-header': '#16161E',
      '--ws-bg-panel': '#16161E',
      '--ws-bg-elevated': '#24283B',
      '--ws-bg-card': '#1F2335',
      '--ws-bg-input': '#222638',
      '--ws-bg-hover': 'rgba(122, 162, 247, 0.08)',
      '--ws-bg-statusbar': '#13141C',
      '--ws-bubble-me': '#1E2A45',
      '--ws-bubble-me-border': 'rgba(122, 162, 247, 0.35)',
      '--ws-bubble-peer': '#23273A',
      '--ws-border': '#292E42',
      '--ws-border-strong': '#3B4261',
      '--ws-text': '#C0CAF5',
      '--ws-text-secondary': '#A9B1D6',
      '--ws-text-muted': '#737AA2',
      '--ws-accent': '#3D59A1',
      '--ws-accent-hover': '#7AA2F7',
      '--ws-accent-soft': 'rgba(122, 162, 247, 0.16)',
      '--ws-accent-fg': '#FFFFFF',
      '--ws-accent-text': '#7AA2F7',
    },
    syntax: {
      bg: '#1A1B26',
      gutterBg: '#16161E',
      gutterFg: '#565F89',
      activeLine: '#24283B',
      selection: '#33467C88',
      caret: '#7AA2F7',
      keyword: '#BB9AF7',
      string: '#9ECE6A',
      func: '#7AA2F7',
      type: '#2AC3DE',
      number: '#FF9E64',
      prop: '#73DACA',
      comment: '#565F89',
      operator: '#89DDFF',
      tag: '#F7768E',
      variable: '#C0CAF5',
    },
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    tagline: 'Soothing warm espresso tones with pastel mauve & peach',
    swatches: ['#11111B', '#1E1E2E', '#CBA6F7', '#A6E3A1'],
    vars: {
      '--ws-bg-activity': '#11111B',
      '--ws-bg-sidebar': '#181825',
      '--ws-bg-canvas': '#1E1E2E',
      '--ws-bg-header': '#181825',
      '--ws-bg-panel': '#181825',
      '--ws-bg-elevated': '#313244',
      '--ws-bg-card': '#26273A',
      '--ws-bg-input': '#2A2B3D',
      '--ws-bg-hover': 'rgba(203, 166, 247, 0.08)',
      '--ws-bg-statusbar': '#11111B',
      '--ws-bubble-me': '#23322D',
      '--ws-bubble-me-border': 'rgba(166, 227, 161, 0.32)',
      '--ws-bubble-peer': '#292A3C',
      '--ws-border': '#313244',
      '--ws-border-strong': '#45475A',
      '--ws-text': '#CDD6F4',
      '--ws-text-secondary': '#BAC2DE',
      '--ws-text-muted': '#7F849C',
      '--ws-accent': '#8839EF',
      '--ws-accent-hover': '#9D5BF5',
      '--ws-accent-soft': 'rgba(203, 166, 247, 0.16)',
      '--ws-accent-fg': '#FFFFFF',
      '--ws-accent-text': '#CBA6F7',
    },
    syntax: {
      bg: '#1E1E2E',
      gutterBg: '#181825',
      gutterFg: '#6C7086',
      activeLine: '#2A2B3D',
      selection: '#585B7066',
      caret: '#F5E0DC',
      keyword: '#CBA6F7',
      string: '#A6E3A1',
      func: '#89B4FA',
      type: '#F9E2AF',
      number: '#FAB387',
      prop: '#89DCEB',
      comment: '#6C7086',
      operator: '#F5C2E7',
      tag: '#F38BA8',
      variable: '#CDD6F4',
    },
  },
  {
    id: 'github-dark-dimmed',
    name: 'GitHub Dark Dimmed',
    tagline: 'Balanced slate contrast designed for all-day code reading',
    swatches: ['#1C2128', '#22272E', '#2F81F7', '#3FB950'],
    vars: {
      '--ws-bg-activity': '#161B22',
      '--ws-bg-sidebar': '#1C2128',
      '--ws-bg-canvas': '#22272E',
      '--ws-bg-header': '#1C2128',
      '--ws-bg-panel': '#1C2128',
      '--ws-bg-elevated': '#2D333B',
      '--ws-bg-card': '#282E36',
      '--ws-bg-input': '#2B313A',
      '--ws-bg-hover': 'rgba(177, 186, 196, 0.08)',
      '--ws-bg-statusbar': '#161B22',
      '--ws-bubble-me': '#183226',
      '--ws-bubble-me-border': 'rgba(63, 185, 80, 0.35)',
      '--ws-bubble-peer': '#2B313A',
      '--ws-border': '#373E47',
      '--ws-border-strong': '#444C56',
      '--ws-text': '#ADBAC7',
      '--ws-text-secondary': '#CDD9E5',
      '--ws-text-muted': '#768390',
      '--ws-accent': '#2F81F7',
      '--ws-accent-hover': '#418DF8',
      '--ws-accent-soft': 'rgba(47, 129, 247, 0.16)',
      '--ws-accent-fg': '#FFFFFF',
      '--ws-accent-text': '#6CB6FF',
    },
    syntax: {
      bg: '#22272E',
      gutterBg: '#1C2128',
      gutterFg: '#636E7B',
      activeLine: '#2B313A',
      selection: '#316DCA66',
      caret: '#539BF5',
      keyword: '#F47067',
      string: '#96D0FF',
      func: '#DCBDFB',
      type: '#F69D50',
      number: '#6CB6FF',
      prop: '#6CB6FF',
      comment: '#768390',
      operator: '#F47067',
      tag: '#8DDB8C',
      variable: '#ADBAC7',
    },
  },
  {
    id: 'dracula-pro',
    name: 'Dracula Studio',
    tagline: 'Punchy high-contrast dark mode with cyber purple & cyan',
    swatches: ['#191A21', '#282A36', '#BD93F9', '#50FA7B'],
    vars: {
      '--ws-bg-activity': '#191A21',
      '--ws-bg-sidebar': '#21222C',
      '--ws-bg-canvas': '#282A36',
      '--ws-bg-header': '#21222C',
      '--ws-bg-panel': '#21222C',
      '--ws-bg-elevated': '#343746',
      '--ws-bg-card': '#303341',
      '--ws-bg-input': '#343746',
      '--ws-bg-hover': 'rgba(189, 147, 249, 0.10)',
      '--ws-bg-statusbar': '#191A21',
      '--ws-bubble-me': '#223934',
      '--ws-bubble-me-border': 'rgba(80, 250, 123, 0.30)',
      '--ws-bubble-peer': '#343746',
      '--ws-border': '#383A4A',
      '--ws-border-strong': '#4B4E63',
      '--ws-text': '#F8F8F2',
      '--ws-text-secondary': '#E2E2DC',
      '--ws-text-muted': '#8B93B8',
      '--ws-accent': '#9568DF',
      '--ws-accent-hover': '#A97FF0',
      '--ws-accent-soft': 'rgba(189, 147, 249, 0.18)',
      '--ws-accent-fg': '#FFFFFF',
      '--ws-accent-text': '#BD93F9',
    },
    syntax: {
      bg: '#282A36',
      gutterBg: '#21222C',
      gutterFg: '#6272A4',
      activeLine: '#343746',
      selection: '#44475A99',
      caret: '#FF79C6',
      keyword: '#FF79C6',
      string: '#F1FA8C',
      func: '#50FA7B',
      type: '#8BE9FD',
      number: '#BD93F9',
      prop: '#8BE9FD',
      comment: '#6272A4',
      operator: '#FF79C6',
      tag: '#FF79C6',
      variable: '#F8F8F2',
    },
  },
  {
    id: 'rose-pine-moon',
    name: 'Rosé Pine Editorial',
    tagline: 'Pinterest-inspired gallery dusk with rose gold & iris',
    swatches: ['#191724', '#232136', '#EA9A97', '#C4A7E7'],
    vars: {
      '--ws-bg-activity': '#191724',
      '--ws-bg-sidebar': '#1F1D2E',
      '--ws-bg-canvas': '#232136',
      '--ws-bg-header': '#1F1D2E',
      '--ws-bg-panel': '#1F1D2E',
      '--ws-bg-elevated': '#2A273F',
      '--ws-bg-card': '#2A273F',
      '--ws-bg-input': '#312E48',
      '--ws-bg-hover': 'rgba(234, 154, 151, 0.09)',
      '--ws-bg-statusbar': '#191724',
      '--ws-bubble-me': '#35283B',
      '--ws-bubble-me-border': 'rgba(234, 154, 151, 0.35)',
      '--ws-bubble-peer': '#2D2A44',
      '--ws-border': '#393552',
      '--ws-border-strong': '#4C476B',
      '--ws-text': '#E0DEF4',
      '--ws-text-secondary': '#C9C6E3',
      '--ws-text-muted': '#908CAA',
      '--ws-accent': '#D7827E',
      '--ws-accent-hover': '#EA9A97',
      '--ws-accent-soft': 'rgba(234, 154, 151, 0.17)',
      '--ws-accent-fg': '#191724',
      '--ws-accent-text': '#EA9A97',
    },
    syntax: {
      bg: '#232136',
      gutterBg: '#1F1D2E',
      gutterFg: '#6E6A86',
      activeLine: '#2A283E',
      selection: '#44415A88',
      caret: '#EA9A97',
      keyword: '#3E8FB0',
      string: '#F6C177',
      func: '#EA9A97',
      type: '#9CCFD8',
      number: '#C4A7E7',
      prop: '#9CCFD8',
      comment: '#6E6A86',
      operator: '#908CAA',
      tag: '#EB6F92',
      variable: '#E0DEF4',
    },
  },
  {
    id: 'pinterest-alabaster',
    name: 'Pinterest Daylight',
    tagline: 'Clean tactile ivory cards with signature crimson accents',
    isLight: true,
    swatches: ['#F4F3EF', '#FFFFFF', '#E60023', '#111827'],
    vars: {
      '--ws-bg-activity': '#ECEAE4',
      '--ws-bg-sidebar': '#F5F4F0',
      '--ws-bg-canvas': '#FAF9F6',
      '--ws-bg-header': '#FFFFFF',
      '--ws-bg-panel': '#F5F4F0',
      '--ws-bg-elevated': '#FFFFFF',
      '--ws-bg-card': '#FFFFFF',
      '--ws-bg-input': '#FFFFFF',
      '--ws-bg-hover': 'rgba(17, 24, 39, 0.055)',
      '--ws-bg-statusbar': '#111827',
      '--ws-bubble-me': '#FDE8EC',
      '--ws-bubble-me-border': 'rgba(230, 0, 35, 0.22)',
      '--ws-bubble-peer': '#FFFFFF',
      '--ws-border': 'rgba(17, 24, 39, 0.09)',
      '--ws-border-strong': 'rgba(17, 24, 39, 0.17)',
      '--ws-text': '#111827',
      '--ws-text-secondary': '#374151',
      '--ws-text-muted': '#6B7280',
      '--ws-accent': '#E60023',
      '--ws-accent-hover': '#CC001F',
      '--ws-accent-soft': 'rgba(230, 0, 35, 0.11)',
      '--ws-accent-fg': '#FFFFFF',
      '--ws-accent-text': '#D00020',
    },
    syntax: {
      bg: '#FFFFFF',
      gutterBg: '#F5F4F0',
      gutterFg: '#9CA3AF',
      activeLine: '#F3F4F6',
      selection: '#DBEAFE',
      caret: '#E60023',
      keyword: '#D73A49',
      string: '#032F62',
      func: '#6F42C1',
      type: '#005CC5',
      number: '#005CC5',
      prop: '#22863A',
      comment: '#6A737D',
      operator: '#D73A49',
      tag: '#22863A',
      variable: '#24292E',
    },
  },
];

export function getThemeById(id: string): WorkspaceTheme {
  return WORKSPACE_THEMES.find((t) => t.id === id) || WORKSPACE_THEMES[0];
}

export function applyThemeToDocument(theme: WorkspaceTheme, scalePct: number): void {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(theme.vars)) {
    root.style.setProperty(k, v);
  }
  // Base 16px * scalePct% — Tailwind rem units scale everything smoothly together!
  const px = Math.round((16 * scalePct) / 100 * 10) / 10;
  root.style.fontSize = `${px}px`;
  if (theme.isLight) {
    root.classList.remove('dark');
    root.classList.add('light');
  } else {
    root.classList.remove('light');
    root.classList.add('dark');
  }
}
