// The Weekly Team screen: the week's choices (saved in the data file) and the team planned for it.
// Whenever the week, your sleep, the Den or a lock changes, the team is planned again in the
// background (latest wins). Swapping a member by hand shows that team without replanning.
import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { BERRIES } from '@/data/game';
import { Cancelled, teamPlanning } from '@/engine/client';
import type { TeamPlan, TeamReport } from '@/engine/planner';
import { DEFAULT_WEEK, type Dish, type TeamCandidate, type WeekSettings } from '@/engine/team';
import {
  CBEX_MAIN_FREQUENCY_BUFF,
  CBEX_MAIN_INV_BUFF,
  CBEX_OFF_FREQUENCY_NERF,
  EXPERT_MODE_MAIN_SKILL_LEVEL_BONUS,
  EXPERT_ISLANDS,
  GGEX_MAIN_FREQUENCY_BUFF,
  GGEX_OFF_FREQUENCY_NERF,
  ISLANDS,
  type ExpertRandomBonusType,
  type IslandShortName,
} from 'sleepapi-common';
import { useAppData } from './appData';
import { useDen } from './den';
import { useSettings } from './settings';

export type ExpertShortName = 'GGEX' | 'CBEX';
export interface ExpertPicks {
  main: string | null;
  subs: string[];
  bonus: ExpertRandomBonusType;
}

/** Every island Snorlax can sleep on, Expert ones last. */
export const AREAS = [
  ...ISLANDS.map((i) => ({ shortName: i.shortName as IslandShortName, name: i.name, expert: false, scene: i.shortName, berries: i.berries })),
  ...EXPERT_ISLANDS.map((i) => ({ shortName: i.shortName as IslandShortName, name: i.name, expert: true, scene: i.base.shortName, berries: [] })),
];
export const DISHES: { key: Dish; label: string }[] = [
  { key: 'curry', label: 'Curry & stew' },
  { key: 'salad', label: 'Salad' },
  { key: 'dessert', label: 'Dessert & drink' },
];
export const EXPERT_BONUSES: { key: ExpertRandomBonusType; label: string; help: string }[] = [
  { key: 'berry', label: 'Berries', help: 'Favourite berries are worth 2.4× instead of 2×' },
  { key: 'ingredient', label: 'Ingredients', help: 'Favourite-berry Pokémon find more ingredients' },
  { key: 'skill', label: 'Skills', help: 'Favourite-berry Pokémon trigger their skill 25% more often' },
];
/** Each Expert island's own rules, from Neroli's Lab's constants (shown on the screen). */
export const EXPERT_RULES: Record<ExpertShortName, { mainFaster: number; mainCarry: number; mainSkillLevels: number; offSlower: number }> = {
  GGEX: { mainFaster: GGEX_MAIN_FREQUENCY_BUFF, mainCarry: 0, mainSkillLevels: EXPERT_MODE_MAIN_SKILL_LEVEL_BONUS, offSlower: GGEX_OFF_FREQUENCY_NERF },
  CBEX: {
    mainFaster: CBEX_MAIN_FREQUENCY_BUFF,
    mainCarry: CBEX_MAIN_INV_BUFF,
    mainSkillLevels: EXPERT_MODE_MAIN_SKILL_LEVEL_BONUS,
    offSlower: CBEX_OFF_FREQUENCY_NERF,
  },
};
export const POT_SIZE_RANGE = [15, 200] as const;
export const RECIPE_LEVEL_RANGE = [1, 70] as const;

const BERRY_NAMES = new Set(BERRIES.map((b) => b.name));
const isBerry = (x: unknown): x is string => typeof x === 'string' && BERRY_NAMES.has(x);
const clampInt = (x: unknown, [lo, hi]: readonly [number, number], fallback: number) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : fallback;
const ids = (x: unknown) => (Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : []);

export const useWeek = defineStore('week', () => {
  const appData = useAppData();
  const settings = useSettings();
  const den = useDen();

  const saved = () => (appData.doc.settings.week ??= {});
  const read = (key: string) => appData.doc.settings.week?.[key];
  const write = (key: string, value: unknown) => {
    saved()[key] = value;
  };

  const island = computed<IslandShortName>({
    get: () => {
      const i = read('island');
      return AREAS.some((a) => a.shortName === i) ? (i as IslandShortName) : DEFAULT_WEEK.island;
    },
    set: (i) => write('island', i),
  });
  const area = computed(() => AREAS.find((a) => a.shortName === island.value)!);

  /** Greengrass Isle's three favourites, chosen each week. */
  const greengrass = computed<string[]>({
    get: () => ids(read('greengrass')).filter(isBerry).slice(0, 3),
    set: (b) => write('greengrass', b.slice(0, 3)),
  });

  function expertOf(key: ExpertShortName): ExpertPicks {
    const raw = (read('expert') as Record<string, Partial<ExpertPicks>> | undefined)?.[key] ?? {};
    const main = isBerry(raw.main) ? raw.main : null;
    return {
      main,
      subs: ids(raw.subs).filter((b) => isBerry(b) && b !== main).slice(0, 2),
      bonus: EXPERT_BONUSES.some((b) => b.key === raw.bonus) ? raw.bonus! : 'berry',
    };
  }
  function setExpert(key: ExpertShortName, picks: ExpertPicks) {
    const all = ((read('expert') as Record<string, ExpertPicks> | undefined) ?? {}) as Record<string, ExpertPicks>;
    write('expert', { ...all, [key]: { ...picks, subs: [...picks.subs] } });
  }
  const expert = computed(() => (area.value.expert ? expertOf(island.value as ExpertShortName) : null));

  const dish = computed<Dish>({
    get: () => (DISHES.some((d) => d.key === read('dish')) ? (read('dish') as Dish) : DEFAULT_WEEK.dish),
    set: (d) => write('dish', d),
  });
  const potSize = computed<number>({
    get: () => clampInt(read('potSize'), POT_SIZE_RANGE, DEFAULT_WEEK.potSize),
    set: (n) => write('potSize', clampInt(n, POT_SIZE_RANGE, DEFAULT_WEEK.potSize)),
  });
  const recipeLevel = computed<number>({
    get: () => clampInt(read('recipeLevel'), RECIPE_LEVEL_RANGE, DEFAULT_WEEK.recipeLevel),
    set: (n) => write('recipeLevel', clampInt(n, RECIPE_LEVEL_RANGE, DEFAULT_WEEK.recipeLevel)),
  });

  /** Den entries kept in the team, and ones left out this week (only those still in the Den). */
  const locked = computed<string[]>({
    get: () => ids(read('locked')).filter((id) => den.find(id)),
    set: (l) => write('locked', [...l]),
  });
  const excluded = computed<string[]>({
    get: () => ids(read('excluded')).filter((id) => den.find(id)),
    set: (l) => write('excluded', [...l]),
  });
  function toggleLock(id: string) {
    locked.value = locked.value.includes(id) ? locked.value.filter((x) => x !== id) : [...locked.value, id].slice(-5);
    excluded.value = excluded.value.filter((x) => x !== id);
  }
  function toggleExclude(id: string) {
    excluded.value = excluded.value.includes(id) ? excluded.value.filter((x) => x !== id) : [...excluded.value, id];
    locked.value = locked.value.filter((x) => x !== id);
  }

  /** What's still needed before a team can be planned. */
  const missing = computed<string | null>(() => {
    if (!den.entries.length) return 'Save some Pokémon to the Den first: the team is picked from there.';
    if (island.value === 'greengrass' && greengrass.value.length < 3) return "Pick this week's three favourite berries.";
    if (expert.value && (!expert.value.main || expert.value.subs.length < 2)) return "Pick this week's main favourite and two sub-favourites.";
    return null;
  });

  const weekSettings = computed<WeekSettings | null>(() => {
    if (missing.value) return null;
    const base = { island: island.value, dish: dish.value, potSize: potSize.value, recipeLevel: recipeLevel.value, areaBonus: 0 };
    if (expert.value) return { ...base, favorites: [], expert: { main: expert.value.main!, subs: expert.value.subs, bonus: expert.value.bonus } };
    return { ...base, favorites: island.value === 'greengrass' ? greengrass.value : area.value.berries.map((b) => b.name) };
  });

  const candidates = computed<TeamCandidate[]>(() => den.entries.map((e) => ({ id: e.id, build: e.build })));

  // ---- planning
  const status = ref<'idle' | 'planning' | 'done' | 'error'>('idle');
  const progress = ref(0);
  const plan = ref<TeamPlan | null>(null);
  const error = ref<string | null>(null);
  /** A team changed by hand (a swap), shown instead of the plan until you go back to it. */
  const custom = ref<TeamReport | null>(null);
  const customStatus = ref<'idle' | 'working'>('idle');
  let timer: ReturnType<typeof setTimeout> | undefined;

  const planKey = computed(() =>
    JSON.stringify([weekSettings.value, settings.context, candidates.value, locked.value, excluded.value]),
  );

  watch(
    planKey,
    () => {
      clearTimeout(timer);
      custom.value = null;
      const week = weekSettings.value;
      if (!week) {
        status.value = 'idle';
        plan.value = null;
        return;
      }
      status.value = 'planning';
      progress.value = 0;
      timer = setTimeout(async () => {
        try {
          plan.value = await teamPlanning.plan(
            candidates.value,
            week,
            { context: settings.context, locked: locked.value, excluded: excluded.value },
            (share) => (progress.value = share),
          );
          status.value = 'done';
          error.value = null;
        } catch (e) {
          if (e instanceof Cancelled) return;
          status.value = 'error';
          error.value = e instanceof Error ? e.message : String(e);
        }
      }, 400);
    },
    { immediate: true },
  );

  /** Puts `inId` in place of `outId` and shows how that team does. */
  async function swap(outId: string, inId: string) {
    const week = weekSettings.value;
    const current = custom.value ?? plan.value;
    if (!week || !current) return;
    const team = current.ids.map((id) => (id === outId ? inId : id));
    customStatus.value = 'working';
    try {
      const pick = (id: string) => candidates.value.find((c) => c.id === id)!;
      custom.value = await teamPlanning.report(team.map(pick), week, settings.context);
    } catch (e) {
      if (!(e instanceof Cancelled)) error.value = e instanceof Error ? e.message : String(e);
    } finally {
      customStatus.value = 'idle';
    }
  }
  function backToPlan() {
    custom.value = null;
  }

  return {
    island, area, greengrass, expert, expertOf, setExpert, dish, potSize, recipeLevel, locked, excluded,
    toggleLock, toggleExclude, missing, weekSettings, status, progress, plan, error, custom, customStatus, swap, backToPlan,
  };
});
