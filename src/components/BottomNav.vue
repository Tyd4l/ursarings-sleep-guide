<script setup lang="ts">
const tabs = [
  // Appraise: a magnifying glass over a star
  { to: '/appraise', label: 'Appraise', icon: 'M10.5 3a7.5 7.5 0 0 1 6 12l4.3 4.3-1.5 1.5-4.3-4.3A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Zm0 1.8 1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.2-2.3 1.2.4-2.6-1.9-1.8 2.6-.4 1.2-2.4Z' },
  // Den: a cave
  { to: '/den', label: 'Den', icon: 'M12 4c-5 0-9 4.3-9 9.6V20h6v-4.5a3 3 0 0 1 6 0V20h6v-6.4C21 8.3 17 4 12 4Z' },
  // Team: three heads
  { to: '/team', label: 'Team', icon: 'M12 5.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm-6.5 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Zm13 0a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM12 13c3.3 0 6 1.6 6 3.6V19H6v-2.4C6 14.6 8.7 13 12 13Zm-7.6.6c-.6.8-.9 1.7-.9 2.7V19H1v-2.2c0-1.6 1.5-2.9 3.4-3.2Zm15.2 0c1.9.3 3.4 1.6 3.4 3.2V19h-2.5v-2.7c0-1-.3-1.9-.9-2.7Z' },
  // Dex: an open book
  { to: '/dex', label: 'Dex', icon: 'M3 5.5C5 4.5 8.5 4.3 11 6v13c-2.5-1.6-6-1.4-8-.4V5.5Zm18 0v13.1c-2-1-5.5-1.2-8 .4V6c2.5-1.7 6-1.5 8-.5Z' },
];
</script>

<template>
  <nav class="bottom" aria-label="Main">
    <RouterLink v-for="tab in tabs" :key="tab.to" :to="tab.to" class="tab">
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" :d="tab.icon" /></svg>
      <span>{{ tab.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.bottom {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  padding: 6px 8px calc(6px + env(safe-area-inset-bottom));
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  backdrop-filter: blur(12px);
  border-top: 1px solid var(--line);
}
.tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 6px 0 4px;
  border-radius: 16px;
  color: var(--muted);
  text-decoration: none;
  font-size: 12px;
  font-weight: 700;
}
.tab.router-link-active {
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 14%, transparent);
}
</style>
