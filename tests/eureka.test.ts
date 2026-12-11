// Eureka Seed species (Mew, Darkrai…): empty slots, grading against fully seeded ones, seed advice.
import { describe, expect, it } from 'vitest';
import {
  appraise,
  EMPTY_SLOT,
  EUREKA_SUBSKILL_POOL,
  getSpecies,
  ingredientOptions,
  isEureka,
  ratingBasis,
  rollEurekaSubskills,
  seedAdvice,
  seededRandom,
  simulate,
  type PokemonBuild,
} from '@/engine';
import { isValidBuild } from '@/engine/validate';

const darkrai = (over: Partial<PokemonBuild> = {}): PokemonBuild => ({
  species: 'DARKRAI',
  level: 60,
  nature: 'Quiet',
  subskills: [],
  ingredients: [0, EMPTY_SLOT, EMPTY_SLOT],
  skillLevel: 1,
  ...over,
});

describe('Eureka Seed species', () => {
  it('are recognised from the data', () => {
    expect(isEureka(getSpecies('DARKRAI'))).toBe(true);
    expect(isEureka(getSpecies('MEW'))).toBe(true);
    expect(isEureka(getSpecies('BEWEAR'))).toBe(false);
    expect(isEureka(getSpecies('PIKACHU'))).toBe(false);
  });

  it('leave an empty ingredient slot out, as if it were not unlocked', () => {
    const opts = ingredientOptions(getSpecies('DARKRAI'));
    const first = opts[0][0]!.ingredient.longName;
    const alone = simulate(darkrai());
    expect(alone.ingredients.map((i) => i.longName)).toEqual([first]);

    const apple = opts[1].findIndex((s) => s.ingredient.longName === 'Fancy Apple');
    const two = simulate(darkrai({ ingredients: [0, apple, EMPTY_SLOT] }));
    expect(two.ingredients.map((i) => i.longName).sort()).toEqual([first, 'Fancy Apple'].sort());
    // The filled slots share every ingredient help between them.
    expect(two.ingredientsPerDay).toBeGreaterThan(alone.ingredientsPerDay);
  });

  it('keep subskills on their own slot when later ones are empty', () => {
    const none = simulate(darkrai({ level: 30 }));
    const one = simulate(darkrai({ level: 30, subskills: ['Helping Speed M'] }));
    expect(one.helpInterval).toBeLessThan(none.helpInterval);
    // Lv. 30 unlocks two slots: a subskill in the second one counts, a third one doesn't yet.
    const three = simulate(darkrai({ level: 30, subskills: ['Helping Speed M', 'Helping Speed S', 'Berry Finding S'] }));
    const two = simulate(darkrai({ level: 30, subskills: ['Helping Speed M', 'Helping Speed S'] }));
    expect(three.berry.perDay).toBeCloseTo(two.berry.perDay, 6);
  });

  it('may have empty slots only after the first, filled in order', () => {
    expect(isValidBuild(darkrai())).toBe(true);
    expect(isValidBuild(darkrai({ ingredients: [0, 1, EMPTY_SLOT] }))).toBe(true);
    expect(isValidBuild(darkrai({ ingredients: [EMPTY_SLOT, EMPTY_SLOT, EMPTY_SLOT] }))).toBe(false);
    expect(isValidBuild(darkrai({ ingredients: [0, EMPTY_SLOT, 1] }))).toBe(false);
    expect(isValidBuild({ ...darkrai(), species: 'BEWEAR' })).toBe(false);
  });

  it('are compared with fully seeded ones: five different subskills from the pool', () => {
    const random = seededRandom(7);
    for (let i = 0; i < 50; i++) {
      const rolled = rollEurekaSubskills(random);
      expect(rolled).toHaveLength(5);
      expect(new Set(rolled).size).toBe(5);
      for (const s of rolled) expect(EUREKA_SUBSKILL_POOL).toContain(s);
    }
    // An empty Darkrai is far behind a seeded one.
    const empty = appraise(darkrai(), { samples: 200, seedAdvice: false });
    expect(empty.rating.percentile).toBeLessThan(25);
  });
});

describe('Eureka Seed advice', () => {
  const basisFor = (b: PokemonBuild) => ratingBasis(b, { samples: 200, targetLevel: 60 });

  it('weighs filling the next empty slots and re-rolling the filled ones', () => {
    const b = darkrai({ subskills: ['Helping Speed M'], ingredients: [0, 1, EMPTY_SLOT] });
    const advice = seedAdvice(b, basisFor(b));
    const kinds = advice.options.map((o) => `${o.action} ${o.target} ${o.slot}`).sort();
    expect(kinds).toEqual(
      ['fill ingredient 2', 'fill subskill 1', 'reroll ingredient 0', 'reroll ingredient 1', 'reroll subskill 0'].sort(),
    );
    expect(advice.emptySubskills).toBe(4);
    expect(advice.emptyIngredients).toBe(1);
    for (const o of advice.options) {
      // Turning a bad re-roll down means a seed never costs anything.
      expect(o.gain).toBeGreaterThanOrEqual(-1e-9);
      expect(o.chanceBetter).toBeGreaterThanOrEqual(0);
      expect(o.chanceBetter).toBeLessThanOrEqual(1);
      expect(o.picks).toBeGreaterThan(1);
    }
    // Sorted best first.
    for (let i = 1; i < advice.options.length; i++) expect(advice.options[i - 1]!.gain).toBeGreaterThanOrEqual(advice.options[i]!.gain);
  });

  it('puts filling an empty Darkrai first, and slots beyond the grading level last', () => {
    const empty = darkrai();
    expect(seedAdvice(empty, basisFor(empty)).options[0]!.action).toBe('fill');

    const three = darkrai({ subskills: ['Helping Speed M', 'Ingredient Finder M', 'Skill Trigger M'] });
    const advice = seedAdvice(three, basisFor(three));
    const fourth = advice.options.find((o) => o.action === 'fill' && o.target === 'subskill')!;
    expect(fourth.unlockLevel).toBe(70);
    expect(fourth.beyondGrade).toBe(true);
    expect(fourth.gain).toBeCloseTo(0, 9);
  });

  it('comes with the appraisal of Eureka species only', () => {
    expect(appraise(darkrai(), { samples: 100 }).seeds).toBeDefined();
    expect(appraise(darkrai(), { samples: 100, seedAdvice: false }).seeds).toBeUndefined();
    const bewear: PokemonBuild = { species: 'BEWEAR', level: 30, nature: 'Quiet', subskills: ['Helping Speed M', 'Ingredient Finder M'], ingredients: [0, 0, null], skillLevel: 1 };
    expect(appraise(bewear, { samples: 100 }).seeds).toBeUndefined();
  });
});
