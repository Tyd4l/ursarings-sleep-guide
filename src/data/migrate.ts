// Keeps saved Pokémon readable when Neroli's Lab's data changes under them. Den entries name
// their species, nature and subskills by Neroli's Lab's internal names, and their ingredients by
// position in each slot's option list. A sync can rename a species or reorder a list:
//   - names: the tables below map old names to new ones. The weekly sync report lists every name
//     that disappeared; when one was renamed rather than removed, add it here.
//   - ingredients: each entry also remembers its ingredients by name (`ingredientNames`), so a
//     reordered option list is matched back by name. An ingredient that no longer exists in its
//     slot becomes unknown: graded as the average, and Appraise asks for it again.
// Runs on every load and import (stores/appData.ts); it never changes an entry that's up to date.
import { EMPTY_SLOT, getSpecies, ingredientOptions, type PokemonBuild } from '@/engine';

/** Old Neroli's Lab species name → new one (e.g. 'PIKACHU_HALLOWEEN': 'PIKACHU_HALLOWEEN_2023'). */
export const SPECIES_RENAMES: Record<string, string> = {};
/** Old subskill name → new one. */
export const SUBSKILL_RENAMES: Record<string, string> = {};
/** Old nature name → new one. */
export const NATURE_RENAMES: Record<string, string> = {};
/** Old ingredient long name → new one. */
export const INGREDIENT_RENAMES: Record<string, string> = {};

type Slot = number | null;

/** The ingredient each slot holds, by long name (null: unknown, or an empty Eureka Seed slot). */
export function ingredientNamesOf(build: PokemonBuild): (string | null)[] {
  let opts: ReturnType<typeof ingredientOptions>;
  try {
    opts = ingredientOptions(getSpecies(build.species));
  } catch {
    return [null, null, null];
  }
  return build.ingredients.map((index, slot) =>
    index === null || index === EMPTY_SLOT ? null : (opts[slot as 0 | 1 | 2][index]?.ingredient.longName ?? null),
  );
}

const rename = (table: Record<string, string>, name: unknown) => (typeof name === 'string' && table[name]) || name;

/**
 * One saved entry brought up to the current data. Returns the same object when nothing changed,
 * a changed copy otherwise. Anything it can't make sense of is returned as is (the Den hides it).
 */
export function migrateEntry(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const entry = raw as { build?: Partial<PokemonBuild>; ingredientNames?: unknown };
  const build = entry.build;
  if (!build || typeof build !== 'object' || typeof build.species !== 'string' || !Array.isArray(build.ingredients)) return raw;

  const next: PokemonBuild = {
    ...(build as PokemonBuild),
    species: rename(SPECIES_RENAMES, build.species) as string,
    nature: rename(NATURE_RENAMES, build.nature) as string,
    subskills: Array.isArray(build.subskills) ? build.subskills.map((s) => rename(SUBSKILL_RENAMES, s) as string) : (build.subskills as never),
    ingredients: [...build.ingredients] as [Slot, Slot, Slot],
  };

  let opts: ReturnType<typeof ingredientOptions> | null = null;
  try {
    opts = ingredientOptions(getSpecies(next.species));
  } catch {
    opts = null; // unknown species: leave the ingredients alone
  }
  const saved = Array.isArray(entry.ingredientNames) ? (entry.ingredientNames as unknown[]) : null;
  if (opts && saved) {
    next.ingredients = next.ingredients.map((index, slot) => {
      const name = rename(INGREDIENT_RENAMES, saved[slot]);
      if (typeof name !== 'string' || index === null || index === EMPTY_SLOT) return index;
      const options = opts![slot as 0 | 1 | 2];
      if (options[index]?.ingredient.longName === name) return index;
      const found = options.findIndex((o) => o.ingredient.longName === name);
      return found >= 0 ? found : null;
    }) as [Slot, Slot, Slot];
  }
  const names = opts ? ingredientNamesOf(next) : saved;

  const changed =
    JSON.stringify([next.species, next.nature, next.subskills, next.ingredients]) !==
      JSON.stringify([build.species, build.nature, build.subskills, build.ingredients]) || JSON.stringify(names) !== JSON.stringify(saved);
  return changed ? { ...entry, build: next, ingredientNames: names } : raw;
}

/** The whole Den, and how many entries changed. */
export function migrateDen(den: unknown[]): { den: unknown[]; changed: number } {
  let changed = 0;
  const out = den.map((e) => {
    const m = migrateEntry(e);
    if (m !== e) changed++;
    return m;
  });
  return { den: out, changed };
}
