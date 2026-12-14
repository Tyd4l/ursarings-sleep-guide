// The weekly planner: our builds and week settings in Neroli's Lab's team simulator, and the search.
import { describe, expect, it } from 'vitest';
import { simulate, type PokemonBuild } from '@/engine';
import { planTeam, reportTeam } from '@/engine/planner';
import { DEFAULT_WEEK, islandFor, simulateTeam, teamMember, type TeamCandidate, type WeekSettings } from '@/engine/team';

const mon = (id: string, species: string, over: Partial<PokemonBuild> = {}): TeamCandidate => ({
  id,
  build: {
    species,
    level: 50,
    nature: 'Quiet',
    subskills: ['Helping Speed M', 'Ingredient Finder M', 'Inventory Up L'],
    ingredients: [0, 0, null],
    skillLevel: 3,
    ...over,
  },
});

const den: TeamCandidate[] = [
  mon('raichu', 'RAICHU', { nature: 'Adamant', subskills: ['Berry Finding S', 'Helping Speed M', 'Helping Bonus'] }),
  mon('bewear', 'BEWEAR'),
  mon('wigglytuff', 'WIGGLYTUFF', { nature: 'Bold', subskills: ['Skill Trigger M', 'Helping Speed S', 'Energy Recovery Bonus'] }),
  mon('charizard', 'CHARIZARD'),
  mon('dragonite', 'DRAGONITE'),
  mon('gengar', 'GENGAR', { nature: 'Adamant', subskills: ['Berry Finding S', 'Helping Speed M', 'Skill Trigger S'] }),
  mon('blastoise', 'BLASTOISE'),
  mon('pikachu', 'PIKACHU', { level: 20, subskills: ['Helping Speed S'] }),
];
const week = (over: Partial<WeekSettings> = {}): WeekSettings => ({ ...DEFAULT_WEEK, ...over });

describe('the week as the team simulator sees it', () => {
  it('takes fixed favourites from the island, and the week\'s picks on Greengrass Isle', () => {
    expect(islandFor(week({ island: 'cyan' })).berries.map((b) => b.name)).toEqual(['ORAN', 'PAMTRE', 'PECHA']);
    expect(islandFor(week({ island: 'greengrass', favorites: ['CHERI', 'GREPA', 'LEPPA'] })).berries.map((b) => b.name)).toEqual([
      'CHERI',
      'GREPA',
      'LEPPA',
    ]);
    const expert = islandFor(week({ island: 'GGEX', favorites: [], expert: { main: 'CHERI', subs: ['ORAN', 'PECHA'], bonus: 'skill' } }));
    expect(expert.berries.map((b) => b.name)).toEqual(['CHERI', 'ORAN', 'PECHA']);
    expect(expert.expertMode?.mainFavoriteBerry.name).toBe('CHERI');
    expect(expert.expertMode?.randomBonus).toBe('skill');
  });

  it('builds members at their own level: ingredients and subskills unlock as in the game', () => {
    const low = teamMember(mon('x', 'BEWEAR', { level: 20, ingredients: [0, 1, 0] }), false);
    expect(low.pokemonWithIngredients.ingredientList).toHaveLength(1);
    expect([...low.settings.subskills]).toEqual(['Helping Speed M']);
    const high = teamMember(mon('x', 'BEWEAR', { level: 60, ingredients: [0, 1, 0] }), false);
    expect(high.pokemonWithIngredients.ingredientList).toHaveLength(3);
    expect(high.settings.subskills.size).toBe(3);
    // Inventory Up L (unlocked at Lv. 50) raises the carry limit.
    expect(high.settings.carrySize).toBeGreaterThan(low.settings.carrySize);
  });
});

describe('a team week', () => {
  it('gives the same result every run', () => {
    const a = simulateTeam(den.slice(0, 5), week(), { days: 14 });
    const b = simulateTeam(den.slice(0, 5), week(), { days: 14 });
    expect(a.total).toBe(b.total);
    expect(a.total).toBeCloseTo(a.berries + a.skills + a.cooking, 6);
    expect(a.members).toHaveLength(5);
  });

  it('gives one helper alone about the same day as grading does', () => {
    const alone = simulateTeam([den[1]!], week({ island: 'taupe', favorites: [] }), { days: 140 });
    const solo = simulate(den[1]!.build);
    const perDay = alone.members[0]!.berryStrength / 7;
    // The same simulator, but different luck (the planner runs every team on Neroli's Lab's shared
    // random numbers, grading gives each run its own) and different lengths: within a few percent.
    expect(Math.abs(perDay - solo.berry.strengthPerDay) / solo.berry.strengthPerDay).toBeLessThan(0.06);
  });

  it('counts favourite berries double', () => {
    const raichu = [den[0]!]; // Grepa Berry
    const plain = simulateTeam(raichu, week({ island: 'greengrass', favorites: ['CHERI', 'ORAN', 'PECHA'] }), { days: 28 });
    const liked = simulateTeam(raichu, week({ island: 'greengrass', favorites: ['GREPA', 'ORAN', 'PECHA'] }), { days: 28 });
    expect(liked.members[0]!.favoredBerry).toBe(true);
    expect(liked.members[0]!.berryStrength / plain.members[0]!.berryStrength).toBeCloseTo(2, 1);
  });

  it('speeds up the main favourite on an Expert island', () => {
    const raichu = [den[0]!];
    const main = simulateTeam(raichu, week({ island: 'GGEX', favorites: [], expert: { main: 'GREPA', subs: ['ORAN', 'PECHA'], bonus: 'ingredient' } }), { days: 28 });
    const off = simulateTeam(raichu, week({ island: 'GGEX', favorites: [], expert: { main: 'CHERI', subs: ['ORAN', 'PECHA'], bonus: 'ingredient' } }), { days: 28 });
    expect(main.members[0]!.helpsPerDay).toBeGreaterThan(off.members[0]!.helpsPerDay * 1.15);
  });
});

describe('the planner', () => {
  it('picks five, keeping locked ones and leaving excluded ones out', () => {
    const plan = planTeam(den, week(), { locked: ['pikachu'], excluded: ['raichu'] });
    expect(plan.ids).toHaveLength(5);
    expect(new Set(plan.ids).size).toBe(5);
    expect(plan.ids).toContain('pikachu');
    expect(plan.ids).not.toContain('raichu');
    expect(plan.reasons.map((r) => r.id).sort()).toEqual([...plan.ids].sort());
    for (const b of plan.bench) {
      expect(plan.ids).not.toContain(b.id);
      expect(plan.ids).toContain(b.replaces);
      expect(b.replaces).not.toBe('pikachu');
    }
  });

  it('beats simply taking the five best alone, or matches it', () => {
    const plan = planTeam(den, week());
    const naive = den
      .map((c) => ({ c, t: simulateTeam([c], week(), { days: 42 }).total }))
      .sort((a, b) => b.t - a.t)
      .slice(0, 5)
      .map((x) => x.c);
    const naiveWeek = reportTeam(naive, week()).week.total;
    expect(plan.week.total).toBeGreaterThanOrEqual(naiveWeek * 0.995);
  });

  it('uses every Pokémon when the Den has five or fewer', () => {
    const plan = planTeam(den.slice(0, 3), week());
    expect(plan.ids.sort()).toEqual(['bewear', 'raichu', 'wigglytuff']);
    expect(plan.bench).toEqual([]);
  });
});
