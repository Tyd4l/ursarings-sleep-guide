// Natures and subskills, shaped for the pickers.
import { nature as natures, subskill as subskills, type Subskill } from 'sleepapi-common';
import type { PokemonSpecialty } from './game';

export type NatureStat = 'speed' | 'ingredient' | 'skill' | 'energy' | 'exp';
export const NATURE_STATS: { key: NatureStat; label: string }[] = [
  { key: 'speed', label: 'Speed of help' },
  { key: 'ingredient', label: 'Ingredient finding' },
  { key: 'skill', label: 'Main skill chance' },
  { key: 'energy', label: 'Energy recovery' },
  { key: 'exp', label: 'EXP gains' },
];
export const statLabel = (s: string) => NATURE_STATS.find((x) => x.key === s)?.label ?? s;

type NatureInfo = (typeof natures.NATURES)[number];
const NEUTRALS = natures.NATURES.filter((n) => n.positiveModifier === 'neutral');

/** 5 × 5, the classic table: row = stat raised, column = stat lowered; neutral natures on the diagonal. */
export const NATURE_GRID: NatureInfo[][] = NATURE_STATS.map((up, r) =>
  NATURE_STATS.map(
    (down, c) =>
      (r === c ? NEUTRALS[r] : natures.NATURES.find((n) => n.positiveModifier === up.key && n.negativeModifier === down.key)) as NatureInfo,
  ),
);

/** How much each stat matters for a specialty (energy helps everyone a little; EXP never helps production). */
const WEIGHTS: Record<PokemonSpecialty, Record<NatureStat, number>> = {
  berry: { speed: 1, ingredient: -0.3, skill: 0.2, energy: 0.5, exp: 0 },
  ingredient: { speed: 1, ingredient: 1, skill: 0.2, energy: 0.5, exp: 0 },
  skill: { speed: 1, ingredient: 0, skill: 1, energy: 0.5, exp: 0 },
  all: { speed: 1, ingredient: 0.7, skill: 0.7, energy: 0.5, exp: 0 },
};

/** Rough good / bad / neutral for a nature on this species, for colouring only (grading measures it exactly). */
export function natureLean(n: NatureInfo, specialty: PokemonSpecialty): 'good' | 'bad' | 'neutral' {
  if (n.positiveModifier === 'neutral') return 'neutral';
  const w = WEIGHTS[specialty];
  const score = w[n.positiveModifier as NatureStat] - w[n.negativeModifier as NatureStat];
  return score > 0.25 ? 'good' : score < -0.25 ? 'bad' : 'neutral';
}

export const natureByName = (name: string) => natures.NATURES.find((n) => n.name === name);

/** The game shows silver subskills in blue: we do too. */
export type Rarity = Subskill['rarity'];
export const RARITY_LABEL: Record<Rarity, string> = { gold: 'Gold', silver: 'Blue', white: 'White' };
export const RARITIES: Rarity[] = ['gold', 'silver', 'white'];

export const SUBSKILLS_BY_RARITY: Record<Rarity, Subskill[]> = { gold: [], silver: [], white: [] };
for (const s of subskills.SUBSKILLS) SUBSKILLS_BY_RARITY[s.rarity].push(s);
for (const r of RARITIES) SUBSKILLS_BY_RARITY[r].sort((a, b) => a.name.localeCompare(b.name));

const BY_NAME = new Map(subskills.SUBSKILLS.map((s) => [s.name, s]));
export const subskillByName = (name: string) => BY_NAME.get(name);
export const rarityOf = (name: string): Rarity => BY_NAME.get(name)?.rarity ?? 'white';
