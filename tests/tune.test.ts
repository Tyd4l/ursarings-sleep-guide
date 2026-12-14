// `npm run tune`: which run lengths does grading need? Grades every reference Pokémon, and a
// middling catch of each, with random catches run 14 to 448 days and the catch itself 1,400 to
// 22,400 days, and compares each setting with the longest runs. Run it when the precision check
// fails (tests/precision.test.ts), or after a big change to how days are simulated; then set
// QUICK_DAYS and FULL_DAYS (src/engine/engines/team-of-one.ts) and see MAINTENANCE.md. Takes
// several minutes (more on battery) and writes .cache/tune-report.md. `npm test` skips it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { FULL_DAYS, QUICK_DAYS } from '@/engine/engines/team-of-one';
import { RATING_SAMPLES } from '@/engine';
import { REFERENCE_BUILDS } from './fixtures/references';
import { gradesByRunLength, warmUp } from './support/precision';

const SAMPLE_DAYS = [14, 28, 56, 112, 224, 448];
const CATCH_DAYS = [1400, 2800, 5600, 11200, 22400];
const LONGEST = `${SAMPLE_DAYS[SAMPLE_DAYS.length - 1]}|${CATCH_DAYS[CATCH_DAYS.length - 1]}`;

const rms = (xs: number[]) => Math.sqrt(xs.reduce((s, x) => s + x * x, 0) / xs.length);
const summary = (xs: number[]) => `${rms(xs).toFixed(1)} typically, ${Math.max(...xs.map(Math.abs)).toFixed(1)} at most`;

describe.runIf(import.meta.env.MODE === 'tune')('run lengths for grading', () => {
  it('are measured against the longest runs', () => {
    warmUp(REFERENCE_BUILDS[0]!);
    const results = REFERENCE_BUILDS.map((build) =>
      gradesByRunLength(build, { samples: RATING_SAMPLES, sampleDays: SAMPLE_DAYS, catchDays: CATCH_DAYS }),
    );
    // Each reference build and its middling catch: the grade at `key` minus the longest runs' grade.
    const off = (key: string) =>
      results.flatMap((r) => [r.grades[key]! - r.grades[LONGEST]!, r.middling.grades[key]! - r.middling.grades[LONGEST]!]);
    const usPerDay = results.reduce((s, r) => s + r.usPerDay, 0) / results.length;
    const seconds = (d: number) => ((0.95 * RATING_SAMPLES * d + 6 * FULL_DAYS) * usPerDay) / 1e6;
    const longestCatch = CATCH_DAYS[CATCH_DAYS.length - 1]!;
    const longestSamples = SAMPLE_DAYS[SAMPLE_DAYS.length - 1]!;

    const lines = [
      `# Run lengths for grading (${new Date().toISOString().slice(0, 10)})`,
      '',
      `${results.length} reference Pokémon and a middling catch of each, ${RATING_SAMPLES} random catches. Points off the longest runs (random catches ${longestSamples} days, the catch ${longestCatch} days). Using ${RATING_SAMPLES} random catches adds about 1.5 points of its own at mid-grades, whatever the run lengths.`,
      '',
      `**Today's setting** (QUICK_DAYS ${QUICK_DAYS}, FULL_DAYS ${FULL_DAYS}): ${summary(off(`${QUICK_DAYS}|${FULL_DAYS}`))}.`,
      '',
      `## Random catches (QUICK_DAYS), the catch at ${longestCatch} days`,
      '',
      '| Days | Points off | ≈ s per grade, on average |',
      '|---:|---|---:|',
      ...SAMPLE_DAYS.slice(0, -1).map((d) => `| ${d} | ${summary(off(`${d}|${longestCatch}`))} | ${seconds(d).toFixed(1)} |`),
      '',
      `## The catch and its explanations (FULL_DAYS), random catches at ${longestSamples} days`,
      '',
      '| Days | Points off |',
      '|---:|---|',
      ...CATCH_DAYS.slice(0, -1).map((cd) => `| ${cd} | ${summary(off(`${longestSamples}|${cd}`))} |`),
      '',
      '## Simulation speed',
      '',
      '| Pokémon | Skill | µs per day |',
      '|---|---|---:|',
      ...results.map((r) => `| ${r.species} Lv ${r.level} | ${r.skill} | ${r.usPerDay.toFixed(0)} |`),
      '',
      'Pick the shortest QUICK_DAYS that keeps random catches within about a point typically, and a FULL_DAYS that keeps the catch within about 1.5.',
      '',
    ];
    const text = lines.join('\n');
    mkdirSync('.cache', { recursive: true });
    writeFileSync('.cache/tune-report.md', text);
    console.log(text);
  }, 3_600_000);
});
