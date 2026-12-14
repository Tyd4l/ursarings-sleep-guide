// Is grading's setting still precise? A sync can make Neroli's Lab's simulator noisier (a new
// skill with random amounts, say), and then QUICK_DAYS and FULL_DAYS would no longer be long
// enough: grades would still repeat, just less accurately. This grades reference Pokémon with
// today's run lengths and with runs four times as long, and fails if they drift apart. The sync
// pull request shows the table (PRECISION_REPORT), with how long each takes to simulate.
// See MAINTENANCE.md, "How the app simulates a Pokémon".
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FULL_DAYS, QUICK_DAYS } from '@/engine/engines/team-of-one';
import { REFERENCE_BUILDS } from './fixtures/references';
import { gradesByRunLength, warmUp, type RunLengthGrades } from './support/precision';

/** One of each kind: ingredients, berries, an energy skill, Metronome, Disguise, Charge Strength, all three. */
const CHECKED = ['BEWEAR', 'PIKACHU', 'WIGGLYTUFF', 'TOGEKISS', 'MIMIKYU', 'ABSOL', 'DARKRAI'];
/** Fewer random catches than the app's 1,000 keep the check quick; both lengths use the same ones. */
const SAMPLES = 400;
const LONGER = 4;
/** Measured on 2026-12-14: 0.9 points typically, 1.8 at most. These limits leave room for luck, not for a noisier simulator. */
const MAX_DIFFERENCE = 6;
const MAX_TYPICAL = 3;

const rms = (xs: number[]) => Math.sqrt(xs.reduce((s, x) => s + x * x, 0) / xs.length);

interface Row {
  r: RunLengthGrades;
  /** Today's run lengths, and runs LONGER× as long: the reference build, then a middling catch. */
  today: [number, number];
  longer: [number, number];
}

function report(rows: Row[], verdict: string) {
  const f = (x: number) => x.toFixed(1);
  const lines = [
    '## Grading precision',
    '',
    `Each reference Pokémon, and a middling catch of its species, graded with the app's run lengths (random catches ${QUICK_DAYS} days, the catch ${FULL_DAYS} days) and with runs ${LONGER}× as long, against the same ${SAMPLES} random catches. ${verdict}`,
    '',
    '| Pokémon | Skill | Graded on | Grade | Runs ×4 | Middling | Runs ×4 | µs per day | ≈ s per grade |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|',
    ...rows.map(
      ({ r, today, longer }) =>
        `| ${r.species} Lv ${r.level} | ${r.skill} | ${r.focus.join(', ')} | ${f(today[0])} | ${f(longer[0])} | ${f(today[1])} | ${f(longer[1])} | ${r.usPerDay.toFixed(0)} | ${r.secondsPerGrade.toFixed(1)} |`,
    ),
    '',
    'µs per day: how long their simulator takes per simulated day of that Pokémon on this machine. Compare with the previous sync: a jump means grading it got slower.',
    '',
  ];
  return lines.join('\n');
}

describe('grading run lengths', () => {
  it(`stay within ${MAX_DIFFERENCE} points of runs ${LONGER}× as long (about ${MAX_TYPICAL} typically)`, () => {
    warmUp(REFERENCE_BUILDS[0]!);
    const today = `${QUICK_DAYS}|${FULL_DAYS}`;
    const longer = `${LONGER * QUICK_DAYS}|${LONGER * FULL_DAYS}`;
    const rows: Row[] = CHECKED.map((species) => {
      const build = REFERENCE_BUILDS.find((b) => b.species === species)!;
      const r = gradesByRunLength(build, {
        samples: SAMPLES,
        sampleDays: [QUICK_DAYS, LONGER * QUICK_DAYS],
        catchDays: [FULL_DAYS, LONGER * FULL_DAYS],
      });
      return {
        r,
        today: [r.grades[today]!, r.middling.grades[today]!],
        longer: [r.grades[longer]!, r.middling.grades[longer]!],
      };
    });
    const differences = rows.flatMap((x) => [x.today[0] - x.longer[0], x.today[1] - x.longer[1]]);
    const worst = Math.max(...differences.map(Math.abs));
    const typical = rms(differences);
    const ok = worst <= MAX_DIFFERENCE && typical <= MAX_TYPICAL;
    const verdict = ok
      ? `✅ Within limits: ${typical.toFixed(1)} points typically (limit ${MAX_TYPICAL}), ${worst.toFixed(1)} at most (limit ${MAX_DIFFERENCE}).`
      : `❌ Off by ${typical.toFixed(1)} points typically (limit ${MAX_TYPICAL}), ${worst.toFixed(1)} at most (limit ${MAX_DIFFERENCE}): run \`npm run tune\` and see MAINTENANCE.md.`;
    const text = report(rows, verdict);
    if (process.env.PRECISION_REPORT) writeFileSync(process.env.PRECISION_REPORT, text);
    console.log(text);
    expect(worst).toBeLessThanOrEqual(MAX_DIFFERENCE);
    expect(typical).toBeLessThanOrEqual(MAX_TYPICAL);
  }, 600_000);
});
