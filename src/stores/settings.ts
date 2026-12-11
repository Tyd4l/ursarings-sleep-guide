import { defineStore } from 'pinia';
import { ref, watchEffect } from 'vue';
import type { BearKey } from '@/data/assets';

export type ThemeKey = 'bewear' | 'ursaking' | 'beartic' | 'pangoro' | 'urshifu' | 'snorlax';

export const THEMES: readonly { key: ThemeKey; name: string; mood: string; host: BearKey }[] = [
  { key: 'bewear', name: 'Bewear', mood: 'pink & black', host: 'bewear' },
  { key: 'ursaking', name: 'Ursaking', mood: 'amber & moonlight', host: 'ursaluna' },
  { key: 'beartic', name: 'Beartic', mood: 'frost', host: 'beartic' },
  { key: 'pangoro', name: 'Pangoro', mood: 'ink & bamboo', host: 'pangoro' },
  { key: 'urshifu', name: 'Urshifu', mood: 'stone, Rapid & Single Strike', host: 'urshifu-rapid-strike' },
  { key: 'snorlax', name: 'Snorlax', mood: 'teal & cream', host: 'snorlax' },
];

const STORAGE_KEY = 'usg.settings.v1';

export const useSettings = defineStore('settings', () => {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as { theme?: ThemeKey };
    } catch {
      return {};
    }
  })();
  const theme = ref<ThemeKey>(THEMES.some((t) => t.key === saved.theme) ? saved.theme! : 'bewear');

  watchEffect(() => {
    document.documentElement.dataset.theme = theme.value;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ theme: theme.value }));
  });

  return { theme };
});
