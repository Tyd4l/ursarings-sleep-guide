// Types shared by the main process, the preload bridge and the app (src/platform).

export type UpdateState = 'disabled' | 'idle' | 'checking' | 'none' | 'downloading' | 'ready' | 'error';

export interface UpdateStatus {
  state: UpdateState;
  /** Version on offer (available / downloading / ready). */
  version?: string;
  /** Download progress, 0–100. */
  percent?: number;
  message?: string;
}

export interface AppInfo {
  version: string;
  /** Full path of the data file on this PC. */
  dataFile: string;
  packaged: boolean;
}

export interface TitleBarColors {
  background: string;
  symbol: string;
}

/** What the preload script exposes as `window.desktop`. */
export interface DesktopApi {
  appInfo(): Promise<AppInfo>;
  /** The data file's text, or null when none exists yet. */
  readData(): Promise<string | null>;
  /** Saves the data file atomically. `backup` first copies the current file aside (used before an import). */
  writeData(json: string, options?: { backup?: boolean }): Promise<void>;
  /** Asks where to save a copy; resolves to the chosen path, or null if cancelled. */
  exportData(json: string, suggestedName: string): Promise<string | null>;
  /** Asks for a file to import; resolves to its text, or null if cancelled. */
  importData(): Promise<{ path: string; json: string } | null>;
  showDataFile(): Promise<void>;
  setTitleBarColors(colors: TitleBarColors): void;
  updateStatus(): Promise<UpdateStatus>;
  checkForUpdates(): Promise<void>;
  installUpdate(): void;
  onUpdateStatus(listener: (status: UpdateStatus) => void): () => void;
}

export const IPC = {
  appInfo: 'app:info',
  readData: 'data:read',
  writeData: 'data:write',
  exportData: 'data:export',
  importData: 'data:import',
  showDataFile: 'data:show',
  titleBar: 'window:title-bar',
  updateCurrent: 'update:current',
  updateCheck: 'update:check',
  updateInstall: 'update:install',
  updateStatus: 'update:status',
} as const;
