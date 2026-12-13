// Grades a catch against every way its species could have rolled: thousands of random catches
// (nature, subskills, ingredient picks) at the same target level, simulated the same way.
// Eureka Seed species (Mew, Darkrai…) are graded against fully seeded ones instead.
import { BerryBurstDisguise, Metronome, nature as natures, subskill as subskills, type Subskill } from 'sleepapi-common';
import { gradeFor, type Grade } from '@/data/grades';
import { getSpecies, ingredientOptions, isEureka, project, simulate, skillLevelAt, unlockedSubskillSlots } from './production';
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
  /** Monte Carlo iterations a projection of this species needs. */
  iterations: number;
}

export function ratingBasis(build: PokemonBuild, options: RatingOptions = {}): RatingBasis {
  const context = options.context ?? DEFAULT_CONTEXT;
  const targetLevel = Math.max(build.level, options.targetLevel ?? 60);
  const species = getSpecies(build.species);
  const eureka = isEureka(species);
  // Energy skills, Metronome and Disguise are simulated by Monte Carlo (their triggers change the
  // day itself), which is ~7× slower: fewer random catches, fewer iterations each.
  const slowSkill = species.skill.hasUnit('energy') || species.skill.is(Metronome) || species.skill.is(BerryBurstDisguise);
  // Fully seeded Eureka Pokémon almost never repeat (every subskill equally likely, 8 ingredients a
  // slot), so nothing is saved by the cache: 1,000 of them keep the grade within a point or two.
  const samples = options.samples ?? (eureka ? 1000 : slowSkill ? 1500 : 3000);
  const sampleIterations = slowSkill ? 12 : 30;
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
      const p = simulate(candidate, { context, monteCarloIterations: sampleIterations, quality: 'quick' });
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
    iterations: slowSkill ? 500 : 30,
  };
}

/** A day's production as the grade sees it: the average percentile over the focus metrics. */
export function scoreWith(basis: RatingBasis, production: Production): number {
  return basis.focus.reduce((s, m) => s + percentileOf(metricValue(production, m), basis.sorted[m]), 0) / basis.focus.length;
}

export function rateWith(basis: RatingBasis, build: PokemonBuild): Rating {
  const production = project(build, basis.targetLevel, { context: basis.context, monteCarloIterations: 500, quality: 'full' });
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
