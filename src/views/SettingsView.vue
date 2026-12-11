<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { bearUrl, sleepArtUrl } from '@/data/assets';
import { DATA_SOURCE, SPECIES } from '@/data/game';
import { DEFAULT_CONTEXT } from '@/engine/types';
import { platform, type AppInfo } from '@/platform';
import { useAppData } from '@/stores/appData';
import { GRADE_LEVELS, MAX_SLEEP_MINUTES, MIN_SLEEP_MINUTES, THEMES, isClockTime, sleepMinutes, useSettings } from '@/stores/settings';
import { useUpdates } from '@/stores/updates';

const settings = useSettings();

// Sleep schedule: edited in local fields, applied as soon as it's a valid schedule.
const bedtime = ref(settings.sleep.bedtime);
const wakeup = ref(settings.sleep.wakeup);
const sleepProblem = computed(() => {
  if (!isClockTime(bedtime.value) || !isClockTime(wakeup.value)) return 'Enter both times.';
  const m = sleepMinutes(bedtime.value, wakeup.value);
  if (m < MIN_SLEEP_MINUTES) return 'Sleep at least an hour.';
  if (m > MAX_SLEEP_MINUTES) return 'Leave at least an hour awake.';
  return null;
});
const sleepLength = computed(() => {
  if (!isClockTime(bedtime.value) || !isClockTime(wakeup.value)) return '';
  const m = sleepMinutes(bedtime.value, wakeup.value);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
});
watch([bedtime, wakeup], () => {
  if (!sleepProblem.value) settings.sleep = { bedtime: bedtime.value, wakeup: wakeup.value };
});
function resetSleep() {
  bedtime.value = DEFAULT_CONTEXT.bedtime;
  wakeup.value = DEFAULT_CONTEXT.wakeup;
}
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

    <section class="card sleep">
      <h2>Your sleep</h2>
      <p class="muted">
        Every calculation uses it: which helps happen by day or at night, when meals are, and how much energy sleep restores.
      </p>
      <div class="times">
        <label>
          <span>Bedtime</span>
          <input v-model="bedtime" type="time" required />
        </label>
        <label>
          <span>Wake-up</span>
          <input v-model="wakeup" type="time" required />
        </label>
        <div class="length">
          <span>Asleep</span>
          <strong>{{ sleepLength || '–' }}</strong>
        </div>
      </div>
      <p v-if="sleepProblem" class="message error">{{ sleepProblem }} Calculations keep using {{ settings.sleep.bedtime }}–{{ settings.sleep.wakeup }}.</p>
      <button
        v-else-if="bedtime !== DEFAULT_CONTEXT.bedtime || wakeup !== DEFAULT_CONTEXT.wakeup"
        class="btn"
        @click="resetSleep"
      >
        Back to {{ DEFAULT_CONTEXT.bedtime }}–{{ DEFAULT_CONTEXT.wakeup }}
      </button>
    </section>

    <section class="card grading">
      <h2>Grading</h2>
      <p class="muted">
        Catches are compared at this level (a catch above it, at its own). Lv. 60 unlocks all three ingredients and three subskills.
        Changing it re-grades the Den in the background.
      </p>
      <div class="seg" role="radiogroup" aria-label="Grading level">
        <button
          v-for="l in GRADE_LEVELS"
          :key="l"
          role="radio"
          :aria-checked="settings.gradeLevel === l"
          :class="{ on: settings.gradeLevel === l }"
          @click="settings.gradeLevel = l"
        >
          Lv. {{ l }}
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
      <p>
        Subskill roll odds from the
        <a href="https://pks.raenonx.cc/en/docs/view/mechanics/subskill-probability" target="_blank" rel="noopener">RaenonX Pokémon Sleep Wiki</a>
        (44,765 rolls; data by @powderrrrrrrrrrrrrrrrrrrrrrrrrrr and @noko17).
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
.times {
  display: flex;
  align-items: flex-end;
  gap: 14px;
  margin: 6px 0 10px;
}
.times label,
.length {
  display: grid;
  gap: 4px;
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
}
.times input {
  background: var(--surface-2);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 7px 10px;
  font-size: 16px;
  font-weight: 700;
  color-scheme: dark;
}
.times input:focus {
  outline: none;
  border-color: var(--accent);
}
.length strong {
  font-size: 18px;
  color: var(--text);
  padding: 6px 0;
}
.seg {
  display: inline-flex;
  border: 1px solid var(--line);
  border-radius: 999px;
  overflow: hidden;
}
.seg button {
  border: 0;
  background: transparent;
  color: var(--muted);
  padding: 6px 16px;
  font-weight: 800;
}
.seg button.on {
  background: var(--accent);
  color: var(--accent-ink);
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
