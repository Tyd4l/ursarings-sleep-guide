// Builds vendor/nerolis-lab-common/src into dist/:
//   dist/index.js    one ES module (esbuild), importable from both Vite and plain Node scripts
//   dist/**/*.d.ts   type declarations (tsc), so our strict type-check never re-checks their sources

import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const vendorDir = join(root, 'vendor', 'nerolis-lab-common');
const dist = join(vendorDir, 'dist');

if (!existsSync(join(vendorDir, 'src', 'index.ts'))) {
  console.error('vendor/nerolis-lab-common/src is missing: run `npm run sync:data` first.');
  process.exit(1);
}
rmSync(dist, { recursive: true, force: true });

await build({
  entryPoints: [join(vendorDir, 'src', 'index.ts')],
  outfile: join(dist, 'index.js'),
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  external: ['uuid'],
  logLevel: 'warning',
});

execFileSync(process.execPath, [join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', join(vendorDir, 'tsconfig.build.json')], {
  stdio: 'inherit',
});
console.log('vendor/nerolis-lab-common/dist built.');
