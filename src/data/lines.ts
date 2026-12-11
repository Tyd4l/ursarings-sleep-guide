// Evolution lines: every species belongs to the line of its first stage.
import { SPECIES, type Pokemon } from './game';

const byName = new Map(SPECIES.map((p) => [p.name, p]));

/** The first stage of a species' line (itself if it doesn't evolve from anything). */
export function lineRoot(name: string): Pokemon | undefined {
  let p = byName.get(name);
  const seen = new Set<string>();
  while (p?.evolvesFrom && byName.has(p.evolvesFrom) && !seen.has(p.name)) {
    seen.add(p.name);
    p = byName.get(p.evolvesFrom);
  }
  return p;
}

/** Every species in a line, stage by stage (branches side by side). */
export function lineStages(rootName: string): Pokemon[][] {
  const root = byName.get(rootName);
  const out: Pokemon[][] = [];
  let stage = root ? [root] : [];
  while (stage.length) {
    out.push(stage);
    stage = stage.flatMap((p) => p.evolvesInto.map((n) => byName.get(n)).filter((x): x is Pokemon => Boolean(x)));
  }
  return out;
}

export const speciesByName = (name: string) => byName.get(name);
