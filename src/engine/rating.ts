// Grades a catch against every way its species could have rolled: thousands of random catches
// (nature, subskills, ingredient picks) at the same target level, simulated the same way.
import { BerryBurstDisguise, Metronome, nature as natures, subskill as subskills, type Subskill } from 'sleepapi-common';
import { gradeFor, type Grade } from '@/data/grades';
import { getSpecies, ingredientOptions, project, simulate, skillLevelAt, unlockedSubskillSlots } from './production';
import { DEFAULT_CONTEXT, metricValue, type Metric, type PokemonBuild, type Production, type ProductionContext } from './types';

/**
 * ASSUMPTION: how often subskills roll. The game doesn't publish odds; each subskill only has a
 * rarity. White subskills are taken as 4× and silver as 2× as likely as gold. Tune here.
 */
export const SUBSKILL_ROLL_WEIGHTS: Record<Subskill['rarity'], number> = { white: 4, silver: 2, gold: 1 };

/** Subskills that never change production (they only affect EXP and dream shards). */
const NO_PRODUCTION_EFFECT = new Set([
  subskills.DREAM_SHARD_BONUS.name,
  subskills.RESEARCH_EXP_BONUS.name,
  subskills.SLEEP_EXP_BONUS.name,
]);

export interface RatingOptions {
  /** The level catches are compared at (default 60, or the catch's own level if higher). */
  targetLevel?: number;
  samples?: number;
  seed?: number;
  context?: ProductionContext;
}

export interface MetricRating {
  value: number;
  /** Share of random catches this one beats, 0–100. */
  percentile: number;
  median: number;
  best: number;
}

export interface Rating {
  targetLevel: number;
  production: Production;
  metrics: Record<Metric, MetricRating>;
  /** The metrics that count for this species' specialty. */
  focus: Metric[];
  percentile: number;
  grade: Grade;
  samples: number;
  /** How many different builds actually needed simulating (the rest were repeats). */
  distinctBuilds: number;
}

const METRICS: Metric[] = ['berry', 'ingredient', 'skill'];

export function focusFor(specialty: string): Metric[] {
  if (specialty === 'berry') return ['berry'];
  if (specialty === 'ingredient') return ['ingredient'];
  if (specialty === 'skill') return ['skill'];
  return METRICS; // 'all': Darkrai, Mew…
}

/** Small, fast, seedable random numbers (mulberry32), so a grade never flickers between runs. */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Five different subskills, drawn by rarity weight. */
function rollSubskills(random: () => number): string[] {
  const pool = [...subskills.SUBSKILLS];
  const picked: string[] = [];
  while (picked.length < 5 && pool.length) {
    const total = pool.reduce((s, x) => s + SUBSKILL_ROLL_WEIGHTS[x.rarity], 0);
    let r = random() * total;
    let i = 0;
    for (; i < pool.length - 1; i++) {
      r -= SUBSKILL_ROLL_WEIGHTS[pool[i]!.rarity];
      if (r < 0) break;
    }
    picked.push(pool[i]!.name);
    pool.splice(i, 1);
  }
  return picked;
}

const percentileOf = (value: number, sorted: number[]) => {
  const eps = Math.max(1e-9, Math.abs(value) * 1e-9);
  let below = 0;
  let equal = 0;
  for (const x of sorted) {
    if (x < value - eps) below++;
    else if (x <= value + eps) equal++;
    else break;
  }
  return ((below + equal / 2) / sorted.length) * 100;
};

export function rate(build: PokemonBuild, options: RatingOptions = {}): Rating {
  const context = options.context ?? DEFAULT_CONTEXT;
  const targetLevel = Math.max(build.level, options.targetLevel ?? 60);
  const species = getSpecies(build.species);
  // Energy skills, Metronome and Disguise are simulated by Monte Carlo (their triggers change the
  // day itself), which is ~7× slower: fewer random catches, fewer iterations each.
  const slowSkill = species.skill.hasUnit('energy') || species.skill.is(Metronome) || species.skill.is(BerryBurstDisguise);
  const samples = options.samples ?? (slowSkill ? 1500 : 3000);
  const sampleIterations = slowSkill ? 12 : 30;
  const opts = ingredientOptions(species);
  const random = seededRandom(options.seed ?? 20261211);

  const production = project(build, targetLevel, { context, monteCarloIterations: 500 });

  // The catch's skill level before any Skill Level Up (at Lv 1 no subskill is unlocked):
  // random catches start from the same place and add their own Skill Level Ups.
  const baseSkillLevel = skillLevelAt(build, 1);

  const cache = new Map<string, Record<Metric, number>>();
  const values: Record<Metric, number[]> = { berry: [], ingredient: [], skill: [] };
  const slots = unlockedSubskillSlots(targetLevel);

  for (let i = 0; i < samples; i++) {
    const nature = natures.NATURES[Math.floor(random() * natures.NATURES.length)]!;
    const rolled = rollSubskills(random);
    const ingredients: [number, number, number] = [
      Math.floor(random() * opts[0].length),
      Math.floor(random() * opts[1].length),
      Math.floor(random() * opts[2].length),
    ];
    const candidate: PokemonBuild = {
      species: build.species,
      level: targetLevel,
      nature: nature.name,
      subskills: rolled,
      ingredients,
      skillLevel: skillLevelAt({ ...build, subskills: rolled, level: 1, skillLevel: baseSkillLevel }, targetLevel),
      ribbon: build.ribbon,
    };

    // Natures that only change EXP behave alike, and so do subskills that don't touch production.
    const effective = rolled
      .slice(0, slots)
      .filter((s) => !NO_PRODUCTION_EFFECT.has(s))
      .sort()
      .join(',');
    const key = `${nature.frequency}|${nature.ingredient}|${nature.skill}|${nature.energy}|${effective}|${ingredients}|${candidate.skillLevel}`;
    let result = cache.get(key);
    if (!result) {
      const p = simulate(candidate, { context, monteCarloIterations: sampleIterations });
      result = { berry: metricValue(p, 'berry'), ingredient: metricValue(p, 'ingredient'), skill: metricValue(p, 'skill') };
      cache.set(key, result);
    }
    for (const m of METRICS) values[m].push(result[m]);
  }

  const metrics = {} as Record<Metric, MetricRating>;
  for (const m of METRICS) {
    const sorted = values[m].sort((a, b) => a - b);
    const value = metricValue(production, m);
    metrics[m] = {
      value,
      percentile: percentileOf(value, sorted),
      median: sorted[Math.floor(sorted.length / 2)] ?? 0,
      best: Math.max(value, sorted[sorted.length - 1] ?? 0),
    };
  }

  const focus = focusFor(species.specialty);
  const percentile = focus.reduce((s, m) => s + metrics[m].percentile, 0) / focus.length;
  return { targetLevel, production, metrics, focus, percentile, grade: gradeFor(percentile), samples, distinctBuilds: cache.size };
}
