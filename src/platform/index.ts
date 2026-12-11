// The app's only door to the desktop shell. In the Windows app this is `window.desktop`
// (electron/preload.ts); in a plain browser (`npm run dev:web`) a stand-in keeps the data in
// localStorage and uses downloads/file pickers, so the screens can be worked on without Electron.
import type { AppInfo, DesktopApi, TitleBarColors, UpdateStatus } from '../../electron/shared';

export type { AppInfo, TitleBarColors, UpdateStatus };

declare global {
  interface Window {
    desktop?: DesktopApi;
  }
}

const STORAGE_KEY = 'usg.data.v1';

const browserStandIn: DesktopApi = {
  appInfo: async () => ({ version: 'dev', dataFile: 'browser storage (development only)', packaged: false }),
  readData: async () => localStorage.getItem(STORAGE_KEY),
  writeData: async (json) => localStorage.setItem(STORAGE_KEY, json),
  exportData: async (json, suggestedName) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    link.download = suggestedName;
    link.click();
    URL.revokeObjectURL(link.href);
    return suggestedName;
  },
  importData: () =>
    new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.onchange = async () => {
        const file = input.files?.[0];
        resolve(file ? { path: file.name, json: await file.text() } : null);
      };
      input.oncancel = () => resolve(null);
      input.click();
    }),
  showDataFile: async () => undefined,
  setTitleBarColors: () => undefined,
  updateStatus: async () => ({ state: 'disabled', message: 'Updates only work in the installed app.' }),
  checkForUpdates: async () => undefined,
  installUpdate: () => undefined,
  onUpdateStatus: () => () => undefined,
};

export const isDesktop = Boolean(window.desktop);
export const platform: DesktopApi = window.desktop ?? browserStandIn;
