// How grades depend on run lengths: the grade a catch gets when the random catches it's compared
// against are simulated for each of `sampleDays`, and the catch itself for each of `catchDays`.
// Used by tests/precision.test.ts (is today's setting still close to longer runs?) and
// tests/tune.test.ts (`npm run tune`: which settings would be close enough?).
import { FULL_DAYS, QUICK_DAYS, simulateTeamOfOneAt } from '@/engine/engines/team-of-one';
import { basisFrom, getSpecies, metricsOf, project, randomCatches, RATING_SAMPLES, scoreMetrics, scoreWith, seedFrom, simulate, type PokemonBuild } from '@/engine';
import { DEFAULT_CONTEXT, type Metric } from '@/engine/types';

export interface RunLengthGrades {
  species: string;
  level: number;
  skill: string;
  focus: Metric[];
  /** The grade (0–100) for random catches run `d` days and the catch run `cd` days: grades[`${d}|${cd}`]. */
  grades: Record<string, number>;
  /**
   * The same for a middling catch of the species: the random catch whose shortest run grades
   * nearest 50, so somewhere mid-field. Grades near 0 or 100 barely move whatever the run
   * length, so this one shows drift best.
   */
  middling: { build: PokemonBuild; grades: Record<string, number> };
  /** Random catches simulated (repeats are simulated once). */
  distinct: number;
  /** Microseconds per simulated day of this Pokémon. */
  usPerDay: number;
  /** About how long the app takes to grade it, explanations included, at today's settings. */
  secondsPerGrade: number;
}

/** Runs the simulator for a moment first, so the first Pokémon's speed isn't measured while it warms up. */
export function warmUp(build: PokemonBuild) {
  for (let i = 0; i < 300; i++) simulate(build, { days: 28, seed: i });
}

export function gradesByRunLength(
  build: PokemonBuild,
  settings: { samples: number; sampleDays: number[]; catchDays: number[]; targetLevel?: number },
): RunLengthGrades {
  const context = DEFAULT_CONTEXT;
  const targetLevel = Math.max(build.level, settings.targetLevel ?? 60);
  const options = { targetLevel, samples: settings.samples, context };
  const sampleDays = [...settings.sampleDays].sort((a, b) => a - b);

  // One run per distinct random catch, read at every length. Seeded as the app seeds it, so the
  // shortest reading at QUICK_DAYS is exactly what the app computes.
  const readings = new Map<string, Record<Metric, number>[]>();
  let simulated = 0;
  let ms = 0;
  const measure = (key: string, build: PokemonBuild) => {
    let r = readings.get(key);
    if (!r) {
      const t0 = performance.now();
      r = simulateTeamOfOneAt(build, { context, seed: seedFrom(key) }, sampleDays).map(metricsOf);
      ms += performance.now() - t0;
      simulated += sampleDays[sampleDays.length - 1]!;
      readings.set(key, r);
    }
    return r;
  };
  const bases = sampleDays.map((_, i) => basisFrom(build, options, (c) => measure(c.key, c.build)[i]!));
  const catches = settings.catchDays.map((cd) => project(build, targetLevel, { context, days: cd }));

  const gradesOf = (days: ReturnType<typeof project>[]) => {
    const grades: Record<string, number> = {};
    sampleDays.forEach((d, i) => settings.catchDays.forEach((cd, j) => (grades[`${d}|${cd}`] = scoreWith(bases[i]!, days[j]!))));
    return grades;
  };
  const grades = gradesOf(catches);

  // The random catch whose shortest reading grades nearest 50.
  let middle = { build, distance: Infinity };
  for (const c of randomCatches(build, options)) {
    const distance = Math.abs(scoreMetrics(bases[0]!, measure(c.key, c.build)[0]!) - 50);
    if (distance < middle.distance) middle = { build: c.build, distance };
  }
  const middling = { build: middle.build, grades: gradesOf(settings.catchDays.map((cd) => project(middle.build, targetLevel, { context, days: cd }))) };

  const usPerDay = (ms * 1000) / simulated;
  const species = getSpecies(build.species);
  // A grade: its random catches (about 95% distinct), the catch, and five or so explanation runs.
  const secondsPerGrade = ((0.95 * RATING_SAMPLES * QUICK_DAYS + 6 * FULL_DAYS) * usPerDay) / 1e6;
  return {
    species: build.species,
    level: build.level,
    skill: species.skill.name,
    focus: bases[0]!.focus,
    grades,
    middling,
    distinct: readings.size,
    usPerDay,
    secondsPerGrade,
  };
}
