<script setup lang="ts">
import HostBanner from '@/components/HostBanner.vue';
import MoonGrade from '@/components/MoonGrade.vue';
import { bearUrl } from '@/data/assets';
import { GRADES } from '@/data/grades';
</script>

<template>
  <div class="stack">
    <HostBanner :src="bearUrl('pangoro')" alt="Pangoro">
      <h2>Show me the new recruit.</h2>
      <p>Appraising a fresh catch arrives in step 2. Pangoro will size it up against every way it could have rolled.</p>
    </HostBanner>

    <section class="card grades">
      <h3>How catches will be graded</h3>
      <p class="muted">The share of possible catches of the same species that yours beats.</p>
      <ul>
        <li v-for="g in GRADES" :key="g.key">
          <MoonGrade :grade="g.key" :size="36" />
          <div>
            <strong>{{ g.label }}</strong>
            <span class="muted"> · {{ g.band }}</span>
            <div class="muted small">{{ g.meaning }}</div>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
}
.grades {
  padding: 18px;
}
.grades h3 {
  font-size: 17px;
}
.grades > p {
  margin: 4px 0 12px;
  font-size: 14px;
}
ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
}
li {
  display: flex;
  align-items: center;
  gap: 12px;
}
.small {
  font-size: 13px;
}
</style>
