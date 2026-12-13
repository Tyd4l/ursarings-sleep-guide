// The replacement engine stays ready: Neroli's Lab's team simulator with a team of one
// (engines/team-of-one.ts) is compared with the single-Pokémon simulator the app uses today
// (engines/single.ts), every time the tests run, the weekly data sync included. If a sync makes
// the two drift apart, this fails and the sync report says so, long before the day the
// single-Pokémon simulator is removed upstream. Both runs are seeded, so results never flicker.
//
// The two are different simulators, so they don't match exactly: help timing is identical, helps
// and berries agree within a few percent, and the newer one counts skill triggers and some skills
// (extra helps, Disguise) a little differently. Grades compare like with like, so they agree more
// closely than the raw numbers. The limits below leave room for that, not for a broken engine.
import { afterEach, describe, expect, it } from 'vitest';
import { appraise, PRODUCTION_ENGINE, rate, useProductionEngine, type PokemonBuild } from '@/engine';
import { simulateSingle } from '@/engine/engines/single';
import { simulateTeamOfOne } from '@/engine/engines/team-of-one';
import { REFERENCE_BUILDS } from './fixtures/references';

afterEach(() => useProductionEngine(PRODUCTION_ENGINE));

const ratio = (a: number, b: number) => (b === 0 ? (a === 0 ? 1 : Infinity) : a / b);

describe('the replacement engine (team of one) against the one in use', () => {
  it('is the switch the app ships with', () => {
    expect(PRODUCTION_ENGINE).toBe('single');
  });

  it.each(REFERENCE_BUILDS)('agrees on the day of $species at Lv $level', (build) => {
    const single = simulateSingle(build, { monteCarloIterations: 500 });
    const team = simulateTeamOfOne(build, { quality: 'full' });
    expect(team.helpInterval).toBe(single.helpInterval);
    expect(ratio(team.helpsPerDay, single.helpsPerDay)).toBeGreaterThan(0.9);
    expect(ratio(team.helpsPerDay, single.helpsPerDay)).toBeLessThan(1.1);
    expect(ratio(team.berry.strengthPerDay, single.berry.strengthPerDay)).toBeGreaterThan(0.75);
    expect(ratio(team.berry.strengthPerDay, single.berry.strengthPerDay)).toBeLessThan(1.3);
    expect(ratio(team.ingredientValuePerDay, single.ingredientValuePerDay)).toBeGreaterThan(0.75);
    expect(ratio(team.ingredientValuePerDay, single.ingredientValuePerDay)).toBeLessThan(1.4);
    expect(ratio(team.skill.triggersPerDay, single.skill.triggersPerDay)).toBeGreaterThan(0.75);
    expect(ratio(team.skill.triggersPerDay, single.skill.triggersPerDay)).toBeLessThan(1.3);
    expect(team.skill.effectEach).toBe(single.skill.effectEach);
    expect(team.ingredients.map((i) => i.longName).sort()).toEqual(single.ingredients.map((i) => i.longName).sort());
  });

  const graded: PokemonBuild[] = [
    { species: 'BEWEAR', level: 30, nature: 'Quiet', subskills: ['Ingredient Finder M', 'Helping Speed M'], ingredients: [0, 1, 2], skillLevel: 3 },
    { species: 'BEWEAR', level: 30, nature: 'Jolly', subskills: ['Sleep EXP Bonus', 'Research EXP Bonus'], ingredients: [0, 0, 0], skillLevel: 3 },
    { species: 'RAICHU', level: 40, nature: 'Adamant', subskills: ['Berry Finding S', 'Helping Speed M', 'Inventory Up S'], ingredients: [0, 0, 0], skillLevel: 3 },
    { species: 'WIGGLYTUFF', level: 40, nature: 'Careful', subskills: ['Skill Trigger M', 'Helping Speed S', 'Skill Level Up S'], ingredients: [0, 0, 0], skillLevel: 4 },
    { species: 'SYLVEON', level: 40, nature: 'Lonely', subskills: ['Helping Speed S', 'Inventory Up M', 'Skill Trigger S'], ingredients: [0, 0, 0], skillLevel: 3 },
  ];
  it.each(graded)('grades $species ($nature) within 20 points', (build) => {
    useProductionEngine('single');
    const single = rate(build, { targetLevel: 60, samples: 600 }).percentile;
    useProductionEngine('team');
    const team = rate(build, { targetLevel: 60, samples: 600 }).percentile;
    expect(Math.abs(team - single)).toBeLessThan(20);
  });

  it('runs a whole appraisal, Eureka Seed advice included', () => {
    useProductionEngine('team');
    const darkrai: PokemonBuild = { species: 'DARKRAI', level: 40, nature: 'Quiet', subskills: ['Helping Speed M'], ingredients: [0, 1, -1], skillLevel: 2 };
    const a = appraise(darkrai, { targetLevel: 60, samples: 200 });
    expect(a.rating.percentile).toBeGreaterThanOrEqual(0);
    expect(a.rating.percentile).toBeLessThanOrEqual(100);
    expect(a.factors.length).toBeGreaterThan(0);
    expect(a.seeds?.options.length).toBeGreaterThan(0);
  });
});
