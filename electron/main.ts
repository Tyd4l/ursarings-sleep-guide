// Electron main process: one window, the data file, export/import dialogs and updates.
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { dataFile, readDataFile, writeDataFile } from './data-file';
import { IPC, type AppInfo, type TitleBarColors } from './shared';
import { checkForUpdates, currentUpdateStatus, initUpdater, installUpdate } from './updater';
import { loadWindowState, trackWindowState } from './window-state';

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const TITLE_BAR_HEIGHT = 48;

// For test runs: keep their data file (and window state) away from the real one.
if (process.env.USG_DATA_DIR) app.setPath('userData', process.env.USG_DATA_DIR);

let win: BrowserWindow | null = null;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.setAppUserModelId('app.ursarings-sleep-guide');
  app.whenReady().then(() => {
    registerIpc();
    createWindow();
    initUpdater(() => win);
  });
  app.on('window-all-closed', () => app.quit());
}

function createWindow() {
  const state = loadWindowState({ width: 1280, height: 840 });
  win = new BrowserWindow({
    ...state.bounds,
    minWidth: 980,
    minHeight: 640,
    show: false,
    title: "Ursaring's Sleep Guide",
    icon: join(__dirname, '..', 'dist', 'icons', 'app-512.png'),
    backgroundColor: '#19151d',
    // Our own title bar, coloured by the current theme; Windows keeps its caption buttons.
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#19151d', symbolColor: '#fff0f5', height: TITLE_BAR_HEIGHT },
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  if (state.maximized) win.maximize();
  trackWindowState(win);
  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => (win = null));

  // Links to websites open in the normal browser; the app window never navigates away.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (DEV_URL && url.startsWith(DEV_URL)) return;
    event.preventDefault();
  });

  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(join(__dirname, '..', 'dist', 'index.html'));
}

function registerIpc() {
  ipcMain.handle(IPC.appInfo, (): AppInfo => ({ version: app.getVersion(), dataFile: dataFile(), packaged: app.isPackaged }));
  ipcMain.handle(IPC.readData, () => readDataFile());
  ipcMain.handle(IPC.writeData, (_e, json: string, options?: { backup?: boolean }) => writeDataFile(json, options));

  ipcMain.handle(IPC.exportData, async (_e, json: string, suggestedName: string) => {
    const result = await dialog.showSaveDialog(win!, {
      title: 'Export your Sleep Guide data',
      defaultPath: join(app.getPath('documents'), suggestedName),
      filters: [{ name: "Ursaring's Sleep Guide data", extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return null;
    await writeFile(result.filePath, json, 'utf8');
    return result.filePath;
  });

  ipcMain.handle(IPC.importData, async () => {
    const result = await dialog.showOpenDialog(win!, {
      title: 'Import Sleep Guide data',
      defaultPath: app.getPath('documents'),
      filters: [{ name: "Ursaring's Sleep Guide data", extensions: ['json'] }],
      properties: ['openFile'],
    });
    const path = result.filePaths[0];
    if (result.canceled || !path) return null;
    const json = await readDataFile(path);
    return json === null ? null : { path, json };
  });

  ipcMain.handle(IPC.showDataFile, () => shell.showItemInFolder(dataFile()));

  ipcMain.on(IPC.titleBar, (_e, colors: TitleBarColors) => {
    win?.setTitleBarOverlay({ color: colors.background, symbolColor: colors.symbol, height: TITLE_BAR_HEIGHT });
    win?.setBackgroundColor(colors.background);
  });

  ipcMain.handle(IPC.updateCheck, () => checkForUpdates());
  ipcMain.on(IPC.updateInstall, () => installUpdate());
  ipcMain.handle(IPC.updateCurrent, () => currentUpdateStatus());
}
