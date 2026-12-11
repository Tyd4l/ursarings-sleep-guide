<script setup lang="ts">
import { computed, ref } from 'vue';
import HostBanner from '@/components/HostBanner.vue';
import { bearUrl, berryIconUrl, snorlaxSceneUrl } from '@/data/assets';
import { BASE_ISLANDS, berryLabel } from '@/data/game';

const selected = ref(BASE_ISLANDS[0]?.shortName ?? 'greengrass');
const island = computed(() => BASE_ISLANDS.find((i) => i.shortName === selected.value));
const scene = computed(() => snorlaxSceneUrl(selected.value));
/** Greengrass Isle has no fixed favorites (empty list): three are drawn each week. */
const weeklyRandom = computed(() => !island.value?.berries.length);
</script>

<template>
  <div class="stack">
    <HostBanner :src="bearUrl('urshifu-single-strike')" alt="Urshifu">
      <h2>This week's squad</h2>
      <p>Pick the island, Snorlax's favorite berries and the dish type: team suggestions arrive in step 3.</p>
    </HostBanner>

    <section class="card snorlax">
      <div class="islands" role="tablist" aria-label="Island">
        <button
          v-for="i in BASE_ISLANDS"
          :key="i.shortName"
          role="tab"
          :aria-selected="i.shortName === selected"
          :class="{ on: i.shortName === selected }"
          @click="selected = i.shortName"
        >
          {{ i.name }}
        </button>
      </div>

      <img v-if="scene" class="scene" :src="scene" :alt="`Snorlax on ${island?.name}`" />
      <img v-else class="scene sticker fallback" :src="bearUrl('snorlax')" alt="Snorlax" />

      <h3>Favorite berries</h3>
      <p v-if="weeklyRandom" class="muted">Snorlax picks three new favorites every week here. You'll choose them in step 3.</p>
      <ul v-else class="berries">
        <li v-for="b in island?.berries" :key="b.name">
          <img :src="berryIconUrl(b.name)" :alt="''" width="40" height="40" />
          <span>{{ berryLabel(b) }}</span>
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
.snorlax {
  padding: 14px 14px 18px;
}
.islands {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 6px;
  scrollbar-width: none;
}
.islands button {
  flex: none;
  border: 1px solid var(--line);
  background: var(--surface-2);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 13px;
  font-weight: 700;
  color: var(--muted);
}
.islands button.on {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-ink);
}
.scene {
  width: 100%;
  max-width: 360px;
  aspect-ratio: 1;
  object-fit: cover;
  margin: 12px auto 16px;
  border-radius: 18px;
  border: 3px solid var(--text);
  box-shadow: 0 8px 20px rgb(0 0 0 / 0.4);
}
.scene.fallback {
  object-fit: contain;
  border: 0;
  box-shadow: none;
  padding: 20px;
}
h3 {
  font-size: 16px;
  margin-bottom: 6px;
}
p {
  margin: 0;
  font-size: 14px;
}
.berries {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.berries li {
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--surface-2);
  border-radius: 999px;
  padding: 3px 12px 3px 4px;
  font-size: 14px;
  font-weight: 700;
}
</style>
