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
      <div>
        <h3>Your den is empty</h3>
        <p class="muted">Catches you keep from Appraise will rest here, starting in step 2. They're saved in this PC's data file, and Settings can export them to your other PCs.</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
.empty {
  display: flex;
  align-items: center;
  gap: 28px;
  padding: 28px 32px;
}
.empty img {
  width: 260px;
  height: auto;
  flex: none;
}
.empty h3 {
  font-size: 20px;
}
.empty p {
  margin: 8px 0 0;
  font-size: 15px;
  max-width: 460px;
}
</style>
