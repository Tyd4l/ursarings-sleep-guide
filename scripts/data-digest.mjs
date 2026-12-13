// Writes vendor/data-digest.json: the game data the app uses, from the built Neroli's Lab bundle,
// flattened into plain sorted JSON. It's committed, so a data sync shows up as a readable diff,
// and scripts/data-report.mjs compares two digests to say what changed.
//
//   npm run digest              (after npm run build:vendor)
//   node scripts/data-digest.mjs --out <file>

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as common from '../vendor/nerolis-lab-common/dist/index.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outArg = process.argv.indexOf('--out');
const out = outArg > 0 ? process.argv[outArg + 1] : join(root, 'vendor', 'data-digest.json');
const source = JSON.parse((await import('node:fs')).readFileSync(join(root, 'vendor', 'nerolis-lab-common', 'SOURCE.json'), 'utf8'));

const round = (x) => (typeof x === 'number' ? Math.round(x * 1e6) / 1e6 : x);
const sorted = (obj) => Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));
const setList = (list) =>
  list.filter((s) => s.amount > 0).map((s) => `${s.ingredient.longName} ×${round(s.amount)}`);

/** A skill's effects at every level, e.g. { strength: [400, 569, …] }. */
function skillDigest(skill) {
  const levels = Array.from({ length: skill.maxLevel }, (_, i) => i + 1);
  const effects = {};
  for (const [key, a] of Object.entries(skill.activations ?? {})) {
    try {
      effects[`${key} (${a.unit})`] = levels.map((skillLevel) => round(a.amount({ skillLevel })));
    } catch {
      effects[`${key} (${a.unit})`] = 'not a fixed amount';
    }
  }
  return { maxLevel: skill.maxLevel, effects: sorted(effects) };
}

const species = {};
const skills = {};
for (const p of common.COMPLETE_POKEDEX) {
  species[p.name] = {
    displayName: p.displayName,
    pokedexNumber: p.pokedexNumber,
    specialty: p.specialty,
    berry: p.berry.name,
    helpSeconds: round(p.frequency),
    ingredientPercentage: round(p.ingredientPercentage),
    skillPercentage: round(p.skillPercentage),
    carrySize: p.carrySize,
    previousEvolutions: p.previousEvolutions,
    remainingEvolutions: p.remainingEvolutions,
    skill: p.skill.name,
    ingredientsLv1: setList(p.ingredient0),
    ingredientsLv30: setList(p.ingredient30),
    ingredientsLv60: setList(p.ingredient60),
  };
  skills[p.skill.name] ??= skillDigest(p.skill);
}

const recipeDigest = (list) =>
  sorted(
    Object.fromEntries(
      list.map((r) => [r.displayName ?? r.name, { type: r.type, bonus: round(r.bonus), ingredients: setList(r.ingredients) }]),
    ),
  );

const numbers = Object.fromEntries(
  Object.entries(common)
    .filter(([k, v]) => /^[A-Z][A-Z0-9_]+$/.test(k) && typeof v === 'number')
    .map(([k, v]) => [k, round(v)]),
);

const digest = {
  source: { commit: source.commit, committedAt: source.committedAt },
  species: sorted(species),
  skills: sorted(skills),
  berries: sorted(Object.fromEntries(common.berry.BERRIES.map((b) => [b.name, { type: b.type, value: b.value }]))),
  ingredients: sorted(Object.fromEntries(common.ingredient.INGREDIENTS.map((i) => [i.longName, { name: i.name, value: round(i.value) }]))),
  recipes: { curry: recipeDigest(common.curry.CURRIES), salad: recipeDigest(common.salad.SALADS), dessert: recipeDigest(common.dessert.DESSERTS) },
  subskills: sorted(Object.fromEntries(common.subskill.SUBSKILLS.map((s) => [s.name, { rarity: s.rarity, amount: round(s.amount) }]))),
  natures: sorted(
    Object.fromEntries(common.nature.NATURES.map((n) => [n.name, { plus: n.positiveModifier, minus: n.negativeModifier }])),
  ),
  islands: Object.fromEntries(
    [...common.ISLANDS, ...common.EXPERT_ISLANDS].map((i) => [i.shortName, { name: i.name, expert: i.expert, berries: (i.berries ?? []).map((b) => b.name) }]),
  ),
  numbers: sorted(numbers),
};

writeFileSync(out, JSON.stringify(digest, null, 1) + '\n');
console.log(`Data digest written: ${Object.keys(species).length} species, ${Object.keys(skills).length} skills → ${out}`);
