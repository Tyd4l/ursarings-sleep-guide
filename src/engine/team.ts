// A team's week, from Neroli's Lab's team simulator (vendor/nerolis-lab-sim): up to five
// Pokémon helping together day after day, with energy, team skills, Snorlax's favourite berries,
// Expert mode and cooking. This file only translates our builds and week settings into theirs,
// the way their backend does (controllers/calculator/production.controller.ts).
import { CookingState, createPreGeneratedRandom, TeamSimulator, type UserRecipes } from 'nerolis-lab-sim';
import './speedups'; // faster runs, same results
import {
  berry as berries,
  CarrySizeUtils,
  calculateRecipeValue,
  curry,
  dessert,
  flatToIngredientSet,
  getIsland,
  ingredient as ingredientData,
  ingredientSetToFloatFlat,
  MAX_POT_SIZE,
  MAX_RECIPE_LEVEL,
  salad,
  type Berry,
  type ExpertRandomBonusType,
  type IngredientSet,
  type IslandInstance,
  type IslandShortName,
  type RecipeFlat,
  type TeamMember,
  type TeamSettings,
} from 'sleepapi-common';
import { EMPTY_SLOT, getNature, getSpecies, ingredientOptions, INGREDIENT_UNLOCK_LEVELS, unlockedSubskillSlots } from './production';
import { DEFAULT_CONTEXT, type PokemonBuild, type ProductionContext } from './types';

export type Dish = 'curry' | 'salad' | 'dessert';

/** What the week looks like: where Snorlax is, what it likes, what's cooking. */
export interface WeekSettings {
  island: IslandShortName;
  /** Favourite berry names. Fixed for most islands; chosen each week on Greengrass Isle. */
  favorites: string[];
  /** Expert islands only: the main favourite, two sub-favourites and the week's random bonus. */
  expert?: { main: string; subs: string[]; bonus: ExpertRandomBonusType };
  dish: Dish;
  potSize: number;
  /** One level for every recipe (the game levels each recipe on its own). */
  recipeLevel: number;
  /** The island's research bonus, in % (it scales all strength, so it never changes the ranking). */
  areaBonus: number;
}

export const DEFAULT_WEEK: WeekSettings = {
  island: 'cyan',
  favorites: ['ORAN', 'PAMTRE', 'PECHA'],
  dish: 'curry',
  potSize: 57,
  recipeLevel: 30,
  areaBonus: 0,
};

export interface TeamCandidate {
  id: string;
  build: PokemonBuild;
}

export interface MemberWeek {
  id: string;
  /** Strength per week from its berries (favourite bonus included) and from its skill. */
  berryStrength: number;
  skillStrength: number;
  /** Ingredients per week, and their cooking value (before recipe bonuses). */
  ingredients: { longName: string; perWeek: number }[];
  ingredientValue: number;
  skillProcsPerDay: number;
  helpsPerDay: number;
  /** Energy and extra helps it gives the rest of the team, per day. */
  teamEnergy: number;
  teamHelps: number;
  favoredBerry: boolean;
}

export interface TeamWeek {
  /** Strength per week: berries + skills + the week's dish. */
  total: number;
  berries: number;
  skills: number;
  cooking: number;
  /** The dishes cooked most, per week. */
  dishes: { name: string; perWeek: number }[];
  members: MemberWeek[];
}

const ISLAND_NAMES = new Set<string>(['greengrass', 'cyan', 'taupe', 'snowdrop', 'lapis', 'powerplant', 'amber', 'GGEX', 'CBEX']);
const BERRY_BY_NAME = new Map(berries.BERRIES.map((b) => [b.name, b]));
export function getBerry(name: string): Berry {
  const b = BERRY_BY_NAME.get(name);
  if (!b) throw new Error(`Unknown berry ${name}`);
  return b;
}

export function islandFor(week: WeekSettings): IslandInstance {
  if (!ISLAND_NAMES.has(week.island)) throw new Error(`Unknown island ${week.island}`);
  const area = getIsland(week.island);
  if (area.expert) {
    const expert = week.expert;
    const main = expert ? getBerry(expert.main) : undefined;
    const subs = expert ? expert.subs.map(getBerry) : [];
    return {
      ...area,
      areaBonus: week.areaBonus,
      berries: main ? [main, ...subs] : [],
      expertMode: main ? { mainFavoriteBerry: main, subFavoriteBerries: subs, randomBonus: expert!.bonus } : undefined,
    };
  }
  // Fixed favourites come from the island; Greengrass Isle's are this week's picks.
  const fixed = area.berries.length ? area.berries : week.favorites.map(getBerry);
  return { ...area, areaBonus: week.areaBonus, berries: fixed };
}

/** Every recipe at one level, best first, as Neroli's Lab prepares a user's recipes. */
export function recipesAt(level: number): UserRecipes {
  const lv = Math.min(MAX_RECIPE_LEVEL, Math.max(1, Math.round(level)));
  const prepare = (list: RecipeFlat[]) =>
    list
      .map((r) => ({ ...r, level: lv, valueMax: calculateRecipeValue({ bonus: r.bonus, ingredients: flatToIngredientSet(r.ingredients), level: lv }) }))
      .sort((a, b) => b.valueMax - a.valueMax);
  return { curries: prepare(curry.CURRIES_FLAT), salads: prepare(salad.SALADS_FLAT), desserts: prepare(dessert.DESSERTS_FLAT) };
}

const parseTime = (hhmm: string) => {
  const [hour = 0, minute = 0] = hhmm.split(':').map(Number);
  return { hour, minute, second: 0 };
};

export function teamSettings(week: WeekSettings, context: ProductionContext = DEFAULT_CONTEXT): TeamSettings {
  return {
    camp: context.camp,
    bedtime: parseTime(context.bedtime),
    wakeup: parseTime(context.wakeup),
    includeCooking: true,
    stockpiledIngredients: ingredientSetToFloatFlat([]),
    potSize: Math.min(MAX_POT_SIZE * 2, Math.max(1, Math.round(week.potSize))),
    island: islandFor(week),
  };
}

/** One of our builds as a team member, at its own level (the simulator mutates it: make a fresh one per run). */
export function teamMember(candidate: TeamCandidate, camp: boolean): TeamMember {
  const { build } = candidate;
  const pokemon = getSpecies(build.species);
  const opts = ingredientOptions(pokemon);
  const level = Math.max(1, Math.round(build.level));
  const ingredientList: IngredientSet[] = [];
  for (let slot = 0; slot < 3 && level >= INGREDIENT_UNLOCK_LEVELS[slot]!; slot++) {
    const index = build.ingredients[slot];
    if (index === EMPTY_SLOT) ingredientList.push({ amount: 0, ingredient: ingredientData.LOCKED_INGREDIENT });
    else if (index === null || index === undefined) ingredientList.push(opts[slot]![0]!); // unknown: the first option
    else ingredientList.push(opts[slot]![index]!);
  }
  const subskills = new Set(build.subskills.slice(0, unlockedSubskillSlots(level)).filter(Boolean));
  return {
    pokemonWithIngredients: { pokemon, ingredientList },
    settings: {
      level,
      ribbon: build.ribbon ?? 0,
      carrySize: CarrySizeUtils.calculateCarrySize({
        baseWithEvolutions: CarrySizeUtils.baseCarrySize(pokemon),
        subskillsLevelLimited: subskills,
        ribbon: build.ribbon ?? 0,
        camp,
      }),
      nature: getNature(build.nature),
      skillLevel: Math.min(build.skillLevel, pokemon.skill.maxLevel),
      subskills,
      externalId: candidate.id,
      sneakySnacking: false,
    },
  };
}

export interface TeamRunOptions {
  context?: ProductionContext;
  /** Days simulated (a multiple of 7 keeps whole weeks of cooking). */
  days?: number;
  /** Prepared recipes, when many teams are compared at one recipe level. */
  recipes?: UserRecipes;
}

const DISH_KEY = { curry: 'curry', salad: 'salad', dessert: 'dessert' } as const;

/**
 * A team's average week. Every run starts from the same random numbers, so teams compare fairly,
 * and members always go in in the same order (by id): the order changes which random number each
 * one draws, which would move the same team's result by a percent or so.
 */
export function simulateTeam(team: TeamCandidate[], week: WeekSettings, options: TeamRunOptions = {}): TeamWeek {
  if (!team.length) return { total: 0, berries: 0, skills: 0, cooking: 0, dishes: [], members: [] };
  const candidates = [...team].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const context = options.context ?? DEFAULT_CONTEXT;
  const days = options.days ?? 350;
  const settings = teamSettings(week, context);
  const rng = createPreGeneratedRandom();
  const cookingState = new CookingState(settings, options.recipes ?? recipesAt(week.recipeLevel), rng);
  const members = candidates.map((c) => teamMember(c, context.camp));
  const simulator = new TeamSimulator({ settings, members, cookingState, iterations: days, rng });
  for (let i = 0; i < days; i++) simulator.simulate();
  const result = simulator.results();

  const favored = new Set(settings.island.berries.map((b) => b.name));
  const memberWeeks: MemberWeek[] = result.members.map((m) => {
    const ingredients = m.produceTotal.ingredients
      .filter((s) => s.amount > 0)
      .map((s) => ({ longName: s.ingredient.longName, perWeek: s.amount * 7, value: s.ingredient.value }));
    return {
      id: m.externalId,
      berryStrength: m.strength.berries.total * 7,
      skillStrength: m.strength.skill.total * 7,
      ingredients: ingredients.map(({ longName, perWeek }) => ({ longName, perWeek })),
      ingredientValue: ingredients.reduce((s, i) => s + i.perWeek * i.value, 0),
      skillProcsPerDay: m.skillProcs,
      helpsPerDay: m.advanced.totalHelps,
      teamEnergy: m.advanced.teamSupport.energy,
      teamHelps: m.advanced.teamSupport.helps,
      favoredBerry: favored.has(getSpecies(candidates.find((c) => c.id === m.externalId)!.build.species).berry.name),
    };
  });

  const dishResult = result.cooking?.[DISH_KEY[week.dish]];
  const cooking = dishResult?.weeklyStrength ?? 0;
  const dishes = (dishResult?.cookedRecipes ?? [])
    .map((r) => ({ name: r.recipe.displayName, perWeek: (r.count / days) * 7 }))
    .filter((d) => d.perWeek >= 0.05)
    .sort((a, b) => b.perWeek - a.perWeek);
  const berriesTotal = memberWeeks.reduce((s, m) => s + m.berryStrength, 0);
  const skills = memberWeeks.reduce((s, m) => s + m.skillStrength, 0);
  return { total: berriesTotal + skills + cooking, berries: berriesTotal, skills, cooking, dishes, members: memberWeeks };
}
