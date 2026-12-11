// Everything the app saves lives in one document: loaded at startup, saved automatically
// (debounced) to the data file, exported and imported as a whole.
import { defineStore } from 'pinia';
import { ref, toRaw, watch } from 'vue';
import { platform } from '@/platform';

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

/** Reads a data file's text, refusing anything that isn't ours or that a newer version wrote. */
export function parseDocument(text: string): AppDocument {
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
    den: Array.isArray(obj.den) ? obj.den : [],
  };
}

export const useAppData = defineStore('appData', () => {
  const doc = ref<AppDocument>(emptyDocument());
  const loadError = ref<string | null>(null);
  const saveError = ref<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const serialize = () => JSON.stringify({ ...toRaw(doc.value), savedAt: new Date().toISOString() }, null, 2);

  async function save(options?: { backup?: boolean }) {
    clearTimeout(timer);
    try {
      await platform.writeData(serialize(), options);
      saveError.value = null;
    } catch (e) {
      saveError.value = e instanceof Error ? e.message : String(e);
    }
  }

  /** Called once, before the app is shown. */
  async function load() {
    try {
      const text = await platform.readData();
      if (text) doc.value = parseDocument(text);
    } catch (e) {
      // Keep the unreadable file untouched: no autosave until the user decides.
      loadError.value = e instanceof Error ? e.message : String(e);
      return;
    }
    watch(
      doc,
      () => {
        clearTimeout(timer);
        timer = setTimeout(() => void save(), 400);
      },
      { deep: true },
    );
  }

  const exportTo = () => platform.exportData(serialize(), `ursarings-sleep-guide-${new Date().toISOString().slice(0, 10)}.json`);

  /** Step 1 of an import: pick and read a file (throws if it isn't valid). */
  async function readImport(): Promise<{ path: string; doc: AppDocument } | null> {
    const picked = await platform.importData();
    return picked ? { path: picked.path, doc: parseDocument(picked.json) } : null;
  }

  /** Step 2, after the user confirms: replace everything, keeping a backup of the old file. */
  async function applyImport(next: AppDocument) {
    doc.value = next;
    await save({ backup: true });
  }

  return { doc, loadError, saveError, load, save, exportTo, readImport, applyImport };
});
