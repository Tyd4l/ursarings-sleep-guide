// Saved Pokémon survive renames and reordered ingredient lists in Neroli's Lab's data.
import { afterEach, describe, expect, it } from 'vitest';
import { ingredientNamesOf, migrateEntry, SPECIES_RENAMES, SUBSKILL_RENAMES } from '@/data/migrate';
import { EMPTY_SLOT, getSpecies, ingredientOptions, type PokemonBuild } from '@/engine';
import { parseDocument } from '@/data/document';

const bewear = (ingredients: PokemonBuild['ingredients'] = [0, 1, null]): PokemonBuild => ({
  species: 'BEWEAR',
  level: 35,
  nature: 'Quiet',
  subskills: ['Helping Speed M', 'Ingredient Finder M'],
  ingredients,
  skillLevel: 3,
});
const opts = ingredientOptions(getSpecies('BEWEAR'));
const nameAt = (slot: 0 | 1 | 2, i: number) => opts[slot][i]!.ingredient.longName;

afterEach(() => {
  for (const k of Object.keys(SPECIES_RENAMES)) delete SPECIES_RENAMES[k];
  for (const k of Object.keys(SUBSKILL_RENAMES)) delete SUBSKILL_RENAMES[k];
});

describe('saved Pokémon and changing game data', () => {
  it('leaves an up-to-date entry untouched', () => {
    const entry = { id: 'a', build: bewear(), ingredientNames: ingredientNamesOf(bewear()) };
    expect(migrateEntry(entry)).toBe(entry);
  });

  it('remembers the ingredients of entries saved before names were kept', () => {
    const migrated = migrateEntry({ id: 'a', build: bewear() }) as { ingredientNames: (string | null)[] };
    expect(migrated.ingredientNames).toEqual([nameAt(0, 0), nameAt(1, 1), null]);
  });

  it('finds an ingredient again by name when its option moved', () => {
    // Saved as option 0 of the Lv. 30 slot, but that slot's ingredient is now option 1.
    const entry = { id: 'a', build: bewear([0, 0, null]), ingredientNames: [nameAt(0, 0), nameAt(1, 1), null] };
    const migrated = migrateEntry(entry) as { build: PokemonBuild };
    expect(migrated.build.ingredients).toEqual([0, 1, null]);
  });

  it('marks an ingredient that no longer exists in its slot as unknown', () => {
    const entry = { id: 'a', build: bewear(), ingredientNames: [nameAt(0, 0), 'Gone Ingredient', null] };
    const migrated = migrateEntry(entry) as { build: PokemonBuild; ingredientNames: (string | null)[] };
    expect(migrated.build.ingredients).toEqual([0, null, null]);
    expect(migrated.ingredientNames[1]).toBeNull();
  });

  it('follows renamed species and subskills', () => {
    SPECIES_RENAMES.OLD_BEWEAR = 'BEWEAR';
    SUBSKILL_RENAMES['Helping Speed Medium'] = 'Helping Speed M';
    const old = { ...bewear(), species: 'OLD_BEWEAR', subskills: ['Helping Speed Medium', 'Ingredient Finder M'] };
    const migrated = migrateEntry({ id: 'a', build: old }) as { build: PokemonBuild };
    expect(migrated.build.species).toBe('BEWEAR');
    expect(migrated.build.subskills).toEqual(['Helping Speed M', 'Ingredient Finder M']);
  });

  it('keeps empty Eureka Seed slots empty', () => {
    const darkrai: PokemonBuild = { species: 'DARKRAI', level: 40, nature: 'Quiet', subskills: [], ingredients: [0, EMPTY_SLOT, EMPTY_SLOT], skillLevel: 1 };
    const migrated = migrateEntry({ id: 'd', build: darkrai }) as { build: PokemonBuild; ingredientNames: (string | null)[] };
    expect(migrated.build.ingredients).toEqual([0, EMPTY_SLOT, EMPTY_SLOT]);
    expect(migrated.ingredientNames.slice(1)).toEqual([null, null]);
  });

  it('runs whenever a data file is read', () => {
    const info: { migrated?: number } = {};
    const doc = parseDocument(
      JSON.stringify({ format: 'ursarings-sleep-guide', version: 1, savedAt: null, settings: {}, den: [{ id: 'a', build: bewear() }, 'junk'] }),
      info,
    );
    expect(info.migrated).toBe(1);
    expect((doc.den[0] as { ingredientNames: unknown }).ingredientNames).toBeDefined();
    expect(doc.den[1]).toBe('junk');
  });
});
