// A full appraisal (grade + what explains it), and the compact grade a Den entry keeps.
import { seedAdvice, type SeedAdvice } from './eureka';
import { explain, type Factor } from './explain';
import { getSpecies, isEureka } from './production';
import { rateWith, ratingBasis, type Rating, type RatingOptions } from './rating';
import type { Metric, PokemonBuild } from './types';

/** Bump when the grading itself changes, so saved grades are recomputed. */
export const RATING_VERSION = 3;

export interface Appraisal {
  rating: Rating;
  factors: Factor[];
  /** Eureka Seed species only: where the next seed is best spent. */
  seeds?: SeedAdvice;
}

export interface AppraiseOptions extends RatingOptions {
  /** Work out Eureka Seed advice (default true; the Den's background re-grading skips it). */
  seedAdvice?: boolean;
}

export function appraise(build: PokemonBuild, options: AppraiseOptions = {}): Appraisal {
  const basis = ratingBasis(build, options);
  const wantSeeds = options.seedAdvice !== false && isEureka(getSpecies(build.species));
  return {
    rating: rateWith(basis, build),
    factors: explain(build, { targetLevel: options.targetLevel, context: options.context }),
    seeds: wantSeeds ? seedAdvice(build, basis) : undefined,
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
