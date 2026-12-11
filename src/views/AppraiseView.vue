<script setup lang="ts">
import HostBanner from '@/components/HostBanner.vue';
import MoonGrade from '@/components/MoonGrade.vue';
import { bearUrl } from '@/data/assets';
import { GRADES } from '@/data/grades';
</script>

<template>
  <div class="layout">
    <HostBanner :src="bearUrl('pangoro')" alt="Pangoro">
      <h2>Show me the new recruit.</h2>
      <p>
        Appraising a fresh catch arrives in step 2: enter what the game shows on its summary screen, and Pangoro sizes it up against
        every way it could have rolled, then against the best of its line in your Den.
      </p>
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
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}
.grades {
  padding: 20px;
}
.grades h3 {
  font-size: 17px;
}
.grades > p {
  margin: 4px 0 14px;
  font-size: 14px;
}
ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 12px;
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
