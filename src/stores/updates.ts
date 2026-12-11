import { defineStore } from 'pinia';
import { ref } from 'vue';
import { platform, type UpdateStatus } from '@/platform';

export const useUpdates = defineStore('updates', () => {
  const status = ref<UpdateStatus>({ state: 'idle' });
  platform.updateStatus().then((s) => (status.value = s));
  platform.onUpdateStatus((s) => (status.value = s));

  return {
    status,
    check: () => platform.checkForUpdates(),
    install: () => platform.installUpdate(),
  };
});
