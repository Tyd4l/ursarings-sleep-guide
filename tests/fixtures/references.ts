// Reference Pokémon across specialties and skill types (energy, Metronome-like, Disguise, Bad
// Dreams, costumes, sizes). tests/engine.test.ts pins their days; tests/precision.test.ts checks
// that grading's run lengths are still long enough for them.
import type { PokemonBuild } from '@/engine';

export const REFERENCE_BUILDS: PokemonBuild[] = [
  {
    species: 'BEWEAR',
    level: 60,
    nature: 'Quiet',
    subskills: ['Ingredient Finder M', 'Helping Speed M', 'Inventory Up L', 'Skill Trigger S', 'Berry Finding S'],
    ingredients: [0, 1, 0],
    skillLevel: 3,
  },
  { species: 'PIKACHU', level: 30, nature: 'Adamant', subskills: ['Helping Speed M', 'Berry Finding S', 'Helping Bonus'], ingredients: [0, 0, null], skillLevel: 1 },
  { species: 'CHARIZARD', level: 60, nature: 'Modest', subskills: ['Ingredient Finder S', 'Helping Speed S', 'Inventory Up M'], ingredients: [0, 0, 1], skillLevel: 3 },
  { species: 'BLASTOISE', level: 45, nature: 'Bashful', subskills: ['Skill Trigger S', 'Inventory Up S'], ingredients: [0, 1, null], skillLevel: 3 },
  { species: 'ABSOL', level: 60, nature: 'Brave', subskills: ['Inventory Up L', 'Dream Shard Bonus', 'Helping Speed S'], ingredients: [0, 0, 0], skillLevel: 2 },
  { species: 'MIMIKYU', level: 50, nature: 'Calm', subskills: ['Skill Trigger M', 'Helping Speed M', 'Skill Level Up S'], ingredients: [0, 0, null], skillLevel: 3 },
  { species: 'WIGGLYTUFF', level: 30, nature: 'Sassy', subskills: ['Skill Trigger S', 'Energy Recovery Bonus'], ingredients: [0, 0, null], skillLevel: 3 },
  { species: 'TOGEKISS', level: 60, nature: 'Careful', subskills: ['Skill Trigger M', 'Helping Bonus', 'Skill Level Up M'], ingredients: [0, 0, 0], skillLevel: 4 },
  { species: 'DARKRAI', level: 60, nature: 'Lonely', subskills: ['Helping Speed M', 'Berry Finding S', 'Skill Trigger M'], ingredients: [0, 0, 0], skillLevel: 1 },
  { species: 'PUMPKABOO_SMALL', level: 30, nature: 'Rash', subskills: ['Ingredient Finder M', 'Helping Speed S'], ingredients: [0, 0, null], skillLevel: 1 },
  { species: 'PIKACHU_HALLOWEEN', level: 25, nature: 'Hardy', subskills: ['Berry Finding S', 'Inventory Up S'], ingredients: [0, null, null], skillLevel: 1 },
];
