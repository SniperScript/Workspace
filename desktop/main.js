const { app, BrowserWindow, dialog, ipcMain, session, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { EmbeddedWorkspaceHub } = require('./engine/hub');

let mainWindow = null;
let hub = null;

async function startEmbeddedHub() {
  const preferredPort = Number(process.env.WORKSPACE_PORT || 4848);
  const staticDir = path.join(__dirname, 'web');

  // Try preferred port first; fall back to an ephemeral free port if busy
  for (const port of [preferredPort, 0]) {
    const candidate = new EmbeddedWorkspaceHub({ port, staticDir });
    try {
      const boundPort = await candidate.start();
      hub = candidate;
      console.log(`[Workspace] Embedded hub running on http://127.0.0.1:${boundPort}`);
      return boundPort;
    } catch (err) {
      if (port === 0) throw err;
    }
  }
  throw new Error('Could not bind embedded Workspace hub port.');
}

function createWindow(port) {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 920,
    minHeight: 620,
    title: 'Workspace',
    backgroundColor: '#1B1818',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  const targetUrl = process.env.WORKSPACE_DEV_URL || `http://127.0.0.1:${port}`;
  mainWindow.loadURL(targetUrl);
}

ipcMain.handle('workspace:pick-folder', async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose Project Folder',
    properties: ['openDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

app.whenReady().then(async () => {
  // Automatically attach bypass-tunnel-reminder for localtunnel HTTPS + WSS connections
  // so Electron desktop apps on Linux/Windows connect smoothly without any interstitial page
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['https://*.loca.lt/*', 'wss://*.loca.lt/*'] },
    (details, callback) => {
      details.requestHeaders['bypass-tunnel-reminder'] = 'true';
      callback({ requestHeaders: details.requestHeaders });
    },
  );

  const port = await startEmbeddedHub();
  createWindow(port);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(port);
  });
});

app.on('before-quit', async () => {
  if (hub) {
    await hub.stop();
    hub = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
