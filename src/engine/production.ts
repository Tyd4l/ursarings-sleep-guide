// A Pokémon's average day, from Neroli's Lab's single-Pokémon simulator (vendor/nerolis-lab-sim).
// This file only translates: our PokemonBuild in, their simulation, a flat Production out.
import { calculateHelpSpeedBeforeEnergy, setupAndRunProductionSimulation, type ProductionStats } from 'nerolis-lab-sim';
import {
  CarrySizeUtils,
  COMPLETE_POKEDEX,
  HelperBoost,
  MEALS_IN_DAY,
  Metronome,
  SkillCopy,
  berryPowerForLevel,
  ingredient as ingredientData,
  nature as natures,
  subskill as subskills,
  type IngredientSet,
  type Pokemon,
} from 'sleepapi-common';
import { DEFAULT_CONTEXT, type IngredientOutput, type PokemonBuild, type Production, type ProductionContext } from './types';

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

/**
 * The species as it works on its own. Some skills have a second effect that only applies next to a
 * partner, e.g. Minun's and Toxtricity (Low Key)'s "Minus" restores energy when paired with Plusle
 * or Toxtricity (Amped). We simulate one Pokémon alone, so that paired effect is left out. (The
 * older simulator also can't read it: it looks for an energy effect under one fixed name.) Team
 * planning will count it.
 */
const soloSpecies = new Map<string, Pokemon>();
function solo(p: Pokemon): Pokemon {
  const cached = soloSpecies.get(p.name);
  if (cached) return cached;
  const entries = Object.entries(p.skill.activations);
  const pairedOnly = entries.filter(([key, a]) => a.unit === 'energy' && key !== 'energy');
  let result = p;
  if (pairedOnly.length) {
    const kept = Object.fromEntries(entries.filter((e) => !pairedOnly.includes(e)));
    const skill = Object.create(p.skill, { activations: { value: kept, enumerable: true } }) as Pokemon['skill'];
    result = { ...p, skill };
  }
  soloSpecies.set(p.name, result);
  return result;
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

const parseTime = (hhmm: string) => {
  const [hour = 0, minute = 0] = hhmm.split(':').map(Number);
  return { hour, minute, second: 0 };
};

export interface SimulationOptions {
  context?: ProductionContext;
  /** Only used by energy skills, Metronome and Disguise, whose triggers change the day. */
  monteCarloIterations?: number;
}

/** One average day at the build's own level. Every ingredient slot unlocked at that level must be known. */
export function simulate(build: PokemonBuild, options: SimulationOptions = {}): Production {
  const ctx = options.context ?? DEFAULT_CONTEXT;
  const pokemon = solo(getSpecies(build.species));
  const nature = getNature(build.nature);
  const level = Math.max(1, Math.round(build.level));
  // By slot, so an empty Eureka slot never shifts a later subskill into an earlier unlock.
  const activeSubskills = new Set(build.subskills.slice(0, unlockedSubskillSlots(level)).filter(Boolean));

  const options3 = ingredientOptions(pokemon);
  const ingredientList: IngredientSet[] = [];
  for (let slot = 0; slot < unlockedIngredientSlots(level); slot++) {
    const index = build.ingredients[slot];
    if (index === null || index === undefined) throw new Error(`Ingredient slot ${slot + 1} is unknown at level ${level}`);
    if (index === EMPTY_SLOT && slot > 0) {
      ingredientList.push({ amount: 0, ingredient: ingredientData.LOCKED_INGREDIENT });
      continue;
    }
    const set = options3[slot]?.[index];
    if (!set) throw new Error(`${pokemon.name} has no ingredient option ${index} at slot ${slot + 1}`);
    ingredientList.push(set);
  }

  const skillLevel = Math.min(pokemon.skill.maxLevel, Math.max(1, build.skillLevel));
  const canRollHelperBoost = pokemon.skill.is(HelperBoost) || pokemon.skill.is(Metronome) || pokemon.skill.isOrModifies(SkillCopy);
  const input: ProductionStats = {
    level,
    ribbon: build.ribbon ?? 0,
    nature,
    subskills: activeSubskills,
    skillLevel,
    inventoryLimit: CarrySizeUtils.baseCarrySize(pokemon),
    e4eProcs: 0,
    e4eLevel: 1,
    cheer: 0,
    extraHelpful: 0,
    helperBoostProcs: 0,
    helperBoostUnique: canRollHelperBoost ? 1 : 0,
    helperBoostLevel: 1,
    helpingBonus: ctx.helpingBonus,
    camp: ctx.camp,
    erb: ctx.erb,
    incense: ctx.incense,
    mainBedtime: parseTime(ctx.bedtime),
    mainWakeup: parseTime(ctx.wakeup),
  };

  const { detailedProduce, summary } = setupAndRunProductionSimulation({
    pokemonSet: { pokemon, ingredientList },
    input,
    monteCarloIterations: options.monteCarloIterations ?? 500,
  });

  // Berries (skill berries come back at level 0: they're the Pokémon's own level).
  let berriesPerDay = 0;
  let berryStrength = 0;
  for (const set of detailedProduce.produce.berries) {
    if (set.berry.name !== pokemon.berry.name) continue;
    berriesPerDay += set.amount;
    berryStrength += set.amount * berryPowerForLevel(set.berry, set.level || level);
  }

  // The simulator reports ingredients per meal; we want per day.
  const ingredients: IngredientOutput[] = detailedProduce.produce.ingredients
    .filter((s) => s.amount > 0)
    .map((s) => ({ longName: s.ingredient.longName, perDay: s.amount * MEALS_IN_DAY, value: s.ingredient.value }));

  const activation = Object.values(pokemon.skill.activations)[0];

  return {
    level,
    helpInterval: calculateHelpSpeedBeforeEnergy({
      pokemon,
      level,
      nature,
      subskills: activeSubskills,
      teamHelpingBonus: ctx.helpingBonus,
      ribbonLevel: build.ribbon ?? 0,
      camp: ctx.camp,
    }),
    averageInterval: summary.averageFrequency,
    averageEnergy: summary.averageEnergy,
    helpsPerDay: (detailedProduce.dayHelps ?? 0) + (detailedProduce.nightHelps ?? 0),
    dayHelps: detailedProduce.dayHelps ?? 0,
    nightHelps: detailedProduce.nightHelps ?? 0,
    sneakySnackHelps: summary.helpsAfterSS,
    ingredientChance: summary.ingredientPercentage,
    skillChance: summary.skillPercentage,
    carryLimit: summary.carrySize,
    berry: {
      name: pokemon.berry.name,
      perDay: berriesPerDay,
      strengthEach: berryPowerForLevel(pokemon.berry, level),
      strengthPerDay: berryStrength,
    },
    ingredients,
    ingredientsPerDay: ingredients.reduce((s, i) => s + i.perDay, 0),
    ingredientValuePerDay: ingredients.reduce((s, i) => s + i.perDay * i.value, 0),
    skill: {
      name: pokemon.skill.name,
      level: skillLevel,
      triggersPerDay: summary.skillProcs,
      effectEach: activation ? activation.amount({ skillLevel }) : 1,
      unit: activation?.unit ?? 'trigger',
    },
  };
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
