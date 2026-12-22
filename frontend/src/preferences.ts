export interface AppPreferences {
  // Appearance
  themeId: string;
  customAccent: string;
  guiScale: number;
  density: 'compact' | 'comfortable' | 'spacious';
  cornerRadius: 'sharp' | 'balanced' | 'soft';
  uiFont: 'sans' | 'editorial' | 'mono';
  sidebarPosition: 'left' | 'right';
  showStatusBar: boolean;
  reduceMotion: boolean;

  // Chat & Messaging
  chatLayout: 'editorial' | 'bubbles';
  sendWithEnter: boolean;
  timestampMode: 'always' | 'relative' | 'hover';
  autoExpandToolSteps: boolean;
  showQuickMentionBar: boolean;
  soundOnAiComplete: boolean;

  // Code Editor & Terminal
  editorFontSize: number;
  editorFontFamily: 'jetbrains' | 'fira' | 'cascadia' | 'system';
  editorTabSize: 2 | 4 | 8;
  editorWordWrap: boolean;
  editorLineNumbers: boolean;
  editorHighlightActiveLine: boolean;
  editorAutoSave: 'off' | 'delay' | 'blur';

  // Workspace & Privacy
  maskHostUrlByDefault: boolean;
  defaultDepartment: string;
}

export const DEFAULT_PREFERENCES: AppPreferences = {
  themeId: 'traditional-clay',
  customAccent: '',
  guiScale: 106,
  density: 'comfortable',
  cornerRadius: 'balanced',
  uiFont: 'sans',
  sidebarPosition: 'left',
  showStatusBar: true,
  reduceMotion: false,

  chatLayout: 'bubbles',
  sendWithEnter: true,
  timestampMode: 'always',
  autoExpandToolSteps: false,
  showQuickMentionBar: true,
  soundOnAiComplete: true,

  editorFontSize: 13,
  editorFontFamily: 'jetbrains',
  editorTabSize: 2,
  editorWordWrap: false,
  editorLineNumbers: true,
  editorHighlightActiveLine: true,
  editorAutoSave: 'off',

  maskHostUrlByDefault: true,
  defaultDepartment: 'Engineering',
};

export type KeybindActionId =
  | 'commandPalette'
  | 'openSettings'
  | 'openKeybinds'
  | 'openThemes'
  | 'goDashboard'
  | 'toggleSidebar'
  | 'toggleCode'
  | 'toggleTerminal'
  | 'toggleChanges'
  | 'toggleInvite'
  | 'toggleFullscreenCode'
  | 'newChannel'
  | 'joinChannel'
  | 'focusComposer';

export interface KeybindDescriptor {
  id: KeybindActionId;
  label: string;
  category: 'Workbench' | 'Navigation' | 'Editor & Terminal' | 'Rooms';
  defaultCombo: string;
}

export const KEYBIND_DEFINITIONS: KeybindDescriptor[] = [
  { id: 'commandPalette', label: 'Show All Commands (Command Palette)', category: 'Workbench', defaultCombo: 'Ctrl+K' },
  { id: 'openSettings', label: 'Open Preferences', category: 'Workbench', defaultCombo: 'Ctrl+,' },
  { id: 'openKeybinds', label: 'Open Keyboard Shortcuts', category: 'Workbench', defaultCombo: 'Ctrl+Shift+K' },
  { id: 'openThemes', label: 'Open Color Scheme Picker', category: 'Workbench', defaultCombo: 'Ctrl+Shift+T' },
  { id: 'goDashboard', label: 'Switch to Workspace Overview', category: 'Navigation', defaultCombo: 'Ctrl+Shift+D' },
  { id: 'toggleSidebar', label: 'Toggle Rooms Sidebar', category: 'Navigation', defaultCombo: 'Ctrl+B' },
  { id: 'focusComposer', label: 'Focus Chat Message Input', category: 'Navigation', defaultCombo: 'Ctrl+/' },
  { id: 'toggleCode', label: 'Toggle Code Editor Split', category: 'Editor & Terminal', defaultCombo: 'Ctrl+E' },
  { id: 'toggleTerminal', label: 'Toggle Integrated Terminal', category: 'Editor & Terminal', defaultCombo: 'Ctrl+J' },
  { id: 'toggleChanges', label: 'Open Source Control & Diffs', category: 'Editor & Terminal', defaultCombo: 'Ctrl+Shift+G' },
  { id: 'toggleFullscreenCode', label: 'Toggle Full-Screen Code Editor', category: 'Editor & Terminal', defaultCombo: 'Alt+Z' },
  { id: 'toggleInvite', label: 'Open Multiplayer & Tunnel Panel', category: 'Rooms', defaultCombo: 'Ctrl+Shift+I' },
  { id: 'newChannel', label: 'Create New Room', category: 'Rooms', defaultCombo: 'Ctrl+N' },
  { id: 'joinChannel', label: 'Join Teammate Room', category: 'Rooms', defaultCombo: 'Ctrl+Shift+O' },
];

export type KeybindMap = Record<KeybindActionId, string>;

export const DEFAULT_KEYBINDS: KeybindMap = KEYBIND_DEFINITIONS.reduce((acc, item) => {
  acc[item.id] = item.defaultCombo;
  return acc;
}, {} as KeybindMap);

const PREFS_STORAGE_KEY = 'workspace_preferences_v2';
const KEYBINDS_STORAGE_KEY = 'workspace_keybinds_v2';

export function loadPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: AppPreferences): void {
  localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
}

export function loadKeybinds(): KeybindMap {
  try {
    const raw = localStorage.getItem(KEYBINDS_STORAGE_KEY);
    if (!raw) return DEFAULT_KEYBINDS;
    return { ...DEFAULT_KEYBINDS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_KEYBINDS;
  }
}

export function saveKeybinds(binds: KeybindMap): void {
  localStorage.setItem(KEYBINDS_STORAGE_KEY, JSON.stringify(binds));
}

export function keyboardEventToCombo(e: KeyboardEvent | React.KeyboardEvent): string | null {
  const ignore = ['Control', 'Shift', 'Alt', 'Meta'];
  if (ignore.includes(e.key)) return null;

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let keyName = e.key;
  if (keyName === ' ') keyName = 'Space';
  else if (keyName.length === 1) keyName = keyName.toUpperCase();

  // Require at least one modifier unless it's an F-key
  if (parts.length === 0 && !/^F\d{1,2}$/.test(keyName)) return null;

  parts.push(keyName);
  return parts.join('+');
}

export function matchesKeybind(e: KeyboardEvent, combo: string): boolean {
  if (!combo) return false;
  const actual = keyboardEventToCombo(e);
  return actual !== null && actual.toLowerCase() === combo.toLowerCase();
}

export function playSubtleCompletionTone(): void {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.09); // A5
    gain.gain.setValueAtTime(0.035, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
  } catch {
    // ignore audio restrictions
  }
}
