// The app's single entry point to game data. Everything comes from Neroli's Lab's
// shared code (vendor/nerolis-lab-common), pinned in SOURCE.json.
import {
  COMPLETE_POKEDEX,
  ISLANDS,
  berry,
  ingredient,
  type Berry,
  type Ingredient,
  type Island,
  type Pokemon,
  type PokemonSpecialty,
} from 'sleepapi-common';
import source from '../../vendor/nerolis-lab-common/SOURCE.json';

export type { Berry, Ingredient, Island, Pokemon, PokemonSpecialty };

/** Every Pokémon Sleep species and form, in Pokédex order. */
export const SPECIES: readonly Pokemon[] = [...COMPLETE_POKEDEX].sort(
  (a, b) => a.pokedexNumber - b.pokedexNumber || a.displayName.localeCompare(b.displayName),
);

export const BERRIES: readonly Berry[] = berry.BERRIES;
export const INGREDIENTS: readonly Ingredient[] = ingredient.INGREDIENTS;
export const BASE_ISLANDS: readonly Island[] = ISLANDS;

export const SPECIALTIES: readonly { key: PokemonSpecialty; label: string }[] = [
  { key: 'berry', label: 'Berries' },
  { key: 'ingredient', label: 'Ingredients' },
  { key: 'skill', label: 'Skills' },
  { key: 'all', label: 'All' },
];
export const specialtyLabel = (s: PokemonSpecialty) => SPECIALTIES.find((x) => x.key === s)?.label ?? s;

/** "BELUE" -> "Belue Berry" */
export const berryLabel = (b: Berry) => `${b.name.charAt(0)}${b.name.slice(1).toLowerCase()} Berry`;

/** Help interval in seconds -> "46m 40s" / "1h 02m 10s" */
export function formatInterval(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s` : `${m}m ${String(sec).padStart(2, '0')}s`;
}

export const DATA_SOURCE = {
  commit: source.commit.slice(0, 10),
  committedAt: source.committedAt.slice(0, 10),
  repository: source.repository,
};
