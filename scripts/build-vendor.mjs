// Builds the vendored Neroli's Lab code into dist/ folders:
//   vendor/nerolis-lab-common/dist  their shared package: one ES module + type declarations
//   vendor/nerolis-lab-sim/dist     their production simulator: one ES module that imports
//                                   `sleepapi-common` (so both share one copy) + type declarations
// The type declarations mean our strict type-check never re-checks their sources.

import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const commonDir = join(root, 'vendor', 'nerolis-lab-common');
const simDir = join(root, 'vendor', 'nerolis-lab-sim');
const tsc = (project) =>
  execFileSync(process.execPath, [join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', project], { stdio: 'inherit' });

if (!existsSync(join(commonDir, 'src', 'index.ts')) || !existsSync(join(simDir, 'src'))) {
  console.error('Vendored sources are missing: run `npm run sync:data` first.');
  process.exit(1);
}

// --- common
rmSync(join(commonDir, 'dist'), { recursive: true, force: true });
await build({
  entryPoints: [join(commonDir, 'src', 'index.ts')],
  outfile: join(commonDir, 'dist', 'index.js'),
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  external: ['uuid'],
  logLevel: 'warning',
});
tsc(join(commonDir, 'tsconfig.build.json'));

// --- simulator: their backend imports '@src/…' for its own files
const srcAlias = {
  name: 'nerolis-lab-src-alias',
  setup(b) {
    b.onResolve({ filter: /^@src\// }, (args) => ({ path: join(simDir, 'src', args.path.slice(5)).replace(/\.js$/, '.ts') }));
  },
};
rmSync(join(simDir, 'dist'), { recursive: true, force: true });
await build({
  entryPoints: [join(simDir, 'index.ts')],
  outfile: join(simDir, 'dist', 'index.js'),
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  external: ['sleepapi-common'],
  plugins: [srcAlias],
  logLevel: 'warning',
});
tsc(join(simDir, 'tsconfig.build.json'));

console.log('vendor dist built (common + simulator).');
