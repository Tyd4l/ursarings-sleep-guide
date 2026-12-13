// The committed data digest (vendor/data-digest.json) matches the vendored game data, so every
// data sync commits a readable diff of what changed. After a sync: npm run digest.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('the committed data digest is up to date (npm run digest)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'usg-digest-'));
  try {
    const fresh = join(dir, 'digest.json');
    execFileSync(process.execPath, ['scripts/data-digest.mjs', '--out', fresh], { stdio: 'pipe' });
    expect(JSON.parse(readFileSync(fresh, 'utf8'))).toEqual(JSON.parse(readFileSync('vendor/data-digest.json', 'utf8')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
