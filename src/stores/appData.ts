// Everything the app saves lives in one document: loaded at startup, saved automatically
// (debounced) to the data file, exported and imported as a whole.
import { defineStore } from 'pinia';
import { ref, toRaw, watch } from 'vue';
import { emptyDocument, parseDocument, type AppDocument } from '@/data/document';
import { platform } from '@/platform';

export { DATA_FORMAT, DATA_VERSION, emptyDocument, parseDocument, type AppDocument } from '@/data/document';

export const useAppData = defineStore('appData', () => {
  const doc = ref<AppDocument>(emptyDocument());
  const loadError = ref<string | null>(null);
  const saveError = ref<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let migrated = 0;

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
      const info: { migrated?: number } = {};
      if (text) doc.value = parseDocument(text, info);
      migrated = info.migrated ?? 0;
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
    // Entries brought up to date on load are saved that way at once.
    if (migrated) void save();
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
