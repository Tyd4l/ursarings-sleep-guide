// A Pokémon's day from Neroli's Lab's team simulator with a team of one (the Weekly Team runs the
// same simulator with up to five). It plays out real days, help by help, so every run carries
// luck: skill triggers above all, a few a day, come out high or low by chance. Two things keep
// grades steady:
// - Each run draws its own random numbers (randomStream), seeded by the build. The random catches
//   a grade compares against don't share their luck, so it averages out across them.
// - 'quick' runs (those random catches) are kept short; 'full' runs (the catch itself and its
//   explanations) are long, so what's shown carries almost none.
import { calculateHelpSpeedBeforeEnergy, TeamSimulator } from 'nerolis-lab-sim';
import '../speedups'; // faster runs, same results
import {
  berryPowerForLevel,
  ingredientSetToFloatFlat,
  ISLANDS,
  type IslandInstance,
  type MemberProduction,
  type TeamMember,
  type TeamSettings,
} from 'sleepapi-common';
import { getSpecies, type SimulationOptions } from '../production';
import { randomStream } from '../random';
import { teamMember } from '../team';
import { DEFAULT_CONTEXT, type IngredientOutput, type PokemonBuild, type Production, type ProductionContext } from '../types';

/**
 * Days per run, measured on 2026-12-14 on a real Den of 58 against runs ten times as long:
 * - QUICK_DAYS, for the random catches a grade compares against (RATING_SAMPLES of them, in
 *   rating.ts): their luck averages out across them, and 56 days keeps grades within about a
 *   point of 700-day runs (3 at most, for skill specialists).
 * - FULL_DAYS, for the catch itself and its explanations: a skill specialist's grade still moves
 *   by about 3 points between 1,400-day runs, and half that at 5,600 days.
 */
export const QUICK_DAYS = 56;
export const FULL_DAYS = 5600;

const parseTime = (hhmm: string) => {
  const [hour = 0, minute = 0] = hhmm.split(':').map(Number);
  return { hour, minute, second: 0 };
};

/** An island with no favourite berries and no bonus: strength is computed below from plain berry values. */
const NEUTRAL_ISLAND: IslandInstance = { ...ISLANDS.find((i) => i.shortName === 'greengrass')!, areaBonus: 0, berries: [] };

export function simulateTeamOfOne(build: PokemonBuild, options: SimulationOptions = {}): Production {
  const days = Math.max(1, Math.round(options.days ?? (options.quality === 'quick' ? QUICK_DAYS : FULL_DAYS)));
  return simulateTeamOfOneAt(build, options, [days])[0]!;
}

/**
 * One run, read at several lengths (days simulated so far, in increasing order): the first reading
 * is exactly a run of that length. Reading collects the night's stored skill triggers early, so
 * later readings only behave like runs of their length, luck aside. For checking run lengths
 * (tests/support/precision.ts); the app reads each run once.
 */
export function simulateTeamOfOneAt(build: PokemonBuild, options: SimulationOptions, checkpoints: number[]): Production[] {
  const ctx = options.context ?? DEFAULT_CONTEXT;
  const level = Math.max(1, Math.round(build.level));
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
  const rng = randomStream(options.seed ?? 1);
  const last = checkpoints[checkpoints.length - 1]!;
  const simulator = new TeamSimulator({ settings, members: [member], iterations: last, rng });
  const readings: Production[] = [];
  for (let day = 1; day <= last; day++) {
    simulator.simulate();
    if (checkpoints.includes(day)) readings.push(toProduction(simulator.results().members[0]!, build, member, level, ctx));
  }
  return readings;
}

function toProduction(
  m: MemberProduction,
  build: PokemonBuild,
  member: TeamMember,
  level: number,
  ctx: ProductionContext,
): Production {
  const pokemon = getSpecies(build.species);
  const a = m.advanced;

  // Berries of the Pokémon's own kind, skill berries included.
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
