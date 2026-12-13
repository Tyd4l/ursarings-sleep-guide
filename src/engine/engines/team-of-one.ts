// A Pokémon's day from Neroli's Lab's team simulator, with a team of one: the replacement for
// engines/single.ts, ready for the day their single-Pokémon simulator is removed (see
// PRODUCTION_ENGINE in production.ts). Until then it's switched off, and tests/engines.test.ts
// checks that the two keep agreeing.
//
// The team simulator plays out real days with random help and skill timing, so a short run is a
// little noisy. Every run starts from the same random numbers, so catches compared against each
// other share their luck; 'quick' runs (for the thousands of random catches a grade compares
// against) are short, and 'full' runs (what's shown) are long.
import { calculateHelpSpeedBeforeEnergy, createPreGeneratedRandom, TeamSimulator } from 'nerolis-lab-sim';
import { berryPowerForLevel, ingredientSetToFloatFlat, ISLANDS, type IslandInstance, type TeamSettings } from 'sleepapi-common';
import { getSpecies, type SimulationOptions } from '../production';
import { teamMember } from '../team';
import { DEFAULT_CONTEXT, type IngredientOutput, type PokemonBuild, type Production } from '../types';

/**
 * Days per run: 'quick' for comparison catches, 'full' for what's shown. Measured on 2026-12-13:
 * 14-day runs grade the same as 28-day ones (within a point) in half the time; 350 days keeps a
 * shown day within a few percent. A grade then takes about half as long as with engines/single.ts.
 */
export const QUICK_DAYS = 14;
export const FULL_DAYS = 350;

const parseTime = (hhmm: string) => {
  const [hour = 0, minute = 0] = hhmm.split(':').map(Number);
  return { hour, minute, second: 0 };
};

/** An island with no favourite berries and no bonus: strength is computed below from plain berry values. */
const NEUTRAL_ISLAND: IslandInstance = { ...ISLANDS.find((i) => i.shortName === 'greengrass')!, areaBonus: 0, berries: [] };

export function simulateTeamOfOne(build: PokemonBuild, options: SimulationOptions = {}): Production {
  const ctx = options.context ?? DEFAULT_CONTEXT;
  const days = Math.max(1, Math.round(options.days ?? (options.quality === 'quick' ? QUICK_DAYS : FULL_DAYS)));
  const level = Math.max(1, Math.round(build.level));
  const pokemon = getSpecies(build.species);
  // Team bonuses from other members (ctx.helpingBonus, ctx.erb) would need team-mates: the app
  // always grades without them, so they're left out here.
  const settings: TeamSettings = {
    camp: ctx.camp,
    bedtime: parseTime(ctx.bedtime),
    wakeup: parseTime(ctx.wakeup),
    includeCooking: false,
    stockpiledIngredients: ingredientSetToFloatFlat([]),
    potSize: 0,
    island: NEUTRAL_ISLAND,
  };
  const member = teamMember({ id: 'solo', build: { ...build, level } }, ctx.camp);
  const rng = createPreGeneratedRandom();
  const simulator = new TeamSimulator({ settings, members: [member], iterations: days, rng });
  for (let i = 0; i < days; i++) simulator.simulate();
  const m = simulator.results().members[0]!;
  const a = m.advanced;

  // Berries, the Pokémon's own kind, skill berries included (as the single-Pokémon engine counts them).
  let berriesPerDay = 0;
  let berryStrength = 0;
  for (const set of m.produceTotal.berries) {
    if (set.berry.name !== pokemon.berry.name) continue;
    berriesPerDay += set.amount;
    berryStrength += set.amount * berryPowerForLevel(set.berry, set.level || level);
  }
  const ingredients: IngredientOutput[] = m.produceTotal.ingredients
    .filter((s) => s.amount > 0)
    .map((s) => ({ longName: s.ingredient.longName, perDay: s.amount, value: s.ingredient.value }));

  const skillLevel = Math.min(pokemon.skill.maxLevel, Math.max(1, build.skillLevel));
  const activation = Object.values(pokemon.skill.activations)[0];
  const helps = Math.max(1e-9, a.dayHelps + a.nightHelps);
  const activeSubskills = member.settings.subskills;

  return {
    level,
    helpInterval: calculateHelpSpeedBeforeEnergy({
      pokemon,
      level,
      nature: member.settings.nature,
      subskills: activeSubskills,
      teamHelpingBonus: ctx.helpingBonus,
      ribbonLevel: build.ribbon ?? 0,
      camp: ctx.camp,
    }),
    averageInterval: (a.dayPeriod.averageFrequency * a.dayHelps + a.nightPeriod.averageFrequency * a.nightHelps) / helps,
    averageEnergy: (a.dayPeriod.averageEnergy * a.dayHelps + a.nightPeriod.averageEnergy * a.nightHelps) / helps,
    helpsPerDay: a.totalHelps,
    dayHelps: a.dayHelps,
    nightHelps: a.nightHelps,
    sneakySnackHelps: a.nightHelpsAfterSS,
    ingredientChance: a.ingredientPercentage,
    skillChance: a.skillPercentage,
    carryLimit: a.carrySize,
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
      triggersPerDay: m.skillProcs,
      effectEach: activation ? activation.amount({ skillLevel }) : 1,
      unit: activation?.unit ?? 'trigger',
    },
  };
}
