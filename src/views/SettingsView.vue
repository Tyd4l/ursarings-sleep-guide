<script setup lang="ts">
import { bearUrl } from '@/data/assets';
import { DATA_SOURCE, SPECIES } from '@/data/game';
import { THEMES, useSettings } from '@/stores/settings';

const settings = useSettings();
</script>

<template>
  <div class="stack">
    <section>
      <h2>Theme</h2>
      <div class="themes">
        <button
          v-for="t in THEMES"
          :key="t.key"
          :data-theme="t.key"
          :class="['theme', { on: settings.theme === t.key }]"
          :aria-pressed="settings.theme === t.key"
          @click="settings.theme = t.key"
        >
          <strong>{{ t.name }}</strong>
          <small>{{ t.mood }}</small>
          <img class="sticker" :src="bearUrl(t.host)" alt="" width="84" height="84" />
        </button>
      </div>
    </section>

    <section class="card about">
      <h2>Game data</h2>
      <p>
        {{ SPECIES.length }} species and forms from
        <a :href="DATA_SOURCE.repository" target="_blank" rel="noopener">Neroli's Lab</a>
        (Apache-2.0), snapshot {{ DATA_SOURCE.commit }} of {{ DATA_SOURCE.committedAt }}.
      </p>
      <p>
        Sprites from <a href="https://pokeapi.co" target="_blank" rel="noopener">PokéAPI</a>; berry, ingredient and scene art from Pokémon
        Sleep.
      </p>
      <p class="muted small">
        A personal, non-commercial fan tool. Pokémon and Pokémon Sleep are trademarks of Nintendo, Creatures Inc., GAME FREAK inc. and
        The Pokémon Company; this app is not affiliated with them.
      </p>
    </section>
  </div>
</template>

<style scoped>
.stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
h2 {
  font-size: 18px;
  margin-bottom: 10px;
}
.themes {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}
.theme {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-height: 104px;
  padding: 12px;
  border-radius: 18px;
  border: 2px solid var(--line);
  background: linear-gradient(135deg, var(--surface-2), var(--bg));
  color: var(--text);
  text-align: left;
  overflow: hidden;
}
.theme.on {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 30%, transparent);
}
.theme small {
  color: var(--muted);
  font-size: 12px;
  max-width: 60%;
}
.theme img {
  position: absolute;
  right: -4px;
  bottom: -8px;
  width: 84px;
  height: 84px;
  object-fit: contain;
}
.about {
  padding: 18px;
}
.about p {
  margin: 0 0 8px;
  font-size: 14px;
}
.about a {
  color: var(--accent);
}
.small {
  font-size: 12px;
}
</style>
