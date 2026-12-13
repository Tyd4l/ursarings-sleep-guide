// The Den: the Pokémon you keep, saved in the data file. Each entry keeps a snapshot of its grade;
// when the grading inputs change (game data, sleep schedule, grading level), stale grades are
// recomputed in the background worker, one at a time.
import { defineStore } from 'pinia';
import { computed, reactive, watch } from 'vue';
import { DATA_SOURCE, type Pokemon } from '@/data/game';
import { lineRoot } from '@/data/lines';
import { ingredientNamesOf } from '@/data/migrate';
import { getSpecies, RATING_VERSION, snapshotOf, type GradeSnapshot, type PokemonBuild } from '@/engine';
import { backgroundGrading, Cancelled } from '@/engine/client';
import { isValidBuild } from '@/engine/validate';
import { useAppData } from './appData';
import { useSettings } from './settings';

export interface DenEntry {
  id: string;
  build: PokemonBuild;
  /** The build's ingredients by name, so a reordered option list can be matched back (data/migrate.ts). */
  ingredientNames?: (string | null)[];
  nickname?: string;
  notes?: string;
  addedAt: string;
  updatedAt: string;
  grade?: GradeSnapshot;
}

function isDenEntry(e: unknown): e is DenEntry {
  if (!e || typeof e !== 'object') return false;
  const x = e as Partial<DenEntry>;
  return typeof x.id === 'string' && isValidBuild(x.build);
}

export interface DenLine {
  root: Pokemon;
  entries: DenEntry[];
}

export const entryLabel = (e: DenEntry) => e.nickname?.trim() || `${getSpecies(e.build.species).displayName} Lv. ${e.build.level}`;

export const useDen = defineStore('den', () => {
  const appData = useAppData();
  const settings = useSettings();

  /** Entries the app can read (anything malformed in an imported file is left alone, not shown). */
  const entries = computed<DenEntry[]>(() => appData.doc.den.filter(isDenEntry));
  const unreadable = computed(() => appData.doc.den.length - entries.value.length);

  /** What a grade depends on: if this changes, grades are recomputed. */
  const gradeKey = computed(
    () => `${RATING_VERSION}|${DATA_SOURCE.commit}|Lv${settings.gradeLevel}|${settings.sleep.bedtime}-${settings.sleep.wakeup}`,
  );
  const gradeOptions = computed(() => ({ targetLevel: settings.gradeLevel, context: settings.context }));
  /** The Den keeps only the grade, so its background re-grading skips Eureka Seed advice. */
  const backgroundOptions = computed(() => ({ ...gradeOptions.value, seedAdvice: false }));

  const find = (id: string) => appData.doc.den.find((e) => isDenEntry(e) && e.id === id) as DenEntry | undefined;
  const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

  function add(build: PokemonBuild, extras: { nickname?: string; notes?: string } = {}, grade?: GradeSnapshot): string {
    const now = new Date().toISOString();
    const entry: DenEntry = {
      id: crypto.randomUUID(),
      build: clone(build),
      ingredientNames: ingredientNamesOf(build),
      ...extras,
      addedAt: now,
      updatedAt: now,
    };
    if (grade) entry.grade = clone(grade);
    appData.doc.den.push(entry);
    return entry.id;
  }

  function update(id: string, patch: Partial<Omit<DenEntry, 'id' | 'addedAt' | 'updatedAt'>>) {
    const entry = find(id);
    if (!entry) return;
    Object.assign(entry, clone(patch), { updatedAt: new Date().toISOString() });
    if (patch.build) entry.ingredientNames = ingredientNamesOf(patch.build);
  }

  function remove(id: string) {
    const i = appData.doc.den.findIndex((e) => isDenEntry(e) && e.id === id);
    if (i >= 0) appData.doc.den.splice(i, 1);
  }

  /** Entries grouped by evolution line, lines in Pokédex order, best first within a line. */
  const lines = computed<DenLine[]>(() => {
    const byRoot = new Map<string, DenLine>();
    for (const e of entries.value) {
      const root = lineRoot(e.build.species) ?? getSpecies(e.build.species);
      const line = byRoot.get(root.name) ?? { root, entries: [] };
      line.entries.push(e);
      byRoot.set(root.name, line);
    }
    for (const line of byRoot.values()) line.entries.sort((a, b) => (b.grade?.percentile ?? -1) - (a.grade?.percentile ?? -1));
    return [...byRoot.values()].sort((a, b) => a.root.pokedexNumber - b.root.pokedexNumber);
  });

  const lineOf = (species: string) => {
    const root = lineRoot(species)?.name ?? species;
    return lines.value.find((l) => l.root.name === root);
  };

  // ---- background re-grading: one pass at a time; anything that changes meanwhile makes it go again.
  const regrading = reactive(new Set<string>());
  let running = false;
  let again = false;

  async function regradeStale() {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        const key = gradeKey.value;
        const options = backgroundOptions.value;
        for (const e of [...entries.value]) {
          if (key !== gradeKey.value) break; // settings changed mid-pass: start over with the new ones
          if (e.grade?.key === key) continue;
          regrading.add(e.id);
          try {
            const appraisal = await backgroundGrading.run(e.build, options);
            const current = find(e.id);
            if (current && key === gradeKey.value && JSON.stringify(current.build) === JSON.stringify(e.build)) {
              current.grade = snapshotOf(appraisal.rating, key); // a re-grade isn't an edit: updatedAt stays
            }
          } catch (err) {
            if (!(err instanceof Cancelled)) console.warn(`Couldn't grade ${e.id}:`, err);
          } finally {
            regrading.delete(e.id);
          }
        }
      } while (again); // set when entries or settings changed during the pass
    } finally {
      running = false;
    }
  }

  // New entries, edited builds and changed settings: grades follow. (Grades themselves aren't watched.)
  watch(
    () => `${gradeKey.value}#${entries.value.map((e) => `${e.id}=${JSON.stringify(e.build)}`).join(',')}`,
    () => void regradeStale(),
    { immediate: true },
  );

  return { entries, unreadable, lines, lineOf, gradeKey, gradeOptions, regrading, add, update, remove, find };
});
