<script setup lang="ts">
const tabs = [
  // Appraise: a magnifying glass over a star
  { to: '/appraise', label: 'Appraise', icon: 'M10.5 3a7.5 7.5 0 0 1 6 12l4.3 4.3-1.5 1.5-4.3-4.3A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Zm0 1.8 1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.2-2.3 1.2.4-2.6-1.9-1.8 2.6-.4 1.2-2.4Z' },
  // Den: a cave
  { to: '/den', label: 'The Den', icon: 'M12 4c-5 0-9 4.3-9 9.6V20h6v-4.5a3 3 0 0 1 6 0V20h6v-6.4C21 8.3 17 4 12 4Z' },
  // Team: three heads
  { to: '/team', label: 'Weekly Team', icon: 'M12 5.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm-6.5 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Zm13 0a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM12 13c3.3 0 6 1.6 6 3.6V19H6v-2.4C6 14.6 8.7 13 12 13Zm-7.6.6c-.6.8-.9 1.7-.9 2.7V19H1v-2.2c0-1.6 1.5-2.9 3.4-3.2Zm15.2 0c1.9.3 3.4 1.6 3.4 3.2V19h-2.5v-2.7c0-1-.3-1.9-.9-2.7Z' },
  // Dex: an open book
  { to: '/dex', label: 'Dex', icon: 'M3 5.5C5 4.5 8.5 4.3 11 6v13c-2.5-1.6-6-1.4-8-.4V5.5Zm18 0v13.1c-2-1-5.5-1.2-8 .4V6c2.5-1.7 6-1.5 8-.5Z' },
];
const gear =
  'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.47.47 0 0 0-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.47.47 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.48.48 0 0 0-.12-.61l-2.01-1.58ZM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2Z';
</script>

<template>
  <nav class="side" aria-label="Main">
    <RouterLink v-for="tab in tabs" :key="tab.to" :to="tab.to" class="item">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" :d="tab.icon" /></svg>
      <span>{{ tab.label }}</span>
    </RouterLink>
    <span class="spacer" />
    <RouterLink to="/settings" class="item">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" :d="gear" /></svg>
      <span>Settings</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.side {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px 12px;
  background: var(--surface);
  border-right: 1px solid var(--line);
}
.item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 14px;
  color: var(--muted);
  text-decoration: none;
  font-size: 15px;
  font-weight: 700;
}
.item:hover {
  background: var(--surface-2);
  color: var(--text);
}
.item.router-link-active {
  color: var(--accent-ink);
  background: var(--accent);
}
.spacer {
  flex: 1;
}
</style>
