const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('workspaceDesktop', {
  isDesktop: true,
  platform: process.platform,
  pickFolder: () => ipcRenderer.invoke('workspace:pick-folder'),
});
