// Updates from the GitHub repository's Releases (electron-updater). The app checks at startup and
// every six hours, downloads in the background, and the user picks when to restart.
import { app, type BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { IPC, type UpdateStatus } from './shared';

let status: UpdateStatus = { state: 'idle' };
let getWindow: () => BrowserWindow | null = () => null;

function publish(next: UpdateStatus) {
  status = next;
  getWindow()?.webContents.send(IPC.updateStatus, status);
}

/** Only an installed release can update itself: dev runs and local test builds can't. */
function updatesPossible(): string | null {
  if (!app.isPackaged) return 'Updates only work in the installed app.';
  if (!existsSync(join(process.resourcesPath, 'app-update.yml'))) return 'This copy was not installed from a GitHub release.';
  return null;
}

export function initUpdater(windowGetter: () => BrowserWindow | null) {
  getWindow = windowGetter;
  const why = updatesPossible();
  if (why) {
    status = { state: 'disabled', message: why };
    return;
  }

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => publish({ state: 'checking' }));
  autoUpdater.on('update-not-available', () => publish({ state: 'none' }));
  autoUpdater.on('update-available', (info) => publish({ state: 'downloading', version: info.version, percent: 0 }));
  autoUpdater.on('download-progress', (p) => publish({ ...status, state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (info) => publish({ state: 'ready', version: info.version }));
  // electron-updater's messages can include whole HTTP responses: keep the first line.
  autoUpdater.on('error', (e) => publish({ state: 'error', message: String(e?.message ?? e).split('\n')[0]?.slice(0, 200) }));

  const check = () => autoUpdater.checkForUpdates().catch(() => undefined);
  setTimeout(check, 4000);
  setInterval(check, 6 * 60 * 60 * 1000);
}

export const currentUpdateStatus = () => status;

export async function checkForUpdates() {
  if (status.state === 'disabled') return publish(status);
  await autoUpdater.checkForUpdates().catch(() => undefined);
}

export function installUpdate() {
  if (status.state === 'ready') autoUpdater.quitAndInstall();
}
