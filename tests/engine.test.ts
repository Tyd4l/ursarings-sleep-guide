import { TeamSimulator } from 'nerolis-lab-sim';
import { CarrySizeUtils, COMPLETE_POKEDEX, ingredientSetToFloatFlat, ISLANDS, nature, subskill } from 'sleepapi-common';
import { describe, expect, it } from 'vitest';
import { FULL_DAYS } from '@/engine/engines/team-of-one';
import {
  DEFAULT_CONTEXT,
  getSpecies,
  project,
  randomStream,
  rate,
  rollSubskills,
  seededRandom,
  simulate,
  skillLevelAt,
  SUBSKILL_RARITY_ODDS,
  type PokemonBuild,
} from '../src/engine';
import { REFERENCE_BUILDS } from './fixtures/references';

const bewear: PokemonBuild = {
  species: 'BEWEAR',
  level: 60,
  nature: 'Quiet',
  subskills: ['Ingredient Finder M', 'Helping Speed M', 'Inventory Up L', 'Skill Trigger S', 'Berry Finding S'],
  ingredients: [0, 1, 0],
  skillLevel: 3,
};

describe('production', () => {
  it("gives the same day as running Neroli's Lab's team simulator directly", () => {
    const mon = getSpecies('BEWEAR');
    // Lv 60: the first three subskills are unlocked.
    const unlocked = new Set([subskill.INGREDIENT_FINDER_M.name, subskill.HELPING_SPEED_M.name, subskill.INVENTORY_L.name]);
    const simulator = new TeamSimulator({
      settings: {
        camp: false,
        // The engine's default schedule: asleep 03:00–10:00.
        bedtime: { hour: 3, minute: 0, second: 0 },
        wakeup: { hour: 10, minute: 0, second: 0 },
        includeCooking: false,
        stockpiledIngredients: ingredientSetToFloatFlat([]),
        potSize: 0,
        island: { ...ISLANDS.find((i) => i.shortName === 'greengrass')!, areaBonus: 0, berries: [] },
      },
      members: [
        {
          pokemonWithIngredients: { pokemon: mon, ingredientList: [mon.ingredient0[0]!, mon.ingredient30[1]!, mon.ingredient60[0]!] },
          settings: {
            level: 60,
            ribbon: 0,
            carrySize: CarrySizeUtils.calculateCarrySize({
              baseWithEvolutions: CarrySizeUtils.baseCarrySize(mon),
              subskillsLevelLimited: unlocked,
              ribbon: 0,
              camp: false,
            }),
            nature: nature.QUIET,
            skillLevel: 3,
            subskills: unlocked,
            externalId: 'direct',
            sneakySnacking: false,
          },
        },
      ],
      iterations: FULL_DAYS,
      // The app's own random numbers (see src/engine/random.ts), seeded as a plain run is.
      rng: randomStream(1),
    });
    for (let day = 0; day < FULL_DAYS; day++) simulator.simulate();
    const direct = simulator.results().members[0]!;
    const ours = simulate(bewear);

    expect(ours.dayHelps).toBeCloseTo(direct.advanced.dayHelps, 9);
    expect(ours.nightHelps).toBeCloseTo(direct.advanced.nightHelps, 9);
    expect(ours.skill.triggersPerDay).toBeCloseTo(direct.skillProcs, 9);
    expect(ours.berry.perDay).toBeCloseTo(direct.produceTotal.berries.reduce((s, b) => s + b.amount, 0), 9);
    expect(ours.ingredientsPerDay).toBeCloseTo(direct.produceTotal.ingredients.reduce((s, i) => s + i.amount, 0), 9);
  });

  it('follows the sleep schedule', () => {
    expect(DEFAULT_CONTEXT.bedtime).toBe('03:00');
    expect(DEFAULT_CONTEXT.wakeup).toBe('10:00');
    const late = simulate(bewear); // asleep 03:00–10:00 (7 h)
    const early = simulate(bewear, { context: { ...DEFAULT_CONTEXT, bedtime: '22:00', wakeup: '07:00' } }); // 9 h
    expect(late.dayHelps + late.nightHelps).toBeCloseTo(late.helpsPerDay, 9);
    // More sleep restores more energy, so the longer sleeper helps more often over the day.
    expect(early.averageEnergy).toBeGreaterThan(late.averageEnergy);
    expect(early.nightHelps).toBeGreaterThan(late.nightHelps);
  });

  it('computes the help interval with the published formula', () => {
    // Bewear: base 46m40s = 2800 s. Lv 60: × (1 − 0.002 × 59) = 0.882. Quiet: speed × 1.
    // Helping Speed M: × 0.86. round(0.86 × 0.882, 4) = 0.7585 → 0.7585 × 2800 = 2123.8 → 2123 s.
    expect(getSpecies('BEWEAR').frequency).toBe(2800);
    expect(simulate(bewear).helpInterval).toBe(2123);
  });

  it('adds Skill Level Up levels as their slots unlock', () => {
    const young: PokemonBuild = { ...bewear, level: 12, subskills: ['Helping Speed S', 'Skill Level Up M', 'Skill Level Up S'], skillLevel: 2 };
    expect(skillLevelAt(young, 12)).toBe(2); // nothing unlocked yet: base is 2
    expect(skillLevelAt(young, 25)).toBe(4); // Skill Level Up M at Lv 25: +2
    expect(skillLevelAt(young, 50)).toBe(5); // Skill Level Up S at Lv 50: +1
  });

  it('averages ingredient slots that are still unknown over every option', () => {
    const stufful: PokemonBuild = { ...bewear, species: 'STUFFUL', level: 12, ingredients: [0, null, null], skillLevel: 1 };
    const projected = project(stufful, 60);
    const mon = getSpecies('STUFFUL');
    const all = [];
    for (let b = 0; b < mon.ingredient30.filter((s) => s.amount > 0).length; b++)
      for (let c = 0; c < mon.ingredient60.filter((s) => s.amount > 0).length; c++)
        all.push(simulate({ ...stufful, level: 60, skillLevel: skillLevelAt(stufful, 60), ingredients: [0, b, c] }));
    const mean = all.reduce((s, p) => s + p.ingredientValuePerDay, 0) / all.length;
    expect(all.length).toBeGreaterThan(1);
    // The projection's runs share one run's length, so it's close to (not exactly) the full-length mean.
    expect(Math.abs(projected.ingredientValuePerDay / mean - 1)).toBeLessThan(0.015);
  });

  // Pinned results for reference builds across specialties and skill types. If a data sync
  // changes these, the snapshot diff shows exactly what moved: review it before accepting.
  const references = REFERENCE_BUILDS;
  it.each(references)('pins the day of $species at Lv $level', (build) => {
    const p = simulate(build);
    const r = (x: number) => Math.round(x * 1000) / 1000;
    expect({
      helpInterval: p.helpInterval,
      helpsPerDay: r(p.helpsPerDay),
      sneakySnackHelps: p.sneakySnackHelps,
      carryLimit: p.carryLimit,
      berriesPerDay: r(p.berry.perDay),
      berryStrengthPerDay: r(p.berry.strengthPerDay),
      ingredients: p.ingredients.map((i) => `${i.longName} ${r(i.perDay)}`),
      skill: `${p.skill.name} Lv ${p.skill.level}: ${r(p.skill.triggersPerDay)}/day × ${r(p.skill.effectEach)} ${p.skill.unit}`,
    }).toMatchSnapshot();
  });

  it('simulates every species and form without errors', () => {
    for (const p of COMPLETE_POKEDEX) {
      const day = simulate({ species: p.name, level: 60, nature: 'Bashful', subskills: [], ingredients: [0, 0, 0], skillLevel: 1 }, { days: 7 });
      expect(day.helpsPerDay, p.name).toBeGreaterThan(20);
      expect(day.berry.perDay + day.ingredientsPerDay, p.name).toBeGreaterThan(0);
      expect(Number.isFinite(day.skill.triggersPerDay), p.name).toBe(true);
    }
  });
});

describe('subskill rolls', () => {
  const rarityOf = new Map(subskill.SUBSKILLS.map((s) => [s.name, s.rarity]));

  it('roll each slot with the measured rarity odds, never twice the same subskill', () => {
    const random = seededRandom(7);
    const counts = { gold: 0, silver: 0, white: 0 };
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const rolled = rollSubskills(random);
      expect(new Set(rolled).size).toBe(5);
      counts[rarityOf.get(rolled[0]!)!]++;
    }
    // First slot: the pools are full, so the odds show directly (±1.5 points).
    expect(Math.abs(counts.gold / n - SUBSKILL_RARITY_ODDS.gold)).toBeLessThan(0.015);
    expect(Math.abs(counts.silver / n - SUBSKILL_RARITY_ODDS.silver)).toBeLessThan(0.015);
    expect(Math.abs(counts.white / n - SUBSKILL_RARITY_ODDS.white)).toBeLessThan(0.015);
  });

  it('turn a fifth white into gold', () => {
    // Every rarity roll lands on white (0.99); the subskill picks are 0.
    const alwaysWhite = () => 0.99;
    const rolled = rollSubskills(alwaysWhite);
    expect(rolled.slice(0, 4).map((s) => rarityOf.get(s))).toEqual(['white', 'white', 'white', 'white']);
    expect(rarityOf.get(rolled[4]!)).toBe('gold');
  });
});

// A grade simulates hundreds of catches for weeks each: a few seconds per grade.
describe('rating', { timeout: 30_000 }, () => {
  it('puts a textbook ingredient Bewear at the top and an EXP-subskill one at the bottom', () => {
    const top = rate(bewear, { samples: 1500 });
    expect(top.focus).toEqual(['ingredient']);
    expect(top.percentile).toBeGreaterThan(95);

    const bottom = rate({ ...bewear, nature: 'Jolly', subskills: ['Sleep EXP Bonus', 'Dream Shard Bonus', 'Research EXP Bonus', 'Inventory Up S', 'Helping Speed S'] }, { samples: 1500 });
    expect(bottom.percentile).toBeLessThan(10);
    expect(bottom.grade).toBe('new');
  });

  it('grades berry specialists on berries', () => {
    const pikachu: PokemonBuild = { species: 'PIKACHU', level: 60, nature: 'Adamant', subskills: ['Helping Speed M', 'Berry Finding S', 'Helping Bonus'], ingredients: [0, 0, 0], skillLevel: 1 };
    const r = rate(pikachu, { samples: 1500 });
    expect(r.focus).toEqual(['berry']);
    expect(r.metrics.berry.percentile).toBeGreaterThan(95);
  });

  it('gives the same grade every time', () => {
    const a = rate(bewear, { samples: 800 });
    const b = rate(bewear, { samples: 800 });
    expect(b.percentile).toBe(a.percentile);
    expect(b.metrics.berry.median).toBe(a.metrics.berry.median);
  });

  it('ranks a faster build above an otherwise identical slower one', () => {
    const plain: PokemonBuild = { ...bewear, nature: 'Bashful', subskills: ['Inventory Up S', 'Sleep EXP Bonus', 'Dream Shard Bonus'] };
    const faster: PokemonBuild = { ...plain, subskills: ['Helping Speed M', 'Sleep EXP Bonus', 'Dream Shard Bonus'] };
    expect(rate(faster, { samples: 800 }).percentile).toBeGreaterThan(rate(plain, { samples: 800 }).percentile);
  });
});
