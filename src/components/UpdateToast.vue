<script setup lang="ts">
// Appears bottom-right once a new version has downloaded.
import { ref } from 'vue';
import { useUpdates } from '@/stores/updates';

const updates = useUpdates();
const dismissed = ref<string | null>(null);
</script>

<template>
  <Transition name="pop">
    <aside v-if="updates.status.state === 'ready' && dismissed !== updates.status.version" class="toast card" role="status">
      <div>
        <strong>Version {{ updates.status.version }} is ready</strong>
        <p class="muted">Restart the app to finish updating. Your data stays as it is.</p>
      </div>
      <div class="actions">
        <button class="primary" @click="updates.install()">Restart now</button>
        <button @click="dismissed = updates.status.version ?? null">Later</button>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.toast {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 16px;
  max-width: 460px;
  padding: 14px 16px;
  box-shadow: 0 12px 30px rgb(0 0 0 / 0.45);
}
.toast p {
  margin: 2px 0 0;
  font-size: 13px;
}
.actions {
  display: flex;
  gap: 8px;
  flex: none;
}
button {
  border: 1px solid var(--line);
  background: var(--surface-2);
  border-radius: 12px;
  padding: 7px 12px;
  font-weight: 700;
}
button.primary {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-ink);
}
.pop-enter-active,
.pop-leave-active {
  transition:
    opacity 0.2s,
    transform 0.2s;
}
.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(10px);
}
</style>
