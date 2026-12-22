import { createContext, useContext } from 'react';
import { WORKSPACE_THEMES, type WorkspaceTheme } from './themes';

export const ThemeCtx = createContext<{ theme: WorkspaceTheme; scale: number }>({
  theme: WORKSPACE_THEMES[0],
  scale: 112,
});

export const useWorkspaceTheme = () => useContext(ThemeCtx);
