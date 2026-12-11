// The app's data lives in one JSON file per PC, in the user's AppData folder.
import { app } from 'electron';
import { copyFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const MAX_BYTES = 50 * 1024 * 1024;

export const dataFile = () => join(app.getPath('userData'), 'usg-data.json');

export async function readDataFile(path = dataFile()): Promise<string | null> {
  try {
    const info = await stat(path);
    if (info.size > MAX_BYTES) throw new Error(`${path} is larger than 50 MB`);
    return await readFile(path, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

let backedUpThisSession = false;

/**
 * Atomic save: write a temporary file, then rename it over the real one, so a crash mid-save
 * can never leave half a file. The first save of each session also keeps the previous version
 * as usg-data.previous.json; `backup` keeps a timestamped copy (used before imports).
 */
export async function writeDataFile(json: string, options: { backup?: boolean } = {}): Promise<void> {
  if (json.length > MAX_BYTES) throw new Error('Data is larger than 50 MB');
  JSON.parse(json); // never save something unreadable

  const path = dataFile();
  await mkdir(dirname(path), { recursive: true });
  const exists = await stat(path).then(
    () => true,
    () => false,
  );
  if (exists && options.backup) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    await copyFile(path, join(dirname(path), `usg-data.before-import-${stamp}.json`));
  }
  if (exists && !backedUpThisSession) {
    await copyFile(path, join(dirname(path), 'usg-data.previous.json'));
    backedUpThisSession = true;
  }
  const tmp = `${path}.tmp`;
  await writeFile(tmp, json, 'utf8');
  await rename(tmp, path);
}
