<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { bearUrl, sleepArtUrl } from '@/data/assets';
import { DATA_SOURCE, SPECIES } from '@/data/game';
import { platform, type AppInfo } from '@/platform';
import { useAppData } from '@/stores/appData';
import { THEMES, useSettings } from '@/stores/settings';
import { useUpdates } from '@/stores/updates';

const settings = useSettings();
const appData = useAppData();
const updates = useUpdates();
const info = ref<AppInfo | null>(null);
const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);
const busy = ref(false);

onMounted(async () => (info.value = await platform.appInfo()));

async function exportData() {
  busy.value = true;
  try {
    const path = await appData.exportTo();
    if (path) message.value = { kind: 'ok', text: `Exported to ${path}` };
  } catch (e) {
    message.value = { kind: 'error', text: `Export failed: ${e instanceof Error ? e.message : e}` };
  } finally {
    busy.value = false;
  }
}

async function importData() {
  busy.value = true;
  try {
    const picked = await appData.readImport();
    if (!picked) return;
    const when = picked.doc.savedAt ? new Date(picked.doc.savedAt).toLocaleString() : 'an unknown date';
    const ok = window.confirm(
      `Replace this PC's data with "${picked.path}"?\n\nThat file was saved on ${when} and holds ${picked.doc.den.length} Den entries. ` +
        'A backup of your current data is kept next to the data file.',
    );
    if (!ok) return;
    await appData.applyImport(picked.doc);
    message.value = { kind: 'ok', text: `Imported ${picked.path}` };
  } catch (e) {
    message.value = { kind: 'error', text: `Import failed: ${e instanceof Error ? e.message : e}` };
  } finally {
    busy.value = false;
  }
}

const updateText = computed(() => {
  const s = updates.status;
  switch (s.state) {
    case 'disabled':
      return s.message ?? 'Updates are off for this copy.';
    case 'checking':
      return 'Checking GitHub for a new version…';
    case 'none':
      return 'You have the latest version.';
    case 'downloading':
      return `Downloading version ${s.version ?? ''}… ${s.percent ?? 0}%`;
    case 'ready':
      return `Version ${s.version} is ready: restart to finish updating.`;
    case 'error':
      return `Couldn't check for updates: ${s.message ?? 'unknown error'}`;
    default:
      return 'Checks automatically at startup and every six hours.';
  }
});
</script>

<template>
  <div class="settings">
    <section class="themes-section">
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
          <img class="sticker" :src="bearUrl(t.host)" alt="" width="92" height="92" />
        </button>
      </div>
    </section>

    <section class="card data">
      <img class="host sticker" :src="sleepArtUrl('bewear', 'log-hugging-sleep')" alt="Bewear hugging a log" />
      <h2>Your data</h2>
      <p class="muted">
        Saved automatically on this PC<template v-if="info">, in <code>{{ info.dataFile }}</code></template>. To use it on another PC, export
        it here, then import it there.
      </p>
      <div class="buttons">
        <button class="btn primary" :disabled="busy" @click="exportData">Export…</button>
        <button class="btn" :disabled="busy" @click="importData">Import…</button>
        <button v-if="info?.packaged" class="btn" @click="platform.showDataFile()">Show in folder</button>
      </div>
      <p v-if="message" :class="['message', message.kind]">{{ message.text }}</p>
      <p v-if="appData.saveError" class="message error">Couldn't save: {{ appData.saveError }}</p>
    </section>

    <section class="card updates">
      <h2>Updates</h2>
      <p>
        <strong>Version {{ info?.version ?? '…' }}</strong>
        <span class="muted"> · {{ updateText }}</span>
      </p>
      <div class="buttons">
        <button v-if="updates.status.state === 'ready'" class="btn primary" @click="updates.install()">Restart to update</button>
        <button v-else class="btn" :disabled="updates.status.state === 'disabled' || updates.status.state === 'checking'" @click="updates.check()">
          Check now
        </button>
      </div>
    </section>

    <section class="card about">
      <h2>About</h2>
      <p>
        {{ SPECIES.length }} species and forms from
        <a :href="DATA_SOURCE.repository" target="_blank" rel="noopener">Neroli's Lab</a>
        (Apache-2.0), snapshot {{ DATA_SOURCE.commit }} of {{ DATA_SOURCE.committedAt }}. Sprites from
        <a href="https://pokeapi.co" target="_blank" rel="noopener">PokéAPI</a>; berry, ingredient and scene art from Pokémon Sleep.
      </p>
      <p class="muted small">
        A personal, non-commercial fan tool. Pokémon and Pokémon Sleep are trademarks of Nintendo, Creatures Inc., GAME FREAK inc. and
        The Pokémon Company; this app is not affiliated with them.
      </p>
    </section>
  </div>
</template>

<style scoped>
.settings {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}
.themes-section {
  grid-column: 1 / -1;
}
h2 {
  font-size: 18px;
  margin-bottom: 10px;
}
.themes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.theme {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-height: 108px;
  padding: 14px;
  border-radius: 18px;
  border: 2px solid var(--line);
  background: linear-gradient(135deg, var(--surface-2), var(--bg));
  color: var(--text);
  text-align: left;
  overflow: hidden;
}
.theme:hover {
  border-color: color-mix(in srgb, var(--accent) 60%, var(--line));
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
  right: 0;
  bottom: -8px;
  width: 92px;
  height: 92px;
  object-fit: contain;
}
.card {
  padding: 20px;
}
.data {
  position: relative;
  padding-right: 150px;
  min-height: 190px;
}
.data .host {
  position: absolute;
  right: 6px;
  bottom: 6px;
  width: 140px;
  height: auto;
}
.about {
  grid-column: 1 / -1;
}
p {
  margin: 0 0 10px;
  font-size: 14px;
}
code {
  font-size: 12px;
  word-break: break-all;
  color: var(--text);
}
.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 4px 0 6px;
}
.message {
  margin-top: 8px;
  font-size: 13px;
  word-break: break-all;
}
.message.ok {
  color: var(--spec-berry);
}
.message.error {
  color: #ff8a8a;
}
a {
  color: var(--accent);
}
.small {
  font-size: 12px;
}
</style>
