// The data file's format: what it holds, and how a file's text is read (and checked) into it.
// Kept apart from the store so it has nothing to do with the window or the desktop shell.
import { migrateDen } from '@/data/migrate';

export const DATA_FORMAT = 'ursarings-sleep-guide';
export const DATA_VERSION = 1;

export interface AppDocument {
  format: typeof DATA_FORMAT;
  version: number;
  savedAt: string | null;
  settings: {
    theme?: string;
    sleep?: { bedtime?: string; wakeup?: string };
    gradeLevel?: number;
    /** The Weekly Team screen's choices (see stores/week.ts). */
    week?: Record<string, unknown>;
  };
  /** Saved Pokémon (from step 2). */
  den: unknown[];
}

export const emptyDocument = (): AppDocument => ({
  format: DATA_FORMAT,
  version: DATA_VERSION,
  savedAt: null,
  settings: {},
  den: [],
});

/**
 * Reads a data file's text, refusing anything that isn't ours or that a newer version wrote.
 * Saved Pokémon are brought up to the current game data on the way in (data/migrate.ts);
 * `info.migrated` says how many changed.
 */
export function parseDocument(text: string, info: { migrated?: number } = {}): AppDocument {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("This file isn't valid JSON.");
  }
  const obj = raw as Partial<AppDocument> | null;
  if (!obj || typeof obj !== 'object' || obj.format !== DATA_FORMAT) {
    throw new Error("This file isn't Ursaring's Sleep Guide data.");
  }
  if (typeof obj.version !== 'number' || obj.version > DATA_VERSION) {
    throw new Error('This file was made by a newer version of the app. Update this copy first.');
  }
  return {
    format: DATA_FORMAT,
    version: DATA_VERSION,
    savedAt: typeof obj.savedAt === 'string' ? obj.savedAt : null,
    settings: obj.settings && typeof obj.settings === 'object' ? obj.settings : {},
    den: Array.isArray(obj.den) ? withMigrated(obj.den, info) : [],
  };
}

function withMigrated(den: unknown[], info: { migrated?: number }) {
  const { den: migrated, changed } = migrateDen(den);
  info.migrated = changed;
  return migrated;
}
