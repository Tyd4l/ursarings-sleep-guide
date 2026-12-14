// Keep, replace or release: how a catch compares with the Pokémon of its line already in the Den.
// Grades are percentiles within each species, so they measure the quality of the roll and can be
// compared across a line's stages (a great Stufful rolls into a great Bewear).
import { subskill } from 'sleepapi-common';
import type { GradeSnapshot } from './appraisal';
import { unlockedSubskillSlots } from './production';
import type { Metric, PokemonBuild } from './types';

export type VerdictKind = 'first' | 'replace' | 'even' | 'role' | 'release';

/** What a second keeper can be kept for: one output, or boosting the team. */
export type Role = Metric | 'team';

export interface Verdict {
  kind: VerdictKind;
  /** The Den entry it was compared with (the line's best, or the best at the role). */
  versus?: { id: string; label: string; percentile: number };
  role?: Role;
}

export interface Comparable {
  id: string;
  label: string;
  grade?: GradeSnapshot;
  /** Its team-boosting subskills (teamBoostsOf), if any. */
  teamBoosts?: string[];
}

/**
 * Subskills that help every teammate, not just the Pokémon itself. A grade counts only the share
 * that stays with the Pokémon: about a quarter of what they add to a team of five (measured on
 * 2026-12-14), so a catch carrying one grades lower than its worth to a team. The best of a line
 * at boosting the team is kept for it ('team' role) instead of being advised for candy.
 */
export const TEAM_BOOSTERS: string[] = [subskill.HELPING_BONUS.name, subskill.ENERGY_RECOVERY_BONUS.name];

/** The team-boosting subskills a build has unlocked at the level it's graded at, as its grade counts them. */
export const teamBoostsOf = (build: PokemonBuild, gradeLevel: number): string[] =>
  build.subskills.slice(0, unlockedSubskillSlots(Math.max(build.level, gradeLevel))).filter((s) => TEAM_BOOSTERS.includes(s));

/** Which of two catches boosts the team more: more boosters first, then the better grade. */
const boostsMore = (a: { boosts: number; percentile: number }, b: { boosts: number; percentile: number }, margin = 0) =>
  a.boosts > b.boosts || (a.boosts === b.boosts && a.percentile >= b.percentile + margin);

/** Within this many percentile points, two catches count as even. */
export const EVEN_MARGIN = 2;
/** A catch is worth keeping for a second role when it's this good at it, and the line's best there. */
export const ROLE_THRESHOLD = 90;

/**
 * Roles worth a second keeper: the species' own specialty, and its main skill (a strong skill
 * trigger is a real reason to keep a second berry or ingredient Pokémon). Not outputs the species
 * isn't built for: a Bewear with great berries is still no berry specialist.
 */
export const rolesFor = (focus: Metric[]): Metric[] => [...new Set<Metric>([...focus, 'skill'])];

export function verdictFor(
  candidate: Pick<GradeSnapshot, 'percentile' | 'metrics' | 'focus'> & { teamBoosts?: string[] },
  others: Comparable[],
): Verdict {
  const graded = others.filter((o): o is Comparable & { grade: GradeSnapshot } => Boolean(o.grade));
  if (!graded.length) return { kind: 'first' };

  const best = graded.reduce((a, b) => (b.grade.percentile > a.grade.percentile ? b : a));
  const versus = { id: best.id, label: best.label, percentile: best.grade.percentile };
  const diff = candidate.percentile - best.grade.percentile;
  if (diff >= EVEN_MARGIN) return { kind: 'replace', versus };
  if (diff > -EVEN_MARGIN) return { kind: 'even', versus };

  // Not the best at its specialty: is it the line's best at another role it's very good at?
  for (const m of rolesFor(candidate.focus)) {
    const mine = candidate.metrics[m].percentile;
    if (mine < ROLE_THRESHOLD) continue;
    const top = graded.reduce((a, b) => (b.grade.metrics[m].percentile > a.grade.metrics[m].percentile ? b : a));
    if (mine >= top.grade.metrics[m].percentile + EVEN_MARGIN) {
      return { kind: 'role', role: m, versus: { id: top.id, label: top.label, percentile: top.grade.metrics[m].percentile } };
    }
  }

  // Is it the line's best at boosting the team? It must beat every other booster clearly (more
  // boosters, or the same number and a grade EVEN_MARGIN higher); `versus` is the one it beats.
  const boosts = candidate.teamBoosts?.length ?? 0;
  if (boosts) {
    const rivals = graded.filter((o) => o.teamBoosts?.length);
    const top = rivals.reduce<(typeof rivals)[number] | null>(
      (a, b) => (!a || boostsMore({ boosts: b.teamBoosts!.length, percentile: b.grade.percentile }, { boosts: a.teamBoosts!.length, percentile: a.grade.percentile }, 1e-9) ? b : a),
      null,
    );
    if (!top || boostsMore({ boosts, percentile: candidate.percentile }, { boosts: top.teamBoosts!.length, percentile: top.grade.percentile }, EVEN_MARGIN)) {
      return { kind: 'role', role: 'team', versus: top ? { id: top.id, label: top.label, percentile: top.grade.percentile } : undefined };
    }
  }
  return { kind: 'release', versus };
}

/** For the Den: the line's best (crown), and the best at each other role worth a second keeper. */
export function lineHonours(entries: Comparable[]): { crown?: string; roles: Map<string, Role[]> } {
  const graded = entries.filter((o): o is Comparable & { grade: GradeSnapshot } => Boolean(o.grade));
  const roles = new Map<string, Role[]>();
  if (!graded.length) return { roles };
  const crown = graded.reduce((a, b) => (b.grade.percentile > a.grade.percentile ? b : a)).id;
  const metrics: Metric[] = ['berry', 'ingredient', 'skill'];
  for (const m of metrics) {
    const candidates = graded.filter((e) => rolesFor(e.grade.focus).includes(m));
    if (!candidates.length) continue;
    const top = candidates.reduce((a, b) => (b.grade.metrics[m].percentile > a.grade.metrics[m].percentile ? b : a));
    if (top.id === crown || top.grade.metrics[m].percentile < ROLE_THRESHOLD) continue;
    if (top.grade.focus.length === 1 && top.grade.focus[0] === m) continue; // its own specialty: the crown covers it
    roles.set(top.id, [...(roles.get(top.id) ?? []), m]);
  }
  // The best at boosting the team, unless the crown already is.
  const boosters = graded.filter((e) => e.teamBoosts?.length);
  if (boosters.length) {
    const top = boosters.reduce((a, b) =>
      boostsMore({ boosts: b.teamBoosts!.length, percentile: b.grade.percentile }, { boosts: a.teamBoosts!.length, percentile: a.grade.percentile }, 1e-9) ? b : a,
    );
    if (top.id !== crown) roles.set(top.id, [...(roles.get(top.id) ?? []), 'team']);
  }
  return { crown, roles };
}
