<script setup lang="ts">
import HostBanner from '@/components/HostBanner.vue';
import { bearUrl, sleepArtUrl } from '@/data/assets';
</script>

<template>
  <div class="stack">
    <HostBanner :src="bearUrl('ursaring')" alt="Ursaring">
      <h2>The Den</h2>
      <p>Your keepers, grouped by evolution line, with a crown on the best of each.</p>
    </HostBanner>

    <section class="card empty">
      <img class="sticker" :src="sleepArtUrl('stufful', 'atop-belly-sleep')" alt="Stufful asleep on Snorlax's belly" />
      <h3>Your den is empty</h3>
      <p class="muted">Catches you keep from Appraise will rest here, starting in step 2.</p>
    </section>
  </div>
</template>

<style scoped>
.stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
}
.empty {
  display: grid;
  justify-items: center;
  text-align: center;
  padding: 24px 18px 28px;
}
.empty img {
  width: min(260px, 70vw);
  height: auto;
  margin-bottom: 12px;
}
.empty h3 {
  font-size: 18px;
}
.empty p {
  margin: 6px 0 0;
  font-size: 14px;
}
</style>
