import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { COMPLETE_POKEDEX, ISLANDS, berry, ingredient } from 'sleepapi-common';
import { describe, expect, it } from 'vitest';

const pub = join(__dirname, '..', 'public');
const missing = (paths: string[]) => paths.filter((p) => !existsSync(join(pub, p)));

describe('game data', () => {
  it('has every species with a display name, berry and main skill', () => {
    expect(COMPLETE_POKEDEX.length).toBeGreaterThanOrEqual(253);
    for (const p of COMPLETE_POKEDEX) {
      expect(p.displayName, p.name).toBeTruthy();
      expect(p.berry?.name, p.name).toBeTruthy();
      expect(p.skill?.name, p.name).toBeTruthy();
    }
  });

  it('has the seven base islands', () => {
    expect(ISLANDS.map((i) => i.shortName)).toEqual(
      expect.arrayContaining(['greengrass', 'cyan', 'taupe', 'snowdrop', 'lapis', 'powerplant', 'amber']),
    );
  });
});

describe('images (run `npm run sprites` if these fail)', () => {
  it('has a sprite for every species and form', () => {
    expect(missing(COMPLETE_POKEDEX.map((p) => `sprites/pokemon/${p.name}.webp`))).toEqual([]);
  });

  it('has an icon for every berry and ingredient', () => {
    expect(missing(berry.BERRIES.map((b) => `icons/berries/${b.name.toLowerCase()}.webp`))).toEqual([]);
    expect(
      missing(ingredient.INGREDIENTS.map((i) => `icons/ingredients/${i.longName.toLowerCase().replaceAll(' ', '-')}.webp`)),
    ).toEqual([]);
  });

  it('has every bear host and the PWA icons', () => {
    const bears = ['bewear', 'ursaluna', 'ursaring', 'beartic', 'pangoro', 'urshifu-rapid-strike', 'urshifu-single-strike', 'snorlax'];
    expect(missing(bears.map((b) => `art/bears/${b}.webp`))).toEqual([]);
    expect(missing(['icons/app-192.png', 'icons/app-512.png', 'icons/app-maskable-512.png'])).toEqual([]);
  });
});
