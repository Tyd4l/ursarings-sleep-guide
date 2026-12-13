// Compares two data digests (scripts/data-digest.mjs) and writes a Markdown report of what changed:
// species added, removed or possibly renamed, changed stats and ingredient options, skills,
// recipes, berries, ingredients, subskills, natures, islands and constants, plus the art the
// app is missing for anything new. Used by the weekly sync (.github/workflows/sync.yml).
//
//   node scripts/data-report.mjs <old-digest.json> <new-digest.json> [--out report.md]

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [oldPath, newPath] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--out');
const outArg = process.argv.indexOf('--out');
if (!oldPath || !newPath) {
  console.error('Usage: node scripts/data-report.mjs <old-digest.json> <new-digest.json> [--out report.md]');
  process.exit(2);
}
const before = JSON.parse(readFileSync(oldPath, 'utf8'));
const after = JSON.parse(readFileSync(newPath, 'utf8'));

const lines = [];
const say = (s = '') => lines.push(s);
const show = (v) => (Array.isArray(v) ? (v.length ? v.join(', ') : '—') : typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Field-by-field differences between two flat-ish objects. */
function fieldChanges(a, b) {
  const keys = [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])];
  return keys.filter((k) => !same(a?.[k], b?.[k])).map((k) => `${k}: ${show(a?.[k])} → ${show(b?.[k])}`);
}

/** Added, removed and changed keys of a table. */
function compareTable(title, a = {}, b = {}, describe = (k, v) => `${k}`) {
  const added = Object.keys(b).filter((k) => !(k in a));
  const removed = Object.keys(a).filter((k) => !(k in b));
  const changed = Object.keys(b).filter((k) => k in a && !same(a[k], b[k]));
  if (!added.length && !removed.length && !changed.length) return 0;
  say(`### ${title}`);
  for (const k of added) say(`- **Added:** ${describe(k, b[k])}`);
  for (const k of removed) say(`- **Removed:** ${describe(k, a[k])}`);
  for (const k of changed) {
    const diffs = fieldChanges(a[k], b[k]);
    say(`- **Changed:** ${describe(k, b[k])}`);
    for (const d of diffs.length ? diffs : [`${show(a[k])} → ${show(b[k])}`]) say(`  - ${d}`);
  }
  say();
  return added.length + removed.length + changed.length;
}

say(`## Game data: Neroli's Lab ${before.source.commit.slice(0, 10)} → ${after.source.commit.slice(0, 10)}`);
say(`Snapshot of ${before.source.committedAt} → ${after.source.committedAt}.`);
say();

let changes = 0;

// Species, with the two things that matter most for saved Pokémon called out first.
const a = before.species;
const b = after.species;
const removed = Object.keys(a).filter((k) => !(k in b));
const added = Object.keys(b).filter((k) => !(k in a));
const renames = removed
  .map((old) => ({ old, now: added.find((n) => b[n].pokedexNumber === a[old].pokedexNumber && b[n].displayName === a[old].displayName) }))
  .filter((r) => r.now);
if (removed.length) {
  say('### ⚠ Species names that disappeared');
  say('Saved Pokémon with these names would be hidden in the Den. If one was renamed, add it to `SPECIES_RENAMES` in `src/data/migrate.ts`.');
  for (const old of removed) {
    const r = renames.find((x) => x.old === old);
    say(`- \`${old}\` (${a[old].displayName}, #${a[old].pokedexNumber})${r ? ` → probably renamed to \`${r.now}\`` : ''}`);
  }
  say();
}
const reordered = Object.keys(b).filter(
  (k) => k in a && ['ingredientsLv1', 'ingredientsLv30', 'ingredientsLv60'].some((s) => !same(a[k][s], b[k][s])),
);
if (reordered.length) {
  say('### Ingredient options that changed');
  say('Saved Pokémon are matched back by ingredient name (`src/data/migrate.ts`); an ingredient that left its slot becomes unknown.');
  for (const k of reordered) {
    for (const s of ['ingredientsLv1', 'ingredientsLv30', 'ingredientsLv60']) {
      if (!same(a[k][s], b[k][s])) say(`- ${b[k].displayName} ${s.replace('ingredients', '')}: ${show(a[k][s])} → ${show(b[k][s])}`);
    }
  }
  say();
}
changes += removed.length + reordered.length;
changes += compareTable('Species', a, b, (k, v) => `${v.displayName} (\`${k}\`)`);
changes += compareTable('Main skills', before.skills, after.skills);
for (const type of ['curry', 'salad', 'dessert']) {
  changes += compareTable(`Recipes: ${type}`, before.recipes[type], after.recipes[type]);
}
changes += compareTable('Berries', before.berries, after.berries);
changes += compareTable('Ingredients', before.ingredients, after.ingredients);
changes += compareTable('Subskills', before.subskills, after.subskills);
changes += compareTable('Natures', before.natures, after.natures);
changes += compareTable('Islands', before.islands, after.islands, (k, v) => `${v.name} (\`${k}\`)`);
changes += compareTable('Constants', Object.fromEntries(Object.entries(before.numbers).map(([k, v]) => [k, { value: v }])), Object.fromEntries(Object.entries(after.numbers).map(([k, v]) => [k, { value: v }])));

// Art the app needs for anything new.
const missing = [];
for (const name of Object.keys(b)) {
  if (!existsSync(join(root, 'public', 'sprites', 'pokemon', `${name}.webp`))) missing.push(`sprite for ${b[name].displayName} (\`${name}\`): \`npm run sprites\`, or a mapping in scripts/build-sprites.mjs`);
}
for (const name of Object.keys(after.berries)) {
  if (!existsSync(join(root, 'public', 'icons', 'berries', `${name.toLowerCase()}.webp`))) missing.push(`berry icon for ${name}: needs art from the Handpicked Artworks folder`);
}
for (const longName of Object.keys(after.ingredients)) {
  const slug = longName.toLowerCase().replaceAll(' ', '-'); // as src/data/assets.ts names them
  if (!existsSync(join(root, 'public', 'icons', 'ingredients', `${slug}.webp`))) missing.push(`ingredient icon for ${longName}: needs art from the Handpicked Artworks folder`);
}
if (missing.length) {
  say('### Missing art');
  for (const m of missing) say(`- ${m}`);
  say();
}

if (!changes && !missing.length) say('No changes to the game data the app uses (only code or unused data changed upstream).');

const report = lines.join('\n') + '\n';
if (outArg > 0) writeFileSync(process.argv[outArg + 1], report);
else process.stdout.write(report);
