// Grading gives every simulated run its own random numbers (src/engine/random.ts). Neroli's Lab's
// simulator takes them from the stream it's handed; if a sync brings code that draws them anywhere
// else (Math.random, or their own shared list), runs would quietly share their luck again and
// small chances would be rounded up, while every grade still repeated and every other test passed.
// See MAINTENANCE.md, "How the app simulates a Pokémon".
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { simulate, type PokemonBuild } from '@/engine';

const SIM_SRC = join(__dirname, '..', 'vendor', 'nerolis-lab-sim', 'src');
const RANDOM_FILE = 'utils/random-utils/pre-generated-random.ts';
/** Their fallback when no stream is handed in: the app always hands one in. */
const FALLBACK = /\brng \|\| createPreGeneratedRandom\(\)/;

function sources(dir: string): { file: string; lines: string[] }[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    if (!entry.name.endsWith('.ts')) return [];
    const file = relative(SIM_SRC, path).split('\\').join('/');
    // Code only: comment lines and trailing comments dropped.
    const lines = readFileSync(path, 'utf8')
      .split('\n')
      .map((line) => (/^\s*(\/\/|\*|\/\*)/.test(line) ? '' : line.replace(/\s\/\/.*$/, '')));
    return [{ file, lines }];
  });
}

/** Every code line in their simulator matching `pattern`, except those `allowed` lets through. */
function uses(pattern: RegExp, allowed: (file: string, line: string) => boolean = () => false) {
  return sources(SIM_SRC).flatMap(({ file, lines }) =>
    lines.flatMap((line, i) => (pattern.test(line) && !allowed(file, line) ? [`${file}:${i + 1}: ${line.trim()}`] : [])),
  );
}

const plain: PokemonBuild = {
  species: 'WIGGLYTUFF',
  level: 30,
  nature: 'Sassy',
  subskills: ['Skill Trigger S', 'Energy Recovery Bonus'],
  ingredients: [0, 0, null],
  skillLevel: 3,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Neroli's Lab's simulator takes its random numbers from the stream it's handed", () => {
  it('never calls Math.random', () => {
    expect(uses(/\bMath\.random\s*\(/)).toEqual([]);
  });

  it('only falls back on its own shared list when no stream is handed in', () => {
    const allowed = (file: string, line: string) => file === RANDOM_FILE || FALLBACK.test(line);
    expect(uses(/\bcreatePreGeneratedRandom\s*\(|\bRandomNumberStore\b|\bseedrandom\b/, allowed)).toEqual([]);
  });

  it('gives the same day for the same seed, and another day for another seed', () => {
    const spy = vi.spyOn(Math, 'random');
    const a = simulate(plain, { days: 28, seed: 1 });
    const b = simulate(plain, { days: 28, seed: 1 });
    const c = simulate(plain, { days: 28, seed: 2 });
    expect(b).toEqual(a);
    expect(c.skill.triggersPerDay).not.toBe(a.skill.triggersPerDay);
    expect(spy).not.toHaveBeenCalled();
  });
});
