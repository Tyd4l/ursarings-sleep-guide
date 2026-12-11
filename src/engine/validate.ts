// Is this a build the engine can grade? Used for anything read from a data file.
import { subskill } from 'sleepapi-common';
import { getNature, getSpecies, ingredientOptions } from './production';
import type { PokemonBuild } from './types';

const SUBSKILL_NAMES = new Set(subskill.SUBSKILLS.map((s) => s.name));

/** Known species, nature and subskills; levels in range; ingredient picks that exist. */
export function isValidBuild(b: unknown): b is PokemonBuild {
  if (!b || typeof b !== 'object') return false;
  const x = b as Partial<PokemonBuild>;
  try {
    const species = getSpecies(String(x.species));
    getNature(String(x.nature));
    if (!Number.isInteger(x.level) || x.level! < 1 || x.level! > 100) return false;
    if (!Number.isInteger(x.skillLevel) || x.skillLevel! < 1 || x.skillLevel! > species.skill.maxLevel) return false;
    if (!Array.isArray(x.subskills) || x.subskills.length > 5 || new Set(x.subskills).size !== x.subskills.length) return false;
    if (!x.subskills.every((s) => SUBSKILL_NAMES.has(s))) return false;
    const opts = ingredientOptions(species);
    if (!Array.isArray(x.ingredients) || x.ingredients.length !== 3) return false;
    return x.ingredients.every((i, slot) => i === null || (Number.isInteger(i) && i >= 0 && i < opts[slot as 0 | 1 | 2].length));
  } catch {
    return false;
  }
}
