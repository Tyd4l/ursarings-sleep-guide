// Runs in the window before the app, with no Node access (sandboxed): exposes a small, typed
// `window.desktop` API and nothing else.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC, type DesktopApi, type UpdateStatus } from './shared';

const api: DesktopApi = {
  appInfo: () => ipcRenderer.invoke(IPC.appInfo),
  readData: () => ipcRenderer.invoke(IPC.readData),
  writeData: (json, options) => ipcRenderer.invoke(IPC.writeData, json, options),
  exportData: (json, suggestedName) => ipcRenderer.invoke(IPC.exportData, json, suggestedName),
  importData: () => ipcRenderer.invoke(IPC.importData),
  showDataFile: () => ipcRenderer.invoke(IPC.showDataFile),
  setTitleBarColors: (colors) => ipcRenderer.send(IPC.titleBar, colors),
  updateStatus: () => ipcRenderer.invoke(IPC.updateCurrent),
  checkForUpdates: () => ipcRenderer.invoke(IPC.updateCheck),
  installUpdate: () => ipcRenderer.send(IPC.updateInstall),
  onUpdateStatus: (listener) => {
    const handler = (_event: IpcRendererEvent, status: UpdateStatus) => listener(status);
    ipcRenderer.on(IPC.updateStatus, handler);
    return () => ipcRenderer.removeListener(IPC.updateStatus, handler);
  },
};

contextBridge.exposeInMainWorld('desktop', api);
