import { defineStore } from 'pinia';
import { computed, nextTick, watch } from 'vue';
import type { BearKey } from '@/data/assets';
import { DEFAULT_CONTEXT, type ProductionContext } from '@/engine/types';
import { platform } from '@/platform';
import { useAppData } from './appData';

export type ThemeKey = 'bewear' | 'ursaluna' | 'beartic' | 'pangoro' | 'urshifu' | 'snorlax';

export const THEMES: readonly { key: ThemeKey; name: string; mood: string; host: BearKey }[] = [
  { key: 'bewear', name: 'Bewear', mood: 'pink & black', host: 'bewear' },
  { key: 'ursaluna', name: 'Ursaluna', mood: 'amber & moonlight', host: 'ursaluna' },
  { key: 'beartic', name: 'Beartic', mood: 'frost', host: 'beartic' },
  { key: 'pangoro', name: 'Pangoro', mood: 'ink & bamboo', host: 'pangoro' },
  { key: 'urshifu', name: 'Urshifu', mood: 'stone, Rapid & Single Strike', host: 'urshifu-rapid-strike' },
  { key: 'snorlax', name: 'Snorlax', mood: 'teal & cream', host: 'snorlax' },
];

const isTheme = (t: unknown): t is ThemeKey => THEMES.some((x) => x.key === t);

/** 'HH:MM', 00:00–23:59. */
export const isClockTime = (t: unknown): t is string => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Minutes asleep from bedtime to wake-up (crossing midnight if needed). */
export const sleepMinutes = (bedtime: string, wakeup: string) => (minutesOf(wakeup) - minutesOf(bedtime) + 24 * 60) % (24 * 60);
/** Levels catches can be graded at. 60 unlocks all three ingredients and three subskills. */
export const GRADE_LEVELS = [30, 50, 60, 70] as const;

/** The simulator needs at least an hour of sleep, and some time awake. */
export const MIN_SLEEP_MINUTES = 60;
export const MAX_SLEEP_MINUTES = 23 * 60;

export const useSettings = defineStore('settings', () => {
  const appData = useAppData();

  const theme = computed<ThemeKey>({
    get: () => (isTheme(appData.doc.settings.theme) ? appData.doc.settings.theme : 'bewear'),
    set: (t) => {
      appData.doc.settings.theme = t;
    },
  });

  /** When you sleep: decides day and night helps, meal times and the energy sleep restores. */
  const sleep = computed<{ bedtime: string; wakeup: string }>({
    get: () => {
      const s = appData.doc.settings.sleep;
      const bedtime = isClockTime(s?.bedtime) ? s.bedtime : DEFAULT_CONTEXT.bedtime;
      const wakeup = isClockTime(s?.wakeup) ? s.wakeup : DEFAULT_CONTEXT.wakeup;
      const minutes = sleepMinutes(bedtime, wakeup);
      return minutes >= MIN_SLEEP_MINUTES && minutes <= MAX_SLEEP_MINUTES
        ? { bedtime, wakeup }
        : { bedtime: DEFAULT_CONTEXT.bedtime, wakeup: DEFAULT_CONTEXT.wakeup };
    },
    set: (s) => {
      appData.doc.settings.sleep = { ...s };
    },
  });

  /** Everything the engine needs besides the Pokémon: used by every calculation in the app. */
  const context = computed<ProductionContext>(() => ({ ...DEFAULT_CONTEXT, ...sleep.value }));

  /** The level catches are graded at (a catch above it is graded at its own level). */
  const gradeLevel = computed<number>({
    get: () => {
      const l = appData.doc.settings.gradeLevel;
      return typeof l === 'number' && (GRADE_LEVELS as readonly number[]).includes(l) ? l : 60;
    },
    set: (l) => {
      appData.doc.settings.gradeLevel = l;
    },
  });

  // Apply the theme to the page, then paint the window's title bar to match it.
  watch(
    theme,
    async (t) => {
      document.documentElement.dataset.theme = t;
      await nextTick();
      const css = getComputedStyle(document.documentElement);
      platform.setTitleBarColors({
        background: css.getPropertyValue('--bg').trim(),
        symbol: css.getPropertyValue('--text').trim(),
      });
    },
    { immediate: true },
  );

  return { theme, sleep, context, gradeLevel };
});
