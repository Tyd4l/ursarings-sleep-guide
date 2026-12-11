// Copies two parts of Neroli's Lab at a pinned commit:
//   vendor/nerolis-lab-common/src  their shared `common` package (game data + calculation utilities)
//   vendor/nerolis-lab-sim/src     the files of their backend that the single-Pokémon production
//                                  simulator and the team simulator need (found by following their
//                                  imports), nothing else
//
//   npm run sync:data              re-sync at the commit pinned in SOURCE.json
//   npm run sync:data -- --latest  move the pin to the newest commit on main, then sync
//
// Neroli's Lab is Apache-2.0: its LICENSE and NOTICE are copied alongside the code.
// Review the git diff of vendor/ (and any changed test snapshots) after every sync before committing.

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const vendorDir = join(root, 'vendor', 'nerolis-lab-common');
const simDir = join(root, 'vendor', 'nerolis-lab-sim');
const sourceFile = join(vendorDir, 'SOURCE.json');
const cacheDir = join(root, '.cache', 'nerolis-lab');
const REPO = 'https://github.com/nerolis-lab/nerolis-lab.git';
/** The simulators' entry points, relative to backend/src. */
const SIM_ENTRIES = [
  'services/simulation-service/simulation-service.ts', // one Pokémon (grading)
  'services/simulation-service/team-simulator/team-simulator.ts', // a team of five (weekly planner)
  'services/simulation-service/team-simulator/cooking-state/cooking-state.ts',
  'utils/random-utils/pre-generated-random.ts',
];
/** npm packages the simulators may use besides sleepapi-common (bundled into the app). */
const ALLOWED_PACKAGES = new Set(['sleepapi-common', 'seedrandom']);

const git = (...args) => execFileSync('git', args, { cwd: cacheDir, encoding: 'utf8' }).trim();

const source = existsSync(sourceFile) ? JSON.parse(readFileSync(sourceFile, 'utf8')) : {};
const latest = process.argv.includes('--latest') || !source.commit;

if (!existsSync(join(cacheDir, '.git'))) {
  mkdirSync(dirname(cacheDir), { recursive: true });
  execFileSync('git', ['clone', '--quiet', '--filter=blob:none', '--no-checkout', REPO, cacheDir], { stdio: 'inherit' });
}
git('sparse-checkout', 'set', 'common', 'backend/src');
git('fetch', '--quiet', 'origin', 'main');
const commit = latest ? git('rev-parse', 'origin/main') : source.commit;
git('checkout', '--quiet', '--force', commit);
const committedAt = git('show', '-s', '--format=%cI', commit);

// Fresh copy of the sources, without tests and snapshots.
const srcFrom = join(cacheDir, 'common', 'src');
const srcTo = join(vendorDir, 'src');
rmSync(srcTo, { recursive: true, force: true });
cpSync(srcFrom, srcTo, {
  recursive: true,
  filter: (path) => {
    const rel = relative(srcFrom, path);
    return !rel.endsWith('.test.ts') && !rel.split(sep).includes('__snapshots__');
  },
});
for (const file of ['LICENSE', 'NOTICE']) cpSync(join(cacheDir, file), join(vendorDir, file));

// The simulators: follow imports from their entry points through backend/src ('@src/…' and
// relative), and copy exactly those files. Anything outside backend/src must be an allowed package.
const backendSrc = join(cacheDir, 'backend', 'src');
const needed = new Set();
const external = new Set();
const queue = [...SIM_ENTRIES];
while (queue.length) {
  const file = queue.pop();
  if (needed.has(file)) continue;
  const text = readFileSync(join(backendSrc, file), 'utf8');
  needed.add(file);
  // Import and export lines only (a comment can say "from 'x'" too).
  for (const [, spec] of text.matchAll(/^(?!\s*(?:\/\/|\*)).*\bfrom '([^']+)'/gm)) {
    const target = spec.startsWith('@src/')
      ? spec.slice(5)
      : spec.startsWith('.')
        ? posix.normalize(posix.join(posix.dirname(file), spec))
        : null;
    if (target === null) external.add(spec);
    else queue.push(target.replace(/\.js$/, '.ts'));
  }
}
if ([...external].some((x) => !ALLOWED_PACKAGES.has(x))) throw new Error(`Simulators need unexpected packages: ${[...external]}`);
const simSrc = join(simDir, 'src');
rmSync(simSrc, { recursive: true, force: true });
for (const file of needed) {
  mkdirSync(dirname(join(simSrc, file)), { recursive: true });
  cpSync(join(backendSrc, file), join(simSrc, file));
}
for (const file of ['LICENSE', 'NOTICE']) cpSync(join(cacheDir, file), join(simDir, file));

const pin = { repository: 'https://github.com/nerolis-lab/nerolis-lab', commit, committedAt };
writeFileSync(sourceFile, JSON.stringify({ ...pin, path: 'common/src' }, null, 2) + '\n');
writeFileSync(
  join(simDir, 'SOURCE.json'),
  JSON.stringify({ ...pin, path: 'backend/src', entries: SIM_ENTRIES, files: needed.size }, null, 2) + '\n',
);
console.log(`Neroli's Lab synced at ${commit.slice(0, 10)} (${committedAt}): common + ${needed.size} simulator files.`);
console.log('Next: npm run build:vendor && npm test, then review `git diff vendor/`.');
