// URLs of the images built by `npm run sprites` into public/.
const base = import.meta.env.BASE_URL;

export const spriteUrl = (pokemonName: string) => `${base}sprites/pokemon/${pokemonName}.webp`;
export const berryIconUrl = (berryName: string) => `${base}icons/berries/${berryName.toLowerCase()}.webp`;
export const ingredientIconUrl = (longName: string) =>
  `${base}icons/ingredients/${longName.toLowerCase().replaceAll(' ', '-')}.webp`;

export type BearKey =
  | 'teddiursa' | 'ursaring' | 'ursaluna' | 'ursaluna-bloodmoon'
  | 'cubchoo' | 'beartic' | 'stufful' | 'bewear' | 'pancham' | 'pangoro'
  | 'kubfu' | 'urshifu-single-strike' | 'urshifu-rapid-strike' | 'munchlax' | 'snorlax';
export const bearUrl = (bear: BearKey) => `${base}art/bears/${bear}.webp`;

/** Pokémon Sleep art of Stufful and Bewear, e.g. sleepArtUrl('bewear', 'atop-belly-sleep'). */
export const sleepArtUrl = (species: 'stufful' | 'bewear', pose: string) => `${base}art/sleep/${species}-${pose}.webp`;

/** Snorlax scenes, keyed by island short name. Amber Canyon has no art yet. */
const SNORLAX_SCENES = new Set(['greengrass', 'cyan', 'taupe', 'snowdrop', 'lapis', 'powerplant']);
export const snorlaxSceneUrl = (islandShortName: string) =>
  SNORLAX_SCENES.has(islandShortName) ? `${base}art/snorlax/${islandShortName}.webp` : undefined;

export const appIconUrl = `${base}icons/app-192.png`;
