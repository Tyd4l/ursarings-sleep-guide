// A Pokémon's average day, and the game rules around it (slots, unlock levels, skill levels).
// The day itself comes from one of two Neroli's Lab simulators, chosen by PRODUCTION_ENGINE below:
// engines/single.ts or engines/team-of-one.ts. Both only translate: our PokemonBuild in, a flat
// Production out.
import {
  COMPLETE_POKEDEX,
  ingredient as ingredientData,
  nature as natures,
  subskill as subskills,
  type IngredientSet,
  type Pokemon,
} from 'sleepapi-common';
import { simulateSingle } from './engines/single';
import { simulateTeamOfOne } from './engines/team-of-one';
import type { IngredientOutput, PokemonBuild, Production, ProductionContext } from './types';

export const SUBSKILL_UNLOCK_LEVELS = [10, 25, 50, 70, 80] as const;
export const INGREDIENT_UNLOCK_LEVELS = [1, 30, 60] as const;

/**
 * An ingredient slot a Eureka Seed hasn't filled yet (see isEureka). The simulator treats it the
 * way Neroli's Lab does: as a slot that isn't unlocked, so the filled slots share every ingredient help.
 */
export const EMPTY_SLOT = -1;

const SPECIES = new Map(COMPLETE_POKEDEX.map((p) => [p.name, p]));
const NATURES = new Map(natures.NATURES.map((n) => [n.name, n]));

export function getSpecies(name: string): Pokemon {
  const p = SPECIES.get(name);
  if (!p) throw new Error(`Unknown species ${name}`);
  return p;
}

export function getNature(name: string) {
  const n = NATURES.get(name);
  if (!n) throw new Error(`Unknown nature ${name}`);
  return n;
}

/**
 * Mythical Pokémon such as Mew and Darkrai arrive with empty slots and grow through Eureka Seeds:
 * each seed fills (or re-rolls) one ingredient or subskill slot of the player's choosing, lower
 * slots first, with a random pick from the species' pool. Neroli's Lab marks these species with a
 * "Locked" option in their later ingredient slots, so new ones are recognised from the data.
 */
export function isEureka(p: Pokemon): boolean {
  return [...p.ingredient30, ...p.ingredient60].some((s) => s.ingredient.name === ingredientData.LOCKED_INGREDIENT.name);
}

/** The options a species can roll at each ingredient slot (Lv 1, 30, 60). */
export function ingredientOptions(p: Pokemon): [IngredientSet[], IngredientSet[], IngredientSet[]] {
  const real = (list: IngredientSet[]) => list.filter((s) => s.amount > 0);
  return [real(p.ingredient0), real(p.ingredient30), real(p.ingredient60)];
}

export const unlockedSubskillSlots = (level: number) => SUBSKILL_UNLOCK_LEVELS.filter((l) => level >= l).length;
export const unlockedIngredientSlots = (level: number) => INGREDIENT_UNLOCK_LEVELS.filter((l) => level >= l).length;

/** Main skill levels added by the Skill Level Up subskills unlocked at this level. */
export function skillLevelBonus(subskillNames: string[], level: number) {
  return subskillNames.slice(0, unlockedSubskillSlots(level)).reduce((sum, name) => {
    if (name === subskills.SKILL_LEVEL_UP_M.name) return sum + subskills.SKILL_LEVEL_UP_M.amount;
    if (name === subskills.SKILL_LEVEL_UP_S.name) return sum + subskills.SKILL_LEVEL_UP_S.amount;
    return sum;
  }, 0);
}

/** The skill level the game would show at another level, as Skill Level Up subskills unlock. */
export function skillLevelAt(build: PokemonBuild, level: number): number {
  const p = getSpecies(build.species);
  const base = build.skillLevel - skillLevelBonus(build.subskills, build.level);
  return Math.min(p.skill.maxLevel, Math.max(1, base + skillLevelBonus(build.subskills, level)));
}

export interface SimulationOptions {
  context?: ProductionContext;
  /** The single-Pokémon simulator: Monte Carlo runs, for energy skills, Metronome and Disguise only. */
  monteCarloIterations?: number;
  /**
   * The team-of-one engine: how long to simulate. 'quick' for the thousands of random catches a
   * grade compares against, 'full' for what's shown. (The single-Pokémon simulator ignores it.)
   */
  quality?: 'quick' | 'full';
  /** The team-of-one engine: days to simulate, overriding `quality`. */
  days?: number;
}

/**
 * THE SWITCH. Which simulator works out a Pokémon's day for grading, the Den and the Dex:
 *   'single': Neroli's Lab's single-Pokémon simulator (engines/single.ts), used since step 1.
 *   'team':   their team simulator with a team of one (engines/team-of-one.ts), kept ready for the
 *             day the single-Pokémon one is removed upstream. tests/engines.test.ts compares the
 *             two every time the tests run, the weekly data sync included.
 * Switching over is described in MAINTENANCE.md ("If the single-Pokémon simulator disappears").
 */
export const PRODUCTION_ENGINE: ProductionEngine = 'single';
export type ProductionEngine = 'single' | 'team';

let engine: ProductionEngine = PRODUCTION_ENGINE;
/** For tests that compare the two engines. The app always runs PRODUCTION_ENGINE. */
export function useProductionEngine(e: ProductionEngine) {
  engine = e;
}
export const currentProductionEngine = () => engine;

/** One average day at the build's own level. Every ingredient slot unlocked at that level must be known. */
export function simulate(build: PokemonBuild, options: SimulationOptions = {}): Production {
  return engine === 'team' ? simulateTeamOfOne(build, options) : simulateSingle(build, options);
}

/** Averages several days (used when ingredient picks are still unknown). */
export function averageProductions(list: Production[]): Production {
  const first = list[0];
  if (!first) throw new Error('Nothing to average');
  if (list.length === 1) return first;
  const mean = (f: (p: Production) => number) => list.reduce((s, p) => s + f(p), 0) / list.length;
  const byName = new Map<string, IngredientOutput>();
  for (const p of list) {
    for (const i of p.ingredients) {
      const acc = byName.get(i.longName) ?? { ...i, perDay: 0 };
      acc.perDay += i.perDay / list.length;
      byName.set(i.longName, acc);
    }
  }
  const ingredients = [...byName.values()];
  return {
    ...first,
    averageInterval: mean((p) => p.averageInterval),
    averageEnergy: mean((p) => p.averageEnergy),
    helpsPerDay: mean((p) => p.helpsPerDay),
    dayHelps: mean((p) => p.dayHelps),
    nightHelps: mean((p) => p.nightHelps),
    sneakySnackHelps: mean((p) => p.sneakySnackHelps),
    berry: { ...first.berry, perDay: mean((p) => p.berry.perDay), strengthPerDay: mean((p) => p.berry.strengthPerDay) },
    ingredients,
    ingredientsPerDay: mean((p) => p.ingredientsPerDay),
    ingredientValuePerDay: mean((p) => p.ingredientValuePerDay),
    skill: { ...first.skill, triggersPerDay: mean((p) => p.skill.triggersPerDay) },
  };
}

/**
 * The build's day at a target level: skill level follows Skill Level Up subskills as they unlock,
 * and ingredient slots that haven't unlocked yet are averaged over everything they could roll.
 */
export function project(build: PokemonBuild, targetLevel: number, options: SimulationOptions = {}): Production {
  const level = Math.max(build.level, targetLevel);
  const opts = ingredientOptions(getSpecies(build.species));
  const choices: number[][] = [0, 1, 2].map((slot) => {
    if (slot >= unlockedIngredientSlots(level)) return [0];
    const known = build.ingredients[slot];
    return known === null || known === undefined ? opts[slot]!.map((_, i) => i) : [known];
  });
  const builds: PokemonBuild[] = [];
  for (const a of choices[0]!) for (const b of choices[1]!) for (const c of choices[2]!) {
    builds.push({ ...build, level, skillLevel: skillLevelAt(build, level), ingredients: [a, b, c] });
  }
  return averageProductions(builds.map((b) => simulate(b, options)));
}
