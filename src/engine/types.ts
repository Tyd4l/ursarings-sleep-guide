// What the engine takes in and gives back. Names of species, natures and subskills are
// Neroli's Lab's (e.g. 'BEWEAR', 'Quiet', 'Helping Speed M').

/** One Pokémon as the game shows it. */
export interface PokemonBuild {
  species: string;
  level: number;
  nature: string;
  /** Up to five subskill names, in slot order (unlocked at Lv 10, 25, 50, 70, 80). */
  subskills: string[];
  /**
   * Which option the Pokémon rolled at each ingredient slot (Lv 1 / 30 / 60), as an index into
   * the species' option list. `null` means unknown (entries saved before 0.4 left later slots
   * blank): projections average over every option it could roll. EMPTY_SLOT (-1) is a Eureka Seed
   * slot not filled yet (Mew, Darkrai…).
   */
  ingredients: [number | null, number | null, number | null];
  /** Main skill level as shown in the game (includes any unlocked Skill Level Up subskills). */
  skillLevel: number;
  /** Sleep-time ribbon, 0–4. */
  ribbon?: number;
}

/** Everything about the week and the team that isn't the Pokémon itself. */
export interface ProductionContext {
  bedtime: string; // 'HH:MM'
  wakeup: string;
  camp: boolean;
  /** Other team members with Helping Bonus (the Pokémon's own is counted automatically). */
  helpingBonus: number;
  /** Other team members with Energy Recovery Bonus. */
  erb: number;
  incense: boolean;
}

/** Defaults match the user's own schedule; Settings can change the sleep times. */
export const DEFAULT_CONTEXT: ProductionContext = {
  bedtime: '03:00',
  wakeup: '10:00',
  camp: false,
  helpingBonus: 0,
  erb: 0,
  incense: false,
};

export interface IngredientOutput {
  longName: string;
  perDay: number;
  /** Neroli's Lab's ingredient value (its strength when cooked), per unit. */
  value: number;
}

/** A day of production, averaged. */
export interface Production {
  level: number;
  /** Seconds between helps before energy is applied, and the day's actual average. */
  helpInterval: number;
  averageInterval: number;
  averageEnergy: number;
  helpsPerDay: number;
  dayHelps: number;
  nightHelps: number;
  /** Night helps made with a full inventory: berries go to Snorlax, ingredients are lost. */
  sneakySnackHelps: number;
  ingredientChance: number;
  skillChance: number;
  carryLimit: number;
  berry: { name: string; perDay: number; strengthEach: number; strengthPerDay: number };
  ingredients: IngredientOutput[];
  ingredientsPerDay: number;
  ingredientValuePerDay: number;
  skill: {
    name: string;
    level: number;
    triggersPerDay: number;
    /** The skill's main effect at this level (e.g. strength for Charge Strength), per trigger. */
    effectEach: number;
    unit: string;
  };
}

/** The three things a Pokémon can be good at. */
export type Metric = 'berry' | 'ingredient' | 'skill';

export const metricValue = (p: Production, m: Metric) =>
  m === 'berry' ? p.berry.strengthPerDay : m === 'ingredient' ? p.ingredientValuePerDay : p.skill.triggersPerDay * p.skill.effectEach;
