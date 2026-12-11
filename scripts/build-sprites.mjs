// Builds every image the app uses into public/:
//   sprites/pokemon/<NAME>.webp       one per species (PokéAPI HOME render; Pokémon Sleep art for event costumes)
//   sprites/pokemon/alt/<NAME>.webp   alternate costume art (purple Halloween)
//   icons/berries/<berry>.webp        Pokémon Sleep berry icons (Handpicked Artworks)
//   icons/ingredients/<slug>.webp     Pokémon Sleep ingredient icons (Handpicked Artworks)
//   art/bears/<key>.webp              the bear hosts (PokéAPI HOME renders)
//   art/sleep/<species>-<pose>.webp   Pokémon Sleep art of Stufful and Bewear
//   art/snorlax/<island>.webp         Snorlax on each island
//   icons/app-*.png                   PWA / home-screen icons
//
//   npm run sprites             build what's missing
//   npm run sprites -- --force  rebuild everything
//
// PokéAPI responses and raw downloads are cached in .cache/ so reruns are fast and polite.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BERRIES_LIST, COMPLETE_POKEDEX, INGREDIENTS_LIST } from './lib/game-data.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const cache = join(root, '.cache');
const art = join(root, 'Handpicked Artworks');
const force = process.argv.includes('--force');

const SPRITE_SIZE = 192;
const ICON_SIZE = 96;
const ART_SIZE = 384;

// ---------------------------------------------------------------- PokéAPI

const API = 'https://pokeapi.co/api/v2';
const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites';
const UA = { 'User-Agent': 'personal-sleep-guide-build' };

/** Neroli's Lab name -> PokéAPI pokemon name, where the simple lower-case/hyphen rule doesn't work. */
const POKEAPI_NAME = {
  MR_MIME: 'mr-mime',
  MIME_JR: 'mime-jr',
  MIMIKYU: 'mimikyu-disguised',
  VULPIX_ALOLAN: 'vulpix-alola',
  NINETALES_ALOLAN: 'ninetales-alola',
  WOOPER_PALDEAN: 'wooper-paldea',
  PUMPKABOO_MEDIUM: 'pumpkaboo-average',
  PUMPKABOO_JUMBO: 'pumpkaboo-super',
  GOURGEIST_MEDIUM: 'gourgeist-average',
  GOURGEIST_JUMBO: 'gourgeist-super',
};
const pokeapiName = (name) => POKEAPI_NAME[name] ?? name.toLowerCase().replaceAll('_', '-');

/** Event costumes that only exist in Pokémon Sleep: drawn from Handpicked Artworks instead. */
const COSTUMES = {
  PIKACHU_HALLOWEEN: 'Pikachu/Halloween',
  PIKACHU_HOLIDAY: 'Pikachu/Holiday',
  PIKACHU_CAPTAIN: 'Pikachu/Captain',
  EEVEE_HALLOWEEN: 'Eevee/Halloween',
  EEVEE_HOLIDAY: 'Eevee/Holiday',
  SPHEAL_HOLIDAY: 'Spheal/Holiday',
};
const ALT_COSTUMES = {
  PIKACHU_HALLOWEEN_PURPLE: 'Pikachu/Halloween (purple)',
  EEVEE_HALLOWEEN_PURPLE: 'Eevee/Halloween (purple)',
};

/** Species already in Pokémon Sleep but not yet in Neroli's Lab's data. */
const UPCOMING = ['SNOM', 'FROSMOTH'];

const BEARS = {
  teddiursa: 'teddiursa', ursaring: 'ursaring', ursaluna: 'ursaluna', 'ursaluna-bloodmoon': 'ursaluna-bloodmoon',
  cubchoo: 'cubchoo', beartic: 'beartic', stufful: 'stufful', bewear: 'bewear',
  pancham: 'pancham', pangoro: 'pangoro', kubfu: 'kubfu',
  'urshifu-single-strike': 'urshifu-single-strike', 'urshifu-rapid-strike': 'urshifu-rapid-strike',
  munchlax: 'munchlax', snorlax: 'snorlax',
};

async function fetchCached(url, file, kind) {
  if (existsSync(file)) return readFileSync(file);
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: UA });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, buf);
      return buf;
    }
    if (res.status === 404 || attempt === 3) throw new Error(`${kind} ${url}: HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}

async function homeRender(apiName) {
  const json = JSON.parse(await fetchCached(`${API}/pokemon/${apiName}`, join(cache, 'pokeapi', `${apiName}.json`), 'pokemon'));
  const url = json.sprites?.other?.home?.front_default;
  if (!url) throw new Error(`No HOME render for ${apiName}`);
  return fetchCached(url, join(cache, 'pokeapi-sprites', 'home', `${json.id}.png`), 'sprite');
}

// ---------------------------------------------------------------- image helpers

async function writeWebp(input, out, size, { trim = true } = {}) {
  if (!force && existsSync(out)) return 'kept';
  mkdirSync(dirname(out), { recursive: true });
  let img = sharp(input);
  if (trim) img = sharp(await img.trim().toBuffer());
  await img.resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toFile(out);
  return 'built';
}

async function pool(items, worker, size = 4) {
  const results = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (i < items.length) {
        const item = items[i++];
        try {
          results.push([item, await worker(item)]);
        } catch (e) {
          results.push([item, `FAILED: ${e.message}`]);
        }
      }
    }),
  );
  return results;
}

const report = (label, results) => {
  const failed = results.filter(([, r]) => String(r).startsWith('FAILED'));
  const built = results.filter(([, r]) => r === 'built').length;
  console.log(`${label}: ${results.length} total, ${built} built, ${results.length - built - failed.length} kept, ${failed.length} failed`);
  for (const [item, r] of failed) console.log(`  ${item}: ${r}`);
  return failed.length;
};

// ---------------------------------------------------------------- build

let failures = 0;

// Species sprites
const speciesNames = [...COMPLETE_POKEDEX.map((p) => p.name), ...UPCOMING];
failures += report(
  'Species sprites',
  await pool(speciesNames, async (name) => {
    const out = join(pub, 'sprites', 'pokemon', `${name}.webp`);
    const input = COSTUMES[name] ? join(art, 'Pokémon sprites', COSTUMES[name], 'Base sprite.png') : await homeRender(pokeapiName(name));
    return writeWebp(input, out, SPRITE_SIZE);
  }),
);
failures += report(
  'Alternate costumes',
  await pool(Object.keys(ALT_COSTUMES), (name) =>
    writeWebp(join(art, 'Pokémon sprites', ALT_COSTUMES[name], 'Base sprite.png'), join(pub, 'sprites', 'pokemon', 'alt', `${name}.webp`), SPRITE_SIZE),
  ),
);

// Berry and ingredient icons
failures += report(
  'Berry icons',
  await pool(BERRIES_LIST, (berry) => {
    const key = berry.name.toLowerCase();
    return writeWebp(join(art, 'Pokémon Sleep Berry icons', `${key}berry.png`), join(pub, 'icons', 'berries', `${key}.webp`), ICON_SIZE);
  }),
);
failures += report(
  'Ingredient icons',
  await pool(INGREDIENTS_LIST, (ing) => {
    const file = ing.longName.toLowerCase().replaceAll(' ', '');
    const slug = ing.longName.toLowerCase().replaceAll(' ', '-');
    return writeWebp(join(art, 'Pokémon Sleep Ingredient icons', `${file}.png`), join(pub, 'icons', 'ingredients', `${slug}.webp`), ICON_SIZE);
  }),
);

// Bear hosts
failures += report(
  'Bear hosts',
  await pool(Object.entries(BEARS), async ([key, apiName]) => writeWebp(await homeRender(apiName), join(pub, 'art', 'bears', `${key}.webp`), ART_SIZE)),
);

// Pokémon Sleep scene art
const poseSlug = (f) => parse(f).name.toLowerCase().replace(/\s+/g, '-');
const sleepArt = ['Stufful', 'Bewear'].flatMap((sp) =>
  readdirSync(join(art, 'Pokémon sprites', sp)).map((f) => [join(art, 'Pokémon sprites', sp, f), `${sp.toLowerCase()}-${poseSlug(f)}`]),
);
failures += report(
  'Pokémon Sleep art',
  await pool(sleepArt, ([file, slug]) => writeWebp(file, join(pub, 'art', 'sleep', `${slug}.webp`), ART_SIZE)),
);
// Snorlax scenes, named by Neroli's Lab island short names (Amber Canyon has no art yet).
const SNORLAX_ISLAND = {
  greengrassisle: 'greengrass',
  cyanbeach: 'cyan',
  taupehollow: 'taupe',
  snowdroptundra: 'snowdrop',
  lapislakeside: 'lapis',
  oldgoldpowerplant: 'powerplant',
  ambercanyon: 'amber',
};
const snorlaxDir = join(art, 'Pokémon sprites', 'Snorlax');
failures += report(
  'Snorlax islands',
  await pool(readdirSync(snorlaxDir), async (f) => {
    const island = SNORLAX_ISLAND[parse(f).name.toLowerCase()];
    if (!island) throw new Error(`unknown island art ${f}`);
    return writeWebp(join(snorlaxDir, f), join(pub, 'art', 'snorlax', `${island}.webp`), 400, { trim: false });
  }),
);

// App icons: Bewear on a night-blue tile with a soft moon glow.
async function appIcon(size, out, { maskable = false } = {}) {
  if (!force && existsSync(out)) return 'kept';
  const scale = maskable ? 0.62 : 0.8;
  const bear = await sharp(await sharp(await homeRender('bewear')).trim().toBuffer())
    .resize({ width: Math.round(size * scale), height: Math.round(size * scale), fit: 'inside' })
    .toBuffer();
  const meta = await sharp(bear).metadata();
  const radius = maskable ? 0 : Math.round(size * 0.22);
  const bg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <defs><radialGradient id="g" cx="50%" cy="38%" r="65%">
        <stop offset="0" stop-color="#3a4a86"/><stop offset="0.55" stop-color="#1d2440"/><stop offset="1" stop-color="#141a2e"/>
      </radialGradient></defs>
      <rect width="${size}" height="${size}" rx="${radius}" fill="url(#g)"/>
      <circle cx="${size * 0.5}" cy="${size * 0.42}" r="${size * 0.3}" fill="#f6ead2" opacity="0.12"/>
    </svg>`,
  );
  mkdirSync(dirname(out), { recursive: true });
  await sharp(bg)
    .composite([{ input: bear, left: Math.round((size - meta.width) / 2), top: Math.round((size - meta.height) / 2 + size * 0.03) }])
    .png()
    .toFile(out);
  return 'built';
}
failures += report(
  'App icons',
  await pool(
    [
      [192, 'app-192.png', {}],
      [512, 'app-512.png', {}],
      [512, 'app-maskable-512.png', { maskable: true }],
      [180, 'apple-touch-icon.png', { maskable: true }],
      [64, 'favicon-64.png', {}],
    ],
    ([size, file, opts]) => appIcon(size, join(pub, 'icons', file), opts),
  ),
);

if (failures) {
  console.error(`\n${failures} image(s) failed.`);
  process.exit(1);
}
