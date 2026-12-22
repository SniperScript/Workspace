import React, { useContext } from 'react';
import { DEFAULT_KEYBINDS, DEFAULT_PREFERENCES, type AppPreferences, type KeybindMap } from './preferences';
import { WORKSPACE_THEMES, type WorkspaceTheme } from './themes';

export interface ThemeContextValue {
  theme: WorkspaceTheme;
  scale: number;
  prefs: AppPreferences;
  keybinds: KeybindMap;
}

export const ThemeCtx = React.createContext<ThemeContextValue>({
  theme: WORKSPACE_THEMES[0],
  scale: 106,
  prefs: DEFAULT_PREFERENCES,
  keybinds: DEFAULT_KEYBINDS,
});

export function useWorkspaceTheme(): ThemeContextValue {
  return useContext(ThemeCtx);
}
