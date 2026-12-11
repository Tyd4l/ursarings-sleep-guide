import { defineStore } from 'pinia';
import { computed, nextTick, watch } from 'vue';
import type { BearKey } from '@/data/assets';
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

export const useSettings = defineStore('settings', () => {
  const appData = useAppData();

  const theme = computed<ThemeKey>({
    get: () => (isTheme(appData.doc.settings.theme) ? appData.doc.settings.theme : 'bewear'),
    set: (t) => {
      appData.doc.settings.theme = t;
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

  return { theme };
});
