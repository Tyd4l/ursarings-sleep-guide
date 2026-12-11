// Keep, replace or release: how a catch compares with the Pokémon of its line already in the Den.
// Grades are percentiles within each species, so they measure the quality of the roll and can be
// compared across a line's stages (a great Stufful rolls into a great Bewear).
import type { GradeSnapshot } from './appraisal';
import type { Metric } from './types';

export type VerdictKind = 'first' | 'replace' | 'even' | 'role' | 'release';

export interface Verdict {
  kind: VerdictKind;
  /** The Den entry it was compared with (the line's best, or the best at the role). */
  versus?: { id: string; label: string; percentile: number };
  role?: Metric;
}

export interface Comparable {
  id: string;
  label: string;
  grade?: GradeSnapshot;
}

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

export function verdictFor(candidate: Pick<GradeSnapshot, 'percentile' | 'metrics' | 'focus'>, others: Comparable[]): Verdict {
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
  return { kind: 'release', versus };
}

/** For the Den: the line's best (crown), and the best at each other role worth a second keeper. */
export function lineHonours(entries: Comparable[]): { crown?: string; roles: Map<string, Metric[]> } {
  const graded = entries.filter((o): o is Comparable & { grade: GradeSnapshot } => Boolean(o.grade));
  const roles = new Map<string, Metric[]>();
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
  return { crown, roles };
}
