<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import SideNav from './components/SideNav.vue';
import UpdateToast from './components/UpdateToast.vue';
import { appIconUrl } from './data/assets';
import { useAppData } from './stores/appData';
import { useSettings } from './stores/settings';

useSettings(); // applies the saved theme and colours the title bar
const appData = useAppData();
const route = useRoute();
const title = computed(() => (route.meta.title as string | undefined) ?? '');
</script>

<template>
  <div class="shell">
    <header class="titlebar">
      <img :src="appIconUrl" alt="" width="26" height="26" />
      <span class="app-name">Ursaring's Sleep Guide</span>
      <span class="sep" aria-hidden="true">·</span>
      <span class="page-name">{{ title }}</span>
    </header>

    <SideNav />

    <div class="content">
      <p v-if="appData.loadError" class="alert" role="alert">
        Your data file couldn't be read ({{ appData.loadError }}). It was left untouched, and nothing will be saved until it's sorted
        out. You can import a backup from Settings.
      </p>
      <main class="page">
        <RouterView v-slot="{ Component }">
          <Transition name="fade" mode="out-in">
            <component :is="Component" />
          </Transition>
        </RouterView>
      </main>
    </div>

    <UpdateToast />
  </div>
</template>

<style scoped>
.shell {
  display: grid;
  grid-template-rows: 48px minmax(0, 1fr);
  grid-template-columns: 220px minmax(0, 1fr);
  height: 100vh;
}
.titlebar {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 16px;
  background: var(--bg);
  border-bottom: 1px solid var(--line);
  -webkit-app-region: drag;
  user-select: none;
}
/* Leave room for Windows' caption buttons, drawn over the right end of the title bar. */
:global(html.desktop) .titlebar {
  padding-right: 150px;
}
.titlebar img {
  border-radius: 8px;
}
.app-name {
  font-weight: 800;
  font-size: 14px;
}
.sep {
  color: var(--muted);
}
.page-name {
  color: var(--muted);
  font-size: 14px;
  font-weight: 700;
}
.content {
  overflow-y: auto;
  background:
    radial-gradient(90% 50% at 50% -10%, var(--bg-glow), transparent 70%),
    var(--bg);
}
.page {
  max-width: 1120px;
  margin: 0 auto;
  padding: 24px 28px 48px;
}
.alert {
  margin: 16px 28px 0;
  padding: 12px 16px;
  border-radius: 14px;
  background: color-mix(in srgb, #d8434b 22%, var(--surface));
  border: 1px solid #d8434b;
  font-size: 14px;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.12s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
