// A Pokémon's day from Neroli's Lab's single-Pokémon simulator (setupAndRunProductionSimulation).
// They've marked it for removal in their "Sleep API 2.0"; engines/team-of-one.ts is ready to take
// over (see PRODUCTION_ENGINE in production.ts). This is the only file that uses it.
import { calculateHelpSpeedBeforeEnergy, setupAndRunProductionSimulation, type ProductionStats } from 'nerolis-lab-sim';
import {
  CarrySizeUtils,
  HelperBoost,
  MEALS_IN_DAY,
  Metronome,
  SkillCopy,
  berryPowerForLevel,
  ingredient as ingredientData,
  type IngredientSet,
  type Pokemon,
} from 'sleepapi-common';
import {
  EMPTY_SLOT,
  getNature,
  getSpecies,
  ingredientOptions,
  unlockedIngredientSlots,
  unlockedSubskillSlots,
  type SimulationOptions,
} from '../production';
import { DEFAULT_CONTEXT, type IngredientOutput, type PokemonBuild, type Production } from '../types';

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

const parseTime = (hhmm: string) => {
  const [hour = 0, minute = 0] = hhmm.split(':').map(Number);
  return { hour, minute, second: 0 };
};

/** One average day at the build's own level. Every ingredient slot unlocked at that level must be known. */
export function simulateSingle(build: PokemonBuild, options: SimulationOptions = {}): Production {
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
