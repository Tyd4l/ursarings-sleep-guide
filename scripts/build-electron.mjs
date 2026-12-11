// Bundles the desktop shell (electron/main.ts and electron/preload.ts) into dist-electron/.
// CommonJS, because Electron's sandboxed preload scripts must be.
import { build } from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

await build({
  entryPoints: { main: join(root, 'electron', 'main.ts'), preload: join(root, 'electron', 'preload.ts') },
  outdir: join(root, 'dist-electron'),
  outExtension: { '.js': '.cjs' },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron', 'electron-updater'],
  sourcemap: 'linked',
  logLevel: 'warning',
});
console.log('dist-electron built.');
