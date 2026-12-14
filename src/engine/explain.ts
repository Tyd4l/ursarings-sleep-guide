// What lifts a catch and what holds it back: each trait is taken away in turn (nature made
// neutral, one subskill removed) and the change in the catch's graded output is measured.
import { nature as natures, subskill as subskills } from 'sleepapi-common';
import { getNature, getSpecies, project, skillLevelAt, skillLevelBonus, unlockedSubskillSlots } from './production';
import { focusFor } from './rating';
import { DEFAULT_CONTEXT, metricValue, type Metric, type PokemonBuild, type Production, type ProductionContext } from './types';

export interface Factor {
  kind: 'nature' | 'subskill';
  /** Nature or subskill name. */
  name: string;
  /** Relative change in graded output this trait causes, e.g. +0.12 for +12%. */
  effect: number;
}

/** Subskills that never touch production: safe placeholders when taking one subskill away. */
const NO_EFFECT = [subskills.SLEEP_EXP_BONUS.name, subskills.RESEARCH_EXP_BONUS.name, subskills.DREAM_SHARD_BONUS.name];

const NEUTRAL = natures.NATURES.find((n) => n.positiveModifier === 'neutral')!.name;

/** Effects smaller than this aren't shown. */
export const MIN_EFFECT = 0.01;

function score(p: Production, focus: Metric[], base: Production) {
  // Average relative output over the graded metrics (one for most species, three for "all").
  return focus.reduce((s, m) => s + metricValue(p, m) / Math.max(1e-9, metricValue(base, m)), 0) / focus.length;
}

export function explain(
  build: PokemonBuild,
  options: { targetLevel?: number; context?: ProductionContext } = {},
): Factor[] {
  const context = options.context ?? DEFAULT_CONTEXT;
  const targetLevel = Math.max(build.level, options.targetLevel ?? 60);
  // Every variant runs the same long, seeded day as the catch, so they differ only by the trait.
  const sim = { context, quality: 'full' as const };
  const focus = focusFor(getSpecies(build.species).specialty);
  const base = project(build, targetLevel, sim);
  const baseSkill = skillLevelAt(build, 1);
  // A variant keeps the same base skill level, plus whatever Skill Level Up it still has.
  const variant = (changes: Partial<PokemonBuild>): PokemonBuild => {
    const next = { ...build, ...changes };
    return { ...next, skillLevel: baseSkill + skillLevelBonus(next.subskills, build.level) };
  };
  // How much more the catch makes with the trait than without it: base ÷ without − 1.
  const effectOf = (withoutTrait: PokemonBuild) => 1 / Math.max(1e-9, score(project(withoutTrait, targetLevel, sim), focus, base)) - 1;

  const factors: Factor[] = [];
  if (getNature(build.nature).positiveModifier !== 'neutral') {
    factors.push({ kind: 'nature', name: build.nature, effect: effectOf(variant({ nature: NEUTRAL })) });
  }
  const slots = unlockedSubskillSlots(targetLevel);
  build.subskills.slice(0, slots).forEach((name, i) => {
    if (NO_EFFECT.includes(name)) return;
    const placeholder = NO_EFFECT.find((x) => !build.subskills.includes(x));
    const list = [...build.subskills];
    if (placeholder) list[i] = placeholder;
    else list.splice(i, 1); // all three placeholders already taken: rare enough to accept the shift
    factors.push({ kind: 'subskill', name, effect: effectOf(variant({ subskills: list })) });
  });

  // Under 1% is within the simulator's own day-to-day luck: not worth showing.
  return factors.filter((f) => Math.abs(f.effect) >= MIN_EFFECT).sort((a, b) => b.effect - a.effect);
}
