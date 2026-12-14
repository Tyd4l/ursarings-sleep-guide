import { describe, expect, it } from 'vitest';
import { explain, type GradeSnapshot, type PokemonBuild } from '../src/engine';
import { isValidBuild } from '../src/engine/validate';
import { lineHonours, teamBoostsOf, verdictFor, type Comparable } from '../src/engine/verdict';

const snap = (percentile: number, metrics: Partial<Record<'berry' | 'ingredient' | 'skill', number>> = {}): GradeSnapshot => ({
  key: 'k',
  targetLevel: 60,
  percentile,
  grade: 'half',
  focus: ['ingredient'],
  metrics: {
    berry: { value: 0, percentile: metrics.berry ?? 50 },
    ingredient: { value: 0, percentile: metrics.ingredient ?? percentile },
    skill: { value: 0, percentile: metrics.skill ?? 50 },
  },
});
const entry = (id: string, percentile: number, metrics?: Parameters<typeof snap>[1]): Comparable => ({ id, label: id, grade: snap(percentile, metrics) });

describe('verdict against the Den', () => {
  it("says keep when it's the first of its line", () => {
    expect(verdictFor(snap(30), []).kind).toBe('first');
    expect(verdictFor(snap(30), [{ id: 'ungraded', label: 'x' }]).kind).toBe('first');
  });

  it('says upgrade when it beats the best by a clear margin', () => {
    const v = verdictFor(snap(91), [entry('a', 72), entry('b', 40)]);
    expect(v.kind).toBe('replace');
    expect(v.versus?.id).toBe('a');
  });

  it('calls it even within two points', () => {
    expect(verdictFor(snap(73), [entry('a', 72)]).kind).toBe('even');
    expect(verdictFor(snap(70.5), [entry('a', 72)]).kind).toBe('even');
  });

  it('keeps a worse catch that is the line’s best at its skill', () => {
    const v = verdictFor(snap(60, { skill: 95 }), [entry('a', 85, { skill: 40 })]);
    expect(v.kind).toBe('role');
    expect(v.role).toBe('skill');
  });

  it("doesn't keep an ingredient specialist for its berries", () => {
    expect(verdictFor(snap(10, { berry: 99 }), [entry('a', 85, { berry: 20 })]).kind).toBe('release');
  });

  it('says candy otherwise', () => {
    expect(verdictFor(snap(40), [entry('a', 85)]).kind).toBe('release');
  });

  it('crowns the best of a line and flags the best skill build', () => {
    const { crown, roles } = lineHonours([entry('a', 85, { skill: 40, berry: 10 }), entry('b', 60, { skill: 95 }), entry('c', 30, { berry: 99 })]);
    expect(crown).toBe('a');
    expect(roles.get('b')).toEqual(['skill']);
    expect(roles.has('c')).toBe(false); // great berries on an ingredient specialist earn nothing
  });
});

describe('team boosters', () => {
  const HB = 'Helping Bonus';
  const ERB = 'Energy Recovery Bonus';
  const boosting = (c: Comparable, ...teamBoosts: string[]): Comparable => ({ ...c, teamBoosts });
  const withBoosts = (percentile: number, ...teamBoosts: string[]) => ({ ...snap(percentile), teamBoosts });

  it('count only subskills unlocked at the grading level', () => {
    const build: PokemonBuild = {
      species: 'BEWEAR',
      level: 12,
      nature: 'Quiet',
      subskills: ['Helping Speed S', 'Ingredient Finder S', 'Inventory Up S', HB, ERB],
      ingredients: [0, null, null],
      skillLevel: 1,
    };
    expect(teamBoostsOf(build, 60)).toEqual([]); // the 4th slot unlocks at Lv 70
    expect(teamBoostsOf(build, 70)).toEqual([HB]);
    expect(teamBoostsOf({ ...build, subskills: [HB, 'Helping Speed S'] }, 60)).toEqual([HB]);
  });

  it("keep the line's only team booster instead of advising candy", () => {
    const v = verdictFor(withBoosts(30, HB), [entry('a', 85)]);
    expect(v.kind).toBe('role');
    expect(v.role).toBe('team');
    expect(v.versus).toBeUndefined();
  });

  it('keep a better booster over the current one, and only a clearly better one', () => {
    const v = verdictFor(withBoosts(50, HB), [entry('a', 85), boosting(entry('b', 40), HB)]);
    expect(v.role).toBe('team');
    expect(v.versus?.id).toBe('b');
    expect(verdictFor(withBoosts(41, HB), [entry('a', 85), boosting(entry('b', 40), HB)]).kind).toBe('release');
    expect(verdictFor(withBoosts(30, HB), [boosting(entry('a', 85), HB)]).kind).toBe('release'); // the crown already boosts
  });

  it('rank two boosters above one, whatever the grade', () => {
    expect(verdictFor(withBoosts(20, HB, ERB), [entry('a', 85), boosting(entry('b', 70), HB)]).role).toBe('team');
    expect(verdictFor(withBoosts(70, HB), [entry('a', 85), boosting(entry('b', 20), HB, ERB)]).kind).toBe('release');
  });

  it("flag the line's best booster in the Den, unless it's the crown", () => {
    const line = [entry('a', 85), boosting(entry('b', 40), HB), boosting(entry('c', 30), HB, ERB), boosting(entry('d', 60), ERB)];
    expect(lineHonours(line).roles.get('c')).toEqual(['team']);
    expect(lineHonours(line).roles.has('b')).toBe(false);
    expect(lineHonours([boosting(entry('a', 85), HB), boosting(entry('b', 40), HB)]).roles.size).toBe(0);
  });
});

describe('explain', () => {
  const bewear: PokemonBuild = {
    species: 'BEWEAR',
    level: 60,
    nature: 'Jolly', // ↑ EXP, ↓ ingredient finding: bad for an ingredient specialist
    subskills: ['Helping Speed M', 'Sleep EXP Bonus', 'Ingredient Finder S'],
    ingredients: [0, 0, 0],
    skillLevel: 2,
  };

  it('measures each trait, leaving out the ones that change nothing', () => {
    const factors = explain(bewear);
    const byName = Object.fromEntries(factors.map((f) => [f.name, f.effect]));
    expect(byName['Helping Speed M']).toBeGreaterThan(0.05);
    expect(byName['Ingredient Finder S']).toBeGreaterThan(0.05);
    expect(byName['Jolly']).toBeLessThan(-0.05);
    expect(byName['Sleep EXP Bonus']).toBeUndefined();
    // best first, worst last
    expect(factors[0]!.effect).toBeGreaterThan(factors[factors.length - 1]!.effect);
  });
});

describe('build validation (data read from files)', () => {
  const ok: PokemonBuild = { species: 'BEWEAR', level: 30, nature: 'Quiet', subskills: ['Helping Speed M'], ingredients: [0, 1, null], skillLevel: 2 };
  it('accepts a sound build', () => expect(isValidBuild(ok)).toBe(true));
  it.each([
    ['unknown species', { ...ok, species: 'MISSINGNO' }],
    ['unknown nature', { ...ok, nature: 'Grumpy' }],
    ['level out of range', { ...ok, level: 0 }],
    ['skill level above the max', { ...ok, skillLevel: 99 }],
    ['duplicate subskills', { ...ok, subskills: ['Helping Speed M', 'Helping Speed M'] }],
    ['unknown subskill', { ...ok, subskills: ['Super Speed'] }],
    ['ingredient option that does not exist', { ...ok, ingredients: [0, 9, null] }],
    ['not an object', 'BEWEAR'],
  ])('rejects %s', (_, build) => expect(isValidBuild(build)).toBe(false));
});
