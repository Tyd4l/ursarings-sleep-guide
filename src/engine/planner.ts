// Picks the week's team of five from the Den. Every team is judged by Neroli's Lab's team
// simulator (team.ts): berries (favourites count double), skills, and the week's dish cooked from
// the team's ingredients. Trying every five of a full Den is out of reach (100 Pokémon make 75
// million teams), so the search narrows down in steps:
//   1. Screen: each Pokémon alone, to find a first core of four.
//   2. Fit: each Pokémon added to that core, which shows what it adds in a real team, support and
//      cooking included. The best sixteen go on.
//   3. Refine: swap members for those sixteen while the team gets stronger.
//   4. Report: a long run of the final team, what each member adds (the team without it), and the
//      closest alternatives to its weakest member, measured the same long way.
import { DEFAULT_CONTEXT, type ProductionContext } from './types';
import { recipesAt, simulateTeam, type TeamCandidate, type TeamWeek, type WeekSettings } from './team';
import type { UserRecipes } from 'nerolis-lab-sim';
import { flatToIngredientSet } from 'sleepapi-common';

/** Days per run in each step: short runs to compare, a long one to report. */
export const SCREEN_DAYS = 21;
export const SEARCH_DAYS = 42;
export const FINAL_DAYS = 350;
const POOL_SIZE = 16;
const BENCH_SIZE = 5;
const TEAM_SIZE = 5;

export interface PlanOptions {
  context?: ProductionContext;
  /** Den entries that must be in the team. */
  locked?: string[];
  /** Den entries left out this week. */
  excluded?: string[];
  onProgress?: (share: number) => void;
}

/** What the team would lose per week without this member. */
export interface MemberReason {
  id: string;
  adds: number;
  berries: number;
  skills: number;
  cooking: number;
}

/** A Pokémon left on the bench, and how the team would do with it in for the weakest member. */
export interface BenchEntry {
  id: string;
  /** In place of this member… */
  replaces: string;
  /** …the week changes by this much (negative: weaker). */
  change: number;
}

export interface TeamReport {
  ids: string[];
  week: TeamWeek;
  reasons: MemberReason[];
}

export interface TeamPlan extends TeamReport {
  bench: BenchEntry[];
  /** Team simulations run, and how many Pokémon were considered. */
  runs: number;
  considered: number;
}

/** A team's long run, and what each member adds to it. */
export function reportTeam(team: TeamCandidate[], week: WeekSettings, options: { context?: ProductionContext; recipes?: UserRecipes } = {}): TeamReport {
  const recipes = options.recipes ?? recipesAt(week.recipeLevel);
  const run = { context: options.context, recipes };
  const full = simulateTeam(team, week, { ...run, days: FINAL_DAYS });
  const reasons = team.map((member) => {
    const without = simulateTeam(team.filter((m) => m !== member), week, { ...run, days: FINAL_DAYS / 2 });
    return {
      id: member.id,
      adds: full.total - without.total,
      berries: full.berries - without.berries,
      skills: full.skills - without.skills,
      cooking: full.cooking - without.cooking,
    };
  });
  return { ids: team.map((m) => m.id), week: full, reasons };
}

export function planTeam(candidates: TeamCandidate[], week: WeekSettings, options: PlanOptions = {}): TeamPlan {
  const context = options.context ?? DEFAULT_CONTEXT;
  const recipes = recipesAt(week.recipeLevel);
  const progress = options.onProgress ?? (() => {});
  const excluded = new Set(options.excluded ?? []);
  const pool = candidates.filter((c) => !excluded.has(c.id));
  const locked = (options.locked ?? []).map((id) => pool.find((c) => c.id === id)).filter((c): c is TeamCandidate => Boolean(c)).slice(0, TEAM_SIZE);
  const lockedIds = new Set(locked.map((c) => c.id));
  const free = pool.filter((c) => !lockedIds.has(c.id));

  let runs = 0;
  const totals = new Map<string, number>();
  const total = (team: TeamCandidate[], days: number) => {
    const key = `${days}|${team.map((c) => c.id).sort().join(',')}`;
    let t = totals.get(key);
    if (t === undefined) {
      runs++;
      t = simulateTeam(team, week, { context, recipes, days }).total;
      totals.set(key, t);
    }
    return t;
  };

  const finish = (team: TeamCandidate[], bench: BenchEntry[]): TeamPlan => {
    progress(0.92);
    const report = reportTeam(team, week, { context, recipes });
    runs += 1 + team.length;
    progress(1);
    return { ...report, bench, runs, considered: pool.length };
  };

  if (locked.length >= TEAM_SIZE || pool.length <= TEAM_SIZE) {
    const team = locked.length >= TEAM_SIZE ? locked : [...locked, ...free];
    return finish(team, []);
  }

  // 1. Screen: alone, each Pokémon's berries and skill, plus its ingredients at what the week's
  // dish turns ingredient value into (cooking needs a team to fill recipes, so it's estimated).
  const dishRecipes = week.dish === 'curry' ? recipes.curries : week.dish === 'salad' ? recipes.salads : recipes.desserts;
  const top = dishRecipes.slice(0, 5);
  const rawValue = (r: (typeof top)[number]) => flatToIngredientSet(r.ingredients).reduce((s, i) => s + i.amount * i.ingredient.value, 0);
  const cookFactor = top.length ? top.reduce((s, r) => s + r.valueMax / Math.max(1, rawValue(r)), 0) / top.length : 1;
  const solo = new Map<string, number>();
  free.forEach((c, i) => {
    runs++;
    const w = simulateTeam([c], week, { context, recipes, days: SCREEN_DAYS });
    solo.set(c.id, w.berries + w.skills + (w.members[0]?.ingredientValue ?? 0) * cookFactor);
    progress((0.15 * (i + 1)) / free.length);
  });
  const bySolo = [...free].sort((a, b) => solo.get(b.id)! - solo.get(a.id)!);
  const core = [...locked, ...bySolo.filter((c) => !lockedIds.has(c.id))].slice(0, TEAM_SIZE - 1);
  const coreIds = new Set(core.map((c) => c.id));

  // 2. Fit: what each one adds to that core.
  const coreTotal = total(core, SCREEN_DAYS);
  const others = free.filter((c) => !coreIds.has(c.id));
  const fit = new Map<string, number>();
  others.forEach((c, i) => {
    fit.set(c.id, total([...core, c], SCREEN_DAYS) - coreTotal);
    progress(0.15 + (0.35 * (i + 1)) / others.length);
  });
  const byFit = [...others].sort((a, b) => fit.get(b.id)! - fit.get(a.id)!);
  const shortlist = [...core.filter((c) => !lockedIds.has(c.id)), ...byFit.slice(0, POOL_SIZE)];

  // 3. Refine: swap a member for a shortlisted one whenever the team gets stronger.
  let team = [...core, byFit[0]!];
  let best = total(team, SEARCH_DAYS);
  for (let pass = 0; pass < 4; pass++) {
    let improved = false;
    for (let slot = 0; slot < team.length; slot++) {
      if (lockedIds.has(team[slot]!.id)) continue;
      for (const c of shortlist) {
        if (team.includes(c)) continue;
        const trial = team.map((m, i) => (i === slot ? c : m));
        const t = total(trial, SEARCH_DAYS);
        if (t > best * 1.0005) {
          team = trial;
          best = t;
          improved = true;
        }
      }
      progress(Math.min(0.85, 0.5 + 0.35 * ((pass * team.length + slot + 1) / (team.length * 2))));
    }
    if (!improved) break;
  }

  // 4. Report, then the best of the rest, each in place of the member the team needs least
  // (by the report, so the screen and the bench agree on who that is).
  progress(0.9);
  const report = reportTeam(team, week, { context, recipes });
  runs += 1 + team.length;
  const weakest = report.reasons
    .filter((r) => !lockedIds.has(r.id))
    .sort((a, b) => a.adds - b.adds)
    .map((r) => team.find((m) => m.id === r.id)!)[0];
  // Short runs pick the five closest; long runs measure them, so "Try it" shows the same change.
  const bench: BenchEntry[] = weakest
    ? shortlist
        .filter((c) => !team.includes(c))
        .map((c) => ({ c, quick: total(team.map((m) => (m === weakest ? c : m)), SEARCH_DAYS) }))
        .sort((a, b) => b.quick - a.quick)
        .slice(0, BENCH_SIZE)
        .map(({ c }) => ({ id: c.id, replaces: weakest.id, change: total(team.map((m) => (m === weakest ? c : m)), FINAL_DAYS) - report.week.total }))
        .sort((a, b) => b.change - a.change)
    : [];
  progress(1);
  return { ...report, bench, runs, considered: pool.length };
}
