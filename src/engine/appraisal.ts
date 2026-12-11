// A full appraisal (grade + what explains it), and the compact grade a Den entry keeps.
import { explain, type Factor } from './explain';
import { rate, type Rating, type RatingOptions } from './rating';
import type { Metric, PokemonBuild } from './types';

/** Bump when the grading itself changes, so saved grades are recomputed. */
export const RATING_VERSION = 2;

export interface Appraisal {
  rating: Rating;
  factors: Factor[];
}

export function appraise(build: PokemonBuild, options: RatingOptions = {}): Appraisal {
  return {
    rating: rate(build, options),
    factors: explain(build, { targetLevel: options.targetLevel, context: options.context }),
  };
}

/** What a Den entry stores of its grade. `key` says what it was computed with. */
export interface GradeSnapshot {
  key: string;
  targetLevel: number;
  percentile: number;
  grade: Rating['grade'];
  focus: Metric[];
  metrics: Record<Metric, { value: number; percentile: number }>;
}

export function snapshotOf(rating: Rating, key: string): GradeSnapshot {
  const m = rating.metrics;
  return {
    key,
    targetLevel: rating.targetLevel,
    percentile: rating.percentile,
    grade: rating.grade,
    focus: rating.focus,
    metrics: {
      berry: { value: m.berry.value, percentile: m.berry.percentile },
      ingredient: { value: m.ingredient.value, percentile: m.ingredient.percentile },
      skill: { value: m.skill.value, percentile: m.skill.percentile },
    },
  };
}
