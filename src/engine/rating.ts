// Grades a catch against every way its species could have rolled: a thousand random catches
// (nature, subskills, ingredient picks) at the same target level, simulated the same way.
// Eureka Seed species (Mew, Darkrai…) are graded against fully seeded ones instead.
import { nature as natures, subskill as subskills, type Subskill } from 'sleepapi-common';
import { gradeFor, type Grade } from '@/data/grades';
import { getSpecies, ingredientOptions, isEureka, project, simulate, skillLevelAt, unlockedSubskillSlots } from './production';
import { seededRandom, seedFrom } from './random';
import { DEFAULT_CONTEXT, metricValue, type Metric, type PokemonBuild, type Production, type ProductionContext } from './types';

/**
 * How the game rolls subskills, per RaenonX Pokémon Sleep Wiki, "Subskill - Probability
 * Distribution" (https://pks.raenonx.cc/en/docs/view/mechanics/subskill-probability): 44,765
 * initial Pikachu rolls as of 2024-08-24, data collection and parsing by
 * @powderrrrrrrrrrrrrrrrrrrrrrrrrrr and @noko17.
 * - Each slot rolls its rarity first (these odds), then a subskill of that rarity, uniformly
 *   among those the Pokémon doesn't already have. The odds don't change as a pool shrinks.
 * - A fifth white after four whites becomes gold (there are only four white subskills).
 * Neroli's Lab calls the game's blue subskills "silver".
 */
export const SUBSKILL_RARITY_ODDS: Record<Subskill['rarity'], number> = { gold: 0.14, silver: 0.33, white: 0.53 };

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

/**
 * What a Eureka Seed can give in a subskill slot. No source lists the pool yet, so it's every
 * subskill, each equally likely (Pokébip: the draw is "équiprobable"). The game shows the real
 * pool when a seed is used: if it's narrower, this is the one list to change.
 */
export const EUREKA_SUBSKILL_POOL: string[] = subskills.SUBSKILLS.map((s) => s.name);

/** Five different subskills, as five Eureka Seeds would give them. */
export function rollEurekaSubskills(random: () => number): string[] {
  const pool = [...EUREKA_SUBSKILL_POOL];
  const picked: string[] = [];
  for (let slot = 0; slot < 5 && pool.length; slot++) picked.push(pool.splice(Math.floor(random() * pool.length), 1)[0]!);
  return picked;
}

/** Five different subskills, rolled the way the game does (see SUBSKILL_RARITY_ODDS). */
export function rollSubskills(random: () => number): string[] {
  const pools: Record<Subskill['rarity'], Subskill[]> = { gold: [], silver: [], white: [] };
  for (const s of subskills.SUBSKILLS) pools[s.rarity].push(s);
  const picked: string[] = [];
  for (let slot = 0; slot < 5; slot++) {
    const r = random();
    let rarity: Subskill['rarity'] =
      r < SUBSKILL_RARITY_ODDS.gold ? 'gold' : r < SUBSKILL_RARITY_ODDS.gold + SUBSKILL_RARITY_ODDS.silver ? 'silver' : 'white';
    if (pools[rarity].length === 0) rarity = 'gold'; // only white can run out: a fifth white becomes gold
    const pool = pools[rarity];
    const [chosen] = pool.splice(Math.floor(random() * pool.length), 1);
    picked.push(chosen!.name);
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

/**
 * What a catch is measured against: the sorted values of thousands of random catches of its
 * species at the target level. Kept apart from rate() so Eureka Seed advice can score many
 * what-ifs against the same distribution.
 */
export interface RatingBasis {
  species: string;
  targetLevel: number;
  context: ProductionContext;
  focus: Metric[];
  sorted: Record<Metric, number[]>;
  samples: number;
  distinctBuilds: number;
}

/**
 * Random catches a grade compares against. Each is simulated for QUICK_DAYS with its own random
 * numbers, so their luck averages out; see engines/team-of-one.ts for how both were measured.
 */
export const RATING_SAMPLES = 1000;

export function ratingBasis(build: PokemonBuild, options: RatingOptions = {}): RatingBasis {
  const context = options.context ?? DEFAULT_CONTEXT;
  const targetLevel = Math.max(build.level, options.targetLevel ?? 60);
  const species = getSpecies(build.species);
  const eureka = isEureka(species);
  const samples = options.samples ?? RATING_SAMPLES;
  const opts = ingredientOptions(species);
  const random = seededRandom(options.seed ?? 20261211);

  // The catch's skill level before any Skill Level Up (at Lv 1 no subskill is unlocked):
  // random catches start from the same place and add their own Skill Level Ups.
  const baseSkillLevel = skillLevelAt(build, 1);

  const cache = new Map<string, Record<Metric, number>>();
  const values: Record<Metric, number[]> = { berry: [], ingredient: [], skill: [] };
  const slots = unlockedSubskillSlots(targetLevel);

  for (let i = 0; i < samples; i++) {
    const nature = natures.NATURES[Math.floor(random() * natures.NATURES.length)]!;
    const rolled = eureka ? rollEurekaSubskills(random) : rollSubskills(random);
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
      // Seeded by the build: the same build always gets the same luck, and different builds don't share it.
      const p = simulate(candidate, { context, quality: 'quick', seed: seedFrom(key) });
      result = { berry: metricValue(p, 'berry'), ingredient: metricValue(p, 'ingredient'), skill: metricValue(p, 'skill') };
      cache.set(key, result);
    }
    for (const m of METRICS) values[m].push(result[m]);
  }
  for (const m of METRICS) values[m].sort((a, b) => a - b);

  return {
    species: build.species,
    targetLevel,
    context,
    focus: focusFor(species.specialty),
    sorted: values,
    samples,
    distinctBuilds: cache.size,
  };
}

/** A day's production as the grade sees it: the average percentile over the focus metrics. */
export function scoreWith(basis: RatingBasis, production: Production): number {
  return basis.focus.reduce((s, m) => s + percentileOf(metricValue(production, m), basis.sorted[m]), 0) / basis.focus.length;
}

export function rateWith(basis: RatingBasis, build: PokemonBuild): Rating {
  const production = project(build, basis.targetLevel, { context: basis.context, quality: 'full' });
  const metrics = {} as Record<Metric, MetricRating>;
  for (const m of METRICS) {
    const sorted = basis.sorted[m];
    const value = metricValue(production, m);
    metrics[m] = {
      value,
      percentile: percentileOf(value, sorted),
      median: sorted[Math.floor(sorted.length / 2)] ?? 0,
      best: Math.max(value, sorted[sorted.length - 1] ?? 0),
    };
  }
  const { focus } = basis;
  const percentile = focus.reduce((s, m) => s + metrics[m].percentile, 0) / focus.length;
  return {
    targetLevel: basis.targetLevel,
    production,
    metrics,
    focus,
    percentile,
    grade: gradeFor(percentile),
    samples: basis.samples,
    distinctBuilds: basis.distinctBuilds,
  };
}

export function rate(build: PokemonBuild, options: RatingOptions = {}): Rating {
  return rateWith(ratingBasis(build, options), build);
}
