// Where a Eureka Seed is best spent. A seed fills the next empty ingredient or subskill slot, or
// re-rolls one already filled; the result is drawn at random from the species' pool, every
// option equally likely (Pokébip). After a re-roll the game shows the new pick before it's
// confirmed, so a worse one can be turned down (the seed then becomes 40 candies): a re-roll
// can only gain, and is worth the average of "the better of old and new".
import { EMPTY_SLOT, getSpecies, ingredientOptions, INGREDIENT_UNLOCK_LEVELS, project, skillLevelBonus, SUBSKILL_UNLOCK_LEVELS } from './production';
import { EUREKA_SUBSKILL_POOL, scoreWith, type RatingBasis } from './rating';
import type { PokemonBuild } from './types';

export interface SeedOption {
  action: 'fill' | 'reroll';
  target: 'subskill' | 'ingredient';
  /** 0-based slot, and the level it unlocks at. */
  slot: number;
  unlockLevel: number;
  /** What the slot holds now (re-rolls only): a subskill name or an ingredient's long name. */
  current?: string;
  /** Expected score after the seed (0–100, like the grade), and its gain over today. */
  expected: number;
  gain: number;
  /** Share of possible picks that would beat what it has now. */
  chanceBetter: number;
  /** The pick that would help most, and how many picks there are. */
  bestPick: string;
  picks: number;
  /** The slot unlocks above the grading level, so it doesn't count yet. */
  beyondGrade: boolean;
}

export interface SeedAdvice {
  /** Today's score at the grading level. */
  score: number;
  options: SeedOption[];
  /** Slots still empty. */
  emptySubskills: number;
  emptyIngredients: number;
}

const EPS = 1e-6;

/** The same Pokémon with other subskills; its shown skill level follows any Skill Level Up change. */
function withSubskills(build: PokemonBuild, subskills: string[]): PokemonBuild {
  const max = getSpecies(build.species).skill.maxLevel;
  const base = build.skillLevel - skillLevelBonus(build.subskills, build.level);
  return { ...build, subskills, skillLevel: Math.min(max, Math.max(1, base + skillLevelBonus(subskills, build.level))) };
}

export function seedAdvice(build: PokemonBuild, basis: RatingBasis): SeedAdvice {
  const species = getSpecies(build.species);
  const opts = ingredientOptions(species);
  const scoreOf = (b: PokemonBuild) =>
    scoreWith(basis, project(b, basis.targetLevel, { context: basis.context, monteCarloIterations: basis.iterations, quality: 'quick' }));
  const score = scoreOf(build);
  const options: SeedOption[] = [];

  const consider = (
    action: SeedOption['action'],
    target: SeedOption['target'],
    slot: number,
    current: string | undefined,
    picks: { name: string; build: PokemonBuild }[],
  ) => {
    if (!picks.length) return;
    const unlockLevel = target === 'subskill' ? SUBSKILL_UNLOCK_LEVELS[slot]! : INGREDIENT_UNLOCK_LEVELS[slot]!;
    const scored = picks.map((p) => ({ name: p.name, score: scoreOf(p.build) }));
    const kept = scored.map((p) => (action === 'reroll' ? Math.max(p.score, score) : p.score));
    const expected = kept.reduce((s, x) => s + x, 0) / kept.length;
    const best = scored.reduce((a, b) => (b.score > a.score ? b : a));
    options.push({
      action,
      target,
      slot,
      unlockLevel,
      current,
      expected,
      gain: expected - score,
      chanceBetter: scored.filter((p) => p.score > score + EPS).length / scored.length,
      bestPick: best.name,
      picks: scored.length,
      beyondGrade: unlockLevel > basis.targetLevel,
    });
  };

  // Subskills: the next empty slot, then a re-roll of each filled one.
  const subs = build.subskills;
  if (subs.length < SUBSKILL_UNLOCK_LEVELS.length) {
    const pool = EUREKA_SUBSKILL_POOL.filter((s) => !subs.includes(s));
    consider('fill', 'subskill', subs.length, undefined, pool.map((s) => ({ name: s, build: withSubskills(build, [...subs, s]) })));
  }
  subs.forEach((current, slot) => {
    const pool = EUREKA_SUBSKILL_POOL.filter((s) => s === current || !subs.includes(s));
    consider(
      'reroll',
      'subskill',
      slot,
      current,
      pool.map((s) => ({ name: s, build: withSubskills(build, subs.map((x, i) => (i === slot ? s : x))) })),
    );
  });

  // Ingredients: slot 1 always holds one; later slots fill in order.
  const ings = build.ingredients;
  const firstEmpty = ings.findIndex((i) => i === EMPTY_SLOT);
  const filled = firstEmpty === -1 ? 3 : firstEmpty;
  const ingredientPicks = (slot: number) =>
    opts[slot as 0 | 1 | 2].map((set, i) => ({
      name: set.ingredient.longName,
      build: { ...build, ingredients: ings.map((x, s) => (s === slot ? i : x)) as PokemonBuild['ingredients'] },
    }));
  if (firstEmpty !== -1) consider('fill', 'ingredient', firstEmpty, undefined, ingredientPicks(firstEmpty));
  for (let slot = 0; slot < filled; slot++) {
    const index = ings[slot];
    const current = index === null || index === undefined ? undefined : opts[slot as 0 | 1 | 2][index]?.ingredient.longName;
    consider('reroll', 'ingredient', slot, current, ingredientPicks(slot));
  }

  options.sort((a, b) => b.gain - a.gain || (a.action === 'fill' ? -1 : 1));
  return {
    score,
    options,
    emptySubskills: SUBSKILL_UNLOCK_LEVELS.length - subs.length,
    emptyIngredients: 3 - filled,
  };
}
