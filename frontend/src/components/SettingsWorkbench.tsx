import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Code2,
  Keyboard,
  KeyRound,
  Layout,
  MessageSquare,
  Palette,
  RotateCcw,
  Search,
  User,
  Volume2,
  X,
} from 'lucide-react';
import {
  DEFAULT_KEYBINDS,
  DEFAULT_PREFERENCES,
  KEYBIND_DEFINITIONS,
  keyboardEventToCombo,
  playSubtleCompletionTone,
  type AppPreferences,
  type KeybindActionId,
  type KeybindMap,
} from '../preferences';
import { GUI_SCALES, WORKSPACE_THEMES } from '../themes';
import type { SettingsData, UserProfile } from '../types';

export type SettingsTabId =
  | 'themes'
  | 'appearance'
  | 'chat'
  | 'editor'
  | 'keybinds'
  | 'providers'
  | 'profile';

interface SettingsWorkbenchProps {
  initialTab?: SettingsTabId;
  user: UserProfile;
  prefs: AppPreferences;
  keybinds: KeybindMap;
  providerSettings: SettingsData | null;
  onUpdatePrefs: (patch: Partial<AppPreferences>) => void;
  onResetPrefs: () => void;
  onUpdateKeybind: (id: KeybindActionId, combo: string) => void;
  onResetKeybinds: () => void;
  onSaveProviders: (payload: {
    geminiApiKey?: string;
    chatgptApiKey?: string;
    claudeApiKey?: string;
    deepseekApiKey?: string;
    ollamaUrl?: string;
    openaiBaseUrl?: string;
    openaiApiKey?: string;
    openaiModel?: string;
  }) => Promise<void>;
  onUpdateUserName: (newName: string) => Promise<void>;
  onClose: () => void;
}

const SettingRow: React.FC<{
  title: string;
  desc: string;
  settingKey?: string;
  children: React.ReactNode;
}> = ({ title, desc, settingKey, children }) => (
  <div className="flex flex-col justify-between gap-3 border-b border-[var(--ws-border)] py-4 sm:flex-row sm:items-center">
    <div className="max-w-lg space-y-0.5">
      <div className="flex items-center gap-2 text-sm font-medium text-[var(--ws-text)]">
        <span>{title}</span>
        {settingKey && (
          <code className="font-mono text-[11px] text-[var(--ws-text-muted)]">{settingKey}</code>
        )}
      </div>
      <p className="text-xs leading-relaxed text-[var(--ws-text-muted)]">{desc}</p>
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 items-center rounded-full border transition ${
      checked
        ? 'border-[var(--ws-accent)] bg-[var(--ws-accent)]'
        : 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-input)]'
    }`}
  >
    <span
      className={`inline-block h-4 w-4 transform rounded-full transition ${
        checked
          ? 'translate-x-5 bg-[var(--ws-accent-fg)]'
          : 'translate-x-1 bg-[var(--ws-text-muted)]'
      }`}
    />
  </button>
);

export const SettingsWorkbench: React.FC<SettingsWorkbenchProps> = ({
  initialTab = 'themes',
  user,
  prefs,
  keybinds,
  providerSettings,
  onUpdatePrefs,
  onResetPrefs,
  onUpdateKeybind,
  onResetKeybinds,
  onSaveProviders,
  onUpdateUserName,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTabId>(initialTab);
  const [query, setQuery] = useState('');
  const [themeFilter, setThemeFilter] = useState<'all' | 'dark' | 'light'>('all');
  const [recordingId, setRecordingId] = useState<KeybindActionId | null>(null);

  // Provider inputs
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [chatgptApiKey, setChatgptApiKey] = useState('');
  const [claudeApiKey, setClaudeApiKey] = useState('');
  const [deepseekApiKey, setDeepseekApiKey] = useState('');
  const [ollamaUrl, setOllamaUrl] = useState(providerSettings?.ollamaUrl || 'http://127.0.0.1:11434');
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState(providerSettings?.openaiBaseUrl || '');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [openaiModel, setOpenaiModel] = useState(providerSettings?.openaiModel || '');
  const [providerSaved, setProviderSaved] = useState(false);

  // Profile name
  const [displayName, setDisplayName] = useState(user.name);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Live Keybind Recorder listener
  useEffect(() => {
    if (!recordingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingId(null);
        return;
      }
      const combo = keyboardEventToCombo(e);
      if (combo) {
        onUpdateKeybind(recordingId, combo);
        setRecordingId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [recordingId, onUpdateKeybind]);

  const navItems: Array<{ id: SettingsTabId; label: string; icon: React.ReactNode; badge?: string }> = [
    { id: 'themes', label: 'Color Schemes', icon: <Palette className="h-4 w-4" />, badge: '14' },
    { id: 'appearance', label: 'Workbench & Layout', icon: <Layout className="h-4 w-4" /> },
    { id: 'chat', label: 'Chat & Threading', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'editor', label: 'Editor & Terminal', icon: <Code2 className="h-4 w-4" /> },
    { id: 'keybinds', label: 'Keyboard Shortcuts', icon: <Keyboard className="h-4 w-4" /> },
    { id: 'providers', label: 'AI Providers & Keys', icon: <KeyRound className="h-4 w-4" /> },
    { id: 'profile', label: 'Profile & Privacy', icon: <User className="h-4 w-4" /> },
  ];

  // Duplicate keybind conflict map
  const comboCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    Object.values(keybinds).forEach((c) => {
      const k = c.toLowerCase();
      counts[k] = (counts[k] || 0) + 1;
    });
    return counts;
  }, [keybinds]);

  const filteredThemes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WORKSPACE_THEMES.filter((t) => {
      if (themeFilter === 'dark' && t.isLight) return false;
      if (themeFilter === 'light' && !t.isLight) return false;
      if (!q) return true;
      return `${t.name} ${t.mood} ${t.tagline} ${t.swatches.join(' ')}`.toLowerCase().includes(q);
    });
  }, [query, themeFilter]);

  const filteredKeybinds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return KEYBIND_DEFINITIONS;
    return KEYBIND_DEFINITIONS.filter((k) =>
      `${k.label} ${k.category} ${keybinds[k.id]}`.toLowerCase().includes(q),
    );
  }, [query, keybinds]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onMouseDown={onClose}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="ws-elevated flex h-[86vh] w-full max-w-5xl flex-col overflow-hidden border shadow-2xl"
      >
        {/* Top VS Code-style Preferences Header + Search */}
        <header className="ws-header flex items-center justify-between gap-4 border-b px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold tracking-tight text-[var(--ws-text)]">
              Preferences
            </span>
            <span className="text-xs text-[var(--ws-text-muted)]">
              workspace.settings.json
            </span>
          </div>

          <div className="ws-input flex max-w-md flex-1 items-center gap-2 border px-3 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ws-text-muted)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter themes, settings, or keybindings..."
              className="w-full bg-transparent text-xs text-[var(--ws-text)] placeholder:text-[var(--ws-text-muted)] focus:outline-none"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            onClick={onClose}
            title="Close (Esc)"
            className="rounded-md p-1.5 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left Category Sidebar */}
          <nav className="ws-sidebar flex w-56 shrink-0 flex-col justify-between border-r p-2.5">
            <div className="space-y-0.5">
              {navItems.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setTab(item.id)}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs font-medium transition ${
                      active
                        ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-text)] font-semibold'
                        : 'text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className={active ? 'text-[var(--ws-accent-text)]' : 'text-[var(--ws-text-muted)]'}>
                        {item.icon}
                      </span>
                      {item.label}
                    </span>
                    {item.badge && (
                      <span className="rounded bg-[var(--ws-bg-hover)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ws-text-muted)]">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[var(--ws-border)] pt-2.5">
              <button
                onClick={onResetPrefs}
                className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Defaults
              </button>
            </div>
          </nav>

          {/* Right Settings Content Pane */}
          <div className="ws-canvas code-scroll flex-1 overflow-y-auto px-7 py-6">
            {/* TAB 1: CURATED COLOR SCHEMES */}
            {tab === 'themes' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--ws-border)] pb-4">
                  <div>
                    <h2 className="ws-heading text-lg font-semibold text-[var(--ws-text)]">
                      Curated Color Schemes
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--ws-text-muted)]">
                      Editorial, grounded palettes crafted for long coding &amp; reading sessions — updates both workbench UI and editor syntax.
                    </p>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-[var(--ws-border)] bg-[var(--ws-bg-input)] p-1 text-xs">
                    {(['all', 'dark', 'light'] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setThemeFilter(f)}
                        className={`rounded-md px-3 py-1 font-medium capitalize transition ${
                          themeFilter === f
                            ? 'bg-[var(--ws-bg-elevated)] text-[var(--ws-text)] shadow-xs'
                            : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
                        }`}
                      >
                        {f === 'light' ? 'Warm Paper & Light' : f}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Editorial 4-Circle Swatch Cards (Honoring the user's palette chart!) */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredThemes.map((t) => {
                    const selected = t.id === prefs.themeId;
                    return (
                      <button
                        key={t.id}
                        onClick={() => onUpdatePrefs({ themeId: t.id })}
                        style={{ backgroundColor: t.vars['--ws-bg-canvas'] }}
                        className={`group relative flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                          selected
                            ? 'border-[var(--ws-accent)] ring-2 ring-[var(--ws-accent)]'
                            : 'border-[var(--ws-border-strong)] hover:border-[var(--ws-text-muted)]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            style={{ color: t.vars['--ws-text-muted'] }}
                            className="font-mono text-[10px] font-semibold tracking-[0.16em] uppercase"
                          >
                            {t.mood}
                          </span>
                          {selected ? (
                            <span
                              style={{
                                backgroundColor: t.vars['--ws-accent'],
                                color: t.vars['--ws-accent-fg'],
                              }}
                              className="flex h-5 w-5 items-center justify-center rounded-full"
                            >
                              <Check className="h-3 w-3" />
                            </span>
                          ) : (
                            <span
                              style={{
                                color: t.vars['--ws-text-muted'],
                                borderColor: t.vars['--ws-border-strong'],
                              }}
                              className="rounded border px-1.5 py-0.5 text-[9.5px]"
                            >
                              {t.isLight ? 'Paper' : 'Dark'}
                            </span>
                          )}
                        </div>

                        {/* Overlapping Editorial 4-Circle Swatches + Hex Codes */}
                        <div className="my-3.5">
                          <div className="flex items-center pl-2">
                            {t.swatches.map((hex) => (
                              <span
                                key={hex}
                                style={{
                                  backgroundColor: hex,
                                  boxShadow: `0 0 0 2px ${t.vars['--ws-bg-canvas']}`,
                                }}
                                className="-ml-2 h-10 w-10 rounded-full shadow-sm transition group-hover:scale-105"
                              />
                            ))}
                          </div>
                          <div
                            style={{ color: t.vars['--ws-text-muted'] }}
                            className="mt-2 flex gap-2 font-mono text-[9.5px] uppercase"
                          >
                            {t.swatches.map((hex) => (
                              <span key={hex}>{hex.slice(1)}</span>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div
                            style={{ color: t.vars['--ws-text'] }}
                            className="text-sm font-semibold"
                          >
                            {t.name}
                          </div>
                          <div
                            style={{ color: t.vars['--ws-text-secondary'] }}
                            className="mt-0.5 text-[11.5px] leading-snug opacity-85"
                          >
                            {t.tagline}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Accent Override */}
                <div className="ws-card flex flex-wrap items-center justify-between gap-4 border p-4">
                  <div>
                    <div className="text-xs font-semibold text-[var(--ws-text)]">
                      Custom Accent Color Override
                    </div>
                    <div className="text-[11.5px] text-[var(--ws-text-muted)]">
                      Keep any theme&apos;s paper or charcoal surface while picking your own primary accent color.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={prefs.customAccent || '#E48257'}
                      onChange={(e) => onUpdatePrefs({ customAccent: e.target.value })}
                      className="h-8 w-10 cursor-pointer rounded border border-[var(--ws-border-strong)] bg-transparent"
                    />
                    <input
                      value={prefs.customAccent}
                      onChange={(e) => onUpdatePrefs({ customAccent: e.target.value })}
                      placeholder="Theme default"
                      className="ws-input w-28 border px-2.5 py-1 font-mono text-xs focus:outline-none"
                    />
                    {prefs.customAccent && (
                      <button
                        onClick={() => onUpdatePrefs({ customAccent: '' })}
                        className="rounded-md border border-[var(--ws-border-strong)] px-2.5 py-1 text-xs text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)]"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: WORKBENCH & APPEARANCE */}
            {tab === 'appearance' && (
              <div>
                <h2 className="ws-heading mb-1 text-lg font-semibold text-[var(--ws-text)]">
                  Workbench &amp; Layout
                </h2>
                <p className="mb-4 text-xs text-[var(--ws-text-muted)]">
                  Fine-tune interface scale, geometry, typography, and panel placement.
                </p>

                <SettingRow
                  title="Interface Scale"
                  settingKey="window.zoomLevel"
                  desc="Scales typography, icons, and panel proportions proportionally across the entire application."
                >
                  <div className="flex flex-wrap gap-1">
                    {GUI_SCALES.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => onUpdatePrefs({ guiScale: s.id })}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                          prefs.guiScale === s.id
                            ? 'ws-accent-btn border-transparent'
                            : 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-input)] text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </SettingRow>

                <SettingRow
                  title="Corner Geometry"
                  settingKey="workbench.cornerStyle"
                  desc="Choose crisp architectural corners or softer card edges."
                >
                  <select
                    value={prefs.cornerRadius}
                    onChange={(e) =>
                      onUpdatePrefs({ cornerRadius: e.target.value as AppPreferences['cornerRadius'] })
                    }
                    className="ws-input border px-3 py-1.5 text-xs focus:outline-none"
                  >
                    <option value="sharp">Sharp Studio (6px)</option>
                    <option value="balanced">Balanced Architectural (10px)</option>
                    <option value="soft">Soft Editorial (16px)</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="UI Typography"
                  settingKey="workbench.fontStyle"
                  desc="Pair clean sans-serif body text with editorial serif headings, or go full technical monospace."
                >
                  <select
                    value={prefs.uiFont}
                    onChange={(e) =>
                      onUpdatePrefs({ uiFont: e.target.value as AppPreferences['uiFont'] })
                    }
                    className="ws-input border px-3 py-1.5 text-xs focus:outline-none"
                  >
                    <option value="sans">Geometric Sans (Inter / System)</option>
                    <option value="editorial">Editorial (Serif Headings + Clean Sans)</option>
                    <option value="mono">Technical Monospace</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="UI Spacing Density"
                  settingKey="workbench.density"
                  desc="Controls padding and vertical rhythm in room lists and message streams."
                >
                  <select
                    value={prefs.density}
                    onChange={(e) =>
                      onUpdatePrefs({ density: e.target.value as AppPreferences['density'] })
                    }
                    className="ws-input border px-3 py-1.5 text-xs focus:outline-none"
                  >
                    <option value="compact">Compact (High information density)</option>
                    <option value="comfortable">Comfortable (Default)</option>
                    <option value="spacious">Spacious (Relaxed reading)</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Sidebar Location"
                  settingKey="workbench.sideBar.location"
                  desc="Place the navigation rail and rooms list on the left or right edge of the window."
                >
                  <div className="flex gap-1">
                    {(['left', 'right'] as const).map((pos) => (
                      <button
                        key={pos}
                        onClick={() => onUpdatePrefs({ sidebarPosition: pos })}
                        className={`rounded-md border px-3 py-1 text-xs font-medium capitalize ${
                          prefs.sidebarPosition === pos
                            ? 'ws-accent-btn border-transparent'
                            : 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-input)] text-[var(--ws-text-secondary)]'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </SettingRow>

                <SettingRow
                  title="Status Bar Visibility"
                  settingKey="workbench.statusBar.visible"
                  desc="Show the bottom status strip with git branch, online count, scale, and active color scheme."
                >
                  <Toggle
                    checked={prefs.showStatusBar}
                    onChange={(v) => onUpdatePrefs({ showStatusBar: v })}
                  />
                </SettingRow>
              </div>
            )}

            {/* TAB 3: CHAT & THREADING */}
            {tab === 'chat' && (
              <div>
                <h2 className="ws-heading mb-1 text-lg font-semibold text-[var(--ws-text)]">
                  Chat &amp; Threading
                </h2>
                <p className="mb-4 text-xs text-[var(--ws-text-muted)]">
                  Customize message presentation, composer behavior, and AI tool feedback.
                </p>

                <SettingRow
                  title="Conversation Layout"
                  settingKey="chat.threadStyle"
                  desc="Bubbles align your messages to the right; Editorial aligns all speakers in a clean, left-aligned document stream (like Linear & Claude)."
                >
                  <select
                    value={prefs.chatLayout}
                    onChange={(e) =>
                      onUpdatePrefs({ chatLayout: e.target.value as AppPreferences['chatLayout'] })
                    }
                    className="ws-input border px-3 py-1.5 text-xs focus:outline-none"
                  >
                    <option value="bubbles">Tactile Message Cards (Left / Right)</option>
                    <option value="editorial">Editorial Document Stream (Left-aligned)</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Press Enter to Send"
                  settingKey="chat.sendOnEnter"
                  desc="When enabled, Enter sends immediately and Shift+Enter inserts a newline. When disabled, Ctrl+Enter sends."
                >
                  <Toggle
                    checked={prefs.sendWithEnter}
                    onChange={(v) => onUpdatePrefs({ sendWithEnter: v })}
                  />
                </SettingRow>

                <SettingRow
                  title="Message Timestamps"
                  settingKey="chat.timestamps"
                  desc="Choose how timestamps appear on messages."
                >
                  <select
                    value={prefs.timestampMode}
                    onChange={(e) =>
                      onUpdatePrefs({
                        timestampMode: e.target.value as AppPreferences['timestampMode'],
                      })
                    }
                    className="ws-input border px-3 py-1.5 text-xs focus:outline-none"
                  >
                    <option value="always">Exact Time (10:42 PM)</option>
                    <option value="relative">Relative (2m ago)</option>
                    <option value="hover">Only on Hover</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Auto-Expand AI Tool Steps"
                  settingKey="chat.expandToolCalls"
                  desc="Automatically expand file reads, edits, and terminal steps inside AI responses."
                >
                  <Toggle
                    checked={prefs.autoExpandToolSteps}
                    onChange={(v) => onUpdatePrefs({ autoExpandToolSteps: v })}
                  />
                </SettingRow>

                <SettingRow
                  title="Quick @Mention Chips Above Composer"
                  settingKey="chat.quickMentions"
                  desc="Show 1-click @model chips above the input box when AI agents are present in the room."
                >
                  <Toggle
                    checked={prefs.showQuickMentionBar}
                    onChange={(v) => onUpdatePrefs({ showQuickMentionBar: v })}
                  />
                </SettingRow>

                <SettingRow
                  title="Subtle Audio Chime When AI Completes"
                  settingKey="chat.completionSound"
                  desc="Play a soft two-note acoustic tone when an AI model finishes executing a task."
                >
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={playSubtleCompletionTone}
                      className="flex items-center gap-1 rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-bg-input)] px-2.5 py-1 text-xs text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Preview
                    </button>
                    <Toggle
                      checked={prefs.soundOnAiComplete}
                      onChange={(v) => onUpdatePrefs({ soundOnAiComplete: v })}
                    />
                  </div>
                </SettingRow>
              </div>
            )}

            {/* TAB 4: CODE EDITOR & TERMINAL */}
            {tab === 'editor' && (
              <div>
                <h2 className="ws-heading mb-1 text-lg font-semibold text-[var(--ws-text)]">
                  Code Editor &amp; Terminal
                </h2>
                <p className="mb-4 text-xs text-[var(--ws-text-muted)]">
                  Configure CodeMirror 6 editing behavior, monospace font stack, and auto-save.
                </p>

                <SettingRow
                  title="Editor Font Family"
                  settingKey="editor.fontFamily"
                  desc="Primary monospace typeface for the code editor, diffs, and integrated terminal."
                >
                  <select
                    value={prefs.editorFontFamily}
                    onChange={(e) =>
                      onUpdatePrefs({
                        editorFontFamily: e.target.value as AppPreferences['editorFontFamily'],
                      })
                    }
                    className="ws-input border px-3 py-1.5 font-mono text-xs focus:outline-none"
                  >
                    <option value="jetbrains">JetBrains Mono</option>
                    <option value="fira">Fira Code</option>
                    <option value="cascadia">Cascadia Code</option>
                    <option value="system">System Monospace</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Editor Font Size"
                  settingKey="editor.fontSize"
                  desc="Base font size in pixels for code tabs (scales smoothly with Interface Scale)."
                >
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        onUpdatePrefs({ editorFontSize: Math.max(11, prefs.editorFontSize - 1) })
                      }
                      className="ws-input border px-2.5 py-1 text-xs"
                    >
                      -
                    </button>
                    <span className="w-12 text-center font-mono text-xs font-semibold">
                      {prefs.editorFontSize}px
                    </span>
                    <button
                      onClick={() =>
                        onUpdatePrefs({ editorFontSize: Math.min(22, prefs.editorFontSize + 1) })
                      }
                      className="ws-input border px-2.5 py-1 text-xs"
                    >
                      +
                    </button>
                  </div>
                </SettingRow>

                <SettingRow
                  title="Indentation Tab Size"
                  settingKey="editor.tabSize"
                  desc="Number of spaces per indentation level."
                >
                  <div className="flex gap-1">
                    {([2, 4, 8] as const).map((sz) => (
                      <button
                        key={sz}
                        onClick={() => onUpdatePrefs({ editorTabSize: sz })}
                        className={`rounded-md border px-3 py-1 font-mono text-xs ${
                          prefs.editorTabSize === sz
                            ? 'ws-accent-btn border-transparent'
                            : 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-input)] text-[var(--ws-text-secondary)]'
                        }`}
                      >
                        {sz} spaces
                      </button>
                    ))}
                  </div>
                </SettingRow>

                <SettingRow
                  title="Word Wrap"
                  settingKey="editor.wordWrap"
                  desc="Wrap long lines within the editor viewport instead of scrolling horizontally."
                >
                  <Toggle
                    checked={prefs.editorWordWrap}
                    onChange={(v) => onUpdatePrefs({ editorWordWrap: v })}
                  />
                </SettingRow>

                <SettingRow
                  title="Line Numbers"
                  settingKey="editor.lineNumbers"
                  desc="Show line numbers and fold markers in the left editor gutter."
                >
                  <Toggle
                    checked={prefs.editorLineNumbers}
                    onChange={(v) => onUpdatePrefs({ editorLineNumbers: v })}
                  />
                </SettingRow>

                <SettingRow
                  title="Highlight Active Line"
                  settingKey="editor.renderLineHighlight"
                  desc="Subtly highlight the line containing the cursor."
                >
                  <Toggle
                    checked={prefs.editorHighlightActiveLine}
                    onChange={(v) => onUpdatePrefs({ editorHighlightActiveLine: v })}
                  />
                </SettingRow>

                <SettingRow
                  title="Auto Save"
                  settingKey="files.autoSave"
                  desc="Automatically save dirty files after a brief typing pause."
                >
                  <select
                    value={prefs.editorAutoSave}
                    onChange={(e) =>
                      onUpdatePrefs({
                        editorAutoSave: e.target.value as AppPreferences['editorAutoSave'],
                      })
                    }
                    className="ws-input border px-3 py-1.5 text-xs focus:outline-none"
                  >
                    <option value="off">Off (Manual Ctrl+S)</option>
                    <option value="delay">After Delay (1.5s)</option>
                  </select>
                </SettingRow>
              </div>
            )}

            {/* TAB 5: INTERACTIVE KEYBOARD SHORTCUTS */}
            {tab === 'keybinds' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--ws-border)] pb-4">
                  <div>
                    <h2 className="ws-heading text-lg font-semibold text-[var(--ws-text)]">
                      Keyboard Shortcuts
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--ws-text-muted)]">
                      Click any shortcut badge to record a new key combination. Press <kbd className="ws-kbd">Esc</kbd> to cancel recording.
                    </p>
                  </div>
                  <button
                    onClick={onResetKeybinds}
                    className="flex items-center gap-1.5 rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset All Shortcuts
                  </button>
                </div>

                <div className="overflow-hidden rounded-lg border border-[var(--ws-border-strong)]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="ws-header border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--ws-text-muted)]">
                        <th className="px-4 py-2.5">Command</th>
                        <th className="px-4 py-2.5">Category</th>
                        <th className="px-4 py-2.5">Keybinding</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--ws-border)]">
                      {filteredKeybinds.map((item) => {
                        const current = keybinds[item.id];
                        const isRecording = recordingId === item.id;
                        const isCustom = current !== DEFAULT_KEYBINDS[item.id];
                        const hasConflict = (comboCounts[current.toLowerCase()] || 0) > 1;

                        return (
                          <tr
                            key={item.id}
                            className="transition hover:bg-[var(--ws-bg-hover)]"
                          >
                            <td className="px-4 py-2.5 font-medium text-[var(--ws-text)]">
                              {item.label}
                            </td>
                            <td className="px-4 py-2.5 text-[var(--ws-text-muted)]">
                              {item.category}
                            </td>
                            <td className="px-4 py-2.5">
                              <button
                                onClick={() => setRecordingId(isRecording ? null : item.id)}
                                className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                                  isRecording
                                    ? 'border-[var(--ws-accent)] bg-[var(--ws-accent-soft)] text-[var(--ws-accent-text)] animate-pulse'
                                    : hasConflict
                                      ? 'border-amber-500/60 bg-amber-500/10 text-amber-400'
                                      : 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-input)] text-[var(--ws-text)] hover:border-[var(--ws-accent)]'
                                }`}
                              >
                                {isRecording ? 'Press keys now...' : current}
                                {hasConflict && !isRecording && (
                                  <span title="Duplicate shortcut">
                                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                                  </span>
                                )}
                              </button>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  onClick={() => setRecordingId(isRecording ? null : item.id)}
                                  className="text-[11px] font-medium text-[var(--ws-accent-text)] hover:underline"
                                >
                                  {isRecording ? 'Cancel' : 'Edit'}
                                </button>
                                {isCustom && (
                                  <button
                                    onClick={() => onUpdateKeybind(item.id, DEFAULT_KEYBINDS[item.id])}
                                    title={`Reset to ${DEFAULT_KEYBINDS[item.id]}`}
                                    className="text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 6: AI PROVIDERS & API KEYS */}
            {tab === 'providers' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onSaveProviders({
                    ...(geminiApiKey.trim() ? { geminiApiKey: geminiApiKey.trim() } : {}),
                    ...(chatgptApiKey.trim() ? { chatgptApiKey: chatgptApiKey.trim() } : {}),
                    ...(claudeApiKey.trim() ? { claudeApiKey: claudeApiKey.trim() } : {}),
                    ...(deepseekApiKey.trim() ? { deepseekApiKey: deepseekApiKey.trim() } : {}),
                    ollamaUrl: ollamaUrl.trim(),
                    openaiBaseUrl: openaiBaseUrl.trim(),
                    ...(openaiApiKey.trim() ? { openaiApiKey: openaiApiKey.trim() } : {}),
                    openaiModel: openaiModel.trim(),
                  });
                  setGeminiApiKey('');
                  setChatgptApiKey('');
                  setClaudeApiKey('');
                  setDeepseekApiKey('');
                  setOpenaiApiKey('');
                  setProviderSaved(true);
                  setTimeout(() => setProviderSaved(false), 2200);
                }}
                className="max-w-2xl space-y-4 text-xs"
              >
                <div className="border-b border-[var(--ws-border)] pb-3">
                  <h2 className="ws-heading text-lg font-semibold text-[var(--ws-text)]">
                    AI Providers &amp; Local Runtimes
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--ws-text-muted)]">
                    Keys are stored locally on your machine in <code>~/.config/workspace-desktop/workspace.json</code> and never sent anywhere except the official provider endpoint.
                  </p>
                </div>

                {[
                  {
                    label: 'Google Gemini (@gemini, @gemini-pro)',
                    configured: providerSettings?.geminiConfigured,
                    masked: providerSettings?.geminiApiKeyMasked,
                    val: geminiApiKey,
                    set: setGeminiApiKey,
                    ph: 'AIza... (Google AI Studio API Key)',
                  },
                  {
                    label: 'Anthropic Claude (@claude, @claude-haiku)',
                    configured: providerSettings?.claudeConfigured,
                    masked: providerSettings?.claudeApiKeyMasked,
                    val: claudeApiKey,
                    set: setClaudeApiKey,
                    ph: 'sk-ant-... (Anthropic Console API Key)',
                  },
                  {
                    label: 'OpenAI ChatGPT (@chatgpt, @chatgpt-mini)',
                    configured: providerSettings?.chatgptConfigured,
                    masked: providerSettings?.chatgptApiKeyMasked,
                    val: chatgptApiKey,
                    set: setChatgptApiKey,
                    ph: 'sk-... (OpenAI Platform API Key)',
                  },
                  {
                    label: 'DeepSeek V3 & R1 (@deepseek, @deepseek-r1)',
                    configured: providerSettings?.deepseekConfigured,
                    masked: providerSettings?.deepseekApiKeyMasked,
                    val: deepseekApiKey,
                    set: setDeepseekApiKey,
                    ph: 'sk-... (DeepSeek API Key)',
                  },
                ].map((p) => (
                  <div key={p.label} className="space-y-1.5">
                    <label className="flex items-center justify-between font-medium text-[var(--ws-text)]">
                      <span>{p.label}</span>
                      <span
                        className={`font-mono text-[11px] ${
                          p.configured ? 'text-emerald-500' : 'text-[var(--ws-text-muted)]'
                        }`}
                      >
                        {p.configured ? `Configured (${p.masked})` : 'Not configured'}
                      </span>
                    </label>
                    <input
                      type="password"
                      value={p.val}
                      onChange={(e) => p.set(e.target.value)}
                      placeholder={p.ph}
                      className="ws-input w-full border px-3 py-2 font-mono text-xs focus:border-[var(--ws-accent)] focus:outline-none"
                    />
                  </div>
                ))}

                <div className="space-y-1.5 pt-2">
                  <label className="block font-medium text-[var(--ws-text)]">
                    Local Ollama Endpoint <span className="text-[var(--ws-text-muted)]">(auto-discovers installed local models)</span>
                  </label>
                  <input
                    value={ollamaUrl}
                    onChange={(e) => setOllamaUrl(e.target.value)}
                    className="ws-input w-full border px-3 py-2 font-mono text-xs focus:border-[var(--ws-accent)] focus:outline-none"
                  />
                </div>

                <div className="space-y-2 border-t border-[var(--ws-border)] pt-4">
                  <div className="font-medium text-[var(--ws-text)]">
                    Custom OpenAI-Compatible Endpoint (OpenRouter, Groq, vLLM, LM Studio)
                  </div>
                  <input
                    value={openaiBaseUrl}
                    onChange={(e) => setOpenaiBaseUrl(e.target.value)}
                    placeholder="https://openrouter.ai/api/v1 or http://127.0.0.1:1234/v1"
                    className="ws-input w-full border px-3 py-2 font-mono text-xs focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={openaiModel}
                      onChange={(e) => setOpenaiModel(e.target.value)}
                      placeholder="Model ID"
                      className="ws-input border px-3 py-2 font-mono text-xs focus:outline-none"
                    />
                    <input
                      type="password"
                      value={openaiApiKey}
                      onChange={(e) => setOpenaiApiKey(e.target.value)}
                      placeholder="API Key (optional)"
                      className="ws-input border px-3 py-2 font-mono text-xs focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="ws-accent-btn px-5 py-2 text-xs font-semibold"
                  >
                    Save Provider Settings
                  </button>
                  {providerSaved && (
                    <span className="flex items-center gap-1 text-xs font-medium text-emerald-500">
                      <Check className="h-3.5 w-3.5" />
                      Saved &amp; refreshed model list
                    </span>
                  )}
                </div>
              </form>
            )}

            {/* TAB 7: PROFILE & PRIVACY */}
            {tab === 'profile' && (
              <div className="max-w-xl space-y-5">
                <div className="border-b border-[var(--ws-border)] pb-3">
                  <h2 className="ws-heading text-lg font-semibold text-[var(--ws-text)]">
                    Profile &amp; Workspace Defaults
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--ws-text-muted)]">
                    Manage how teammates see you and control host privacy defaults.
                  </p>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!displayName.trim()) return;
                    await onUpdateUserName(displayName.trim());
                    setProfileSaved(true);
                    setTimeout(() => setProfileSaved(false), 2000);
                  }}
                  className="space-y-2"
                >
                  <label className="block text-xs font-medium text-[var(--ws-text)]">
                    Display Name
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="ws-input flex-1 border px-3 py-2 text-xs focus:outline-none"
                    />
                    <button type="submit" className="ws-accent-btn px-4 py-2 text-xs font-semibold">
                      Update Name
                    </button>
                  </div>
                  {profileSaved && (
                    <p className="text-xs text-emerald-500">Display name updated.</p>
                  )}
                </form>

                <SettingRow
                  title="Mask Host URL / IP by Default"
                  settingKey="privacy.maskHostUrl"
                  desc="Hide your raw LAN IP or public tunnel URL behind bullets in the Invite panel until you click the reveal icon."
                >
                  <Toggle
                    checked={prefs.maskHostUrlByDefault}
                    onChange={(v) => onUpdatePrefs({ maskHostUrlByDefault: v })}
                  />
                </SettingRow>

                <SettingRow
                  title="Default Room Tag"
                  settingKey="rooms.defaultDepartment"
                  desc="Pre-selected tag when creating a new room."
                >
                  <select
                    value={prefs.defaultDepartment}
                    onChange={(e) => onUpdatePrefs({ defaultDepartment: e.target.value })}
                    className="ws-input border px-3 py-1.5 text-xs focus:outline-none"
                  >
                    {['Engineering', 'Backend', 'Frontend', 'DevOps', 'QA & Security', 'Incident', 'General'].map(
                      (d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ),
                    )}
                  </select>
                </SettingRow>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
