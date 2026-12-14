<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import HostBanner from '@/components/HostBanner.vue';
import MoonGrade from '@/components/MoonGrade.vue';
import SubskillChip from '@/components/SubskillChip.vue';
import { bearUrl, berryIconUrl, sleepArtUrl, spriteUrl } from '@/data/assets';
import { SPECIALTIES, berryLabel, type PokemonSpecialty } from '@/data/game';
import { gradeLabel } from '@/data/grades';
import { natureByName, statLabel } from '@/data/traits';
import { EMPTY_SLOT, getSpecies, isEureka, SUBSKILL_UNLOCK_LEVELS, type PokemonBuild } from '@/engine';
import { lineHonours, teamBoostsOf, type Role } from '@/engine/verdict';
import { entryLabel, useDen, type DenEntry } from '@/stores/den';
import { useSettings } from '@/stores/settings';

const den = useDen();
const settings = useSettings();
const router = useRouter();

const query = ref('');
const specialty = ref<PokemonSpecialty | null>(null);
const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const shown = computed(() => {
  const q = normalize(query.value.trim());
  return den.lines
    .map((line) => ({
      ...line,
      entries: line.entries.filter((e) => {
        const p = getSpecies(e.build.species);
        if (specialty.value && p.specialty !== specialty.value) return false;
        return !q || normalize(`${p.displayName} ${e.nickname ?? ''} ${e.notes ?? ''}`).includes(q);
      }),
    }))
    .filter((line) => line.entries.length);
});

const honours = (entries: DenEntry[]) =>
  lineHonours(
    entries.map((e) => ({ id: e.id, label: entryLabel(e), grade: e.grade, teamBoosts: e.grade ? teamBoostsOf(e.build, e.grade.targetLevel) : [] })),
  );
const ROLE: Record<Role, string> = {
  berry: 'Best berry build',
  ingredient: 'Best ingredient build',
  skill: 'Best skill build',
  team: 'Team booster',
};
const ROLE_TITLE: Partial<Record<Role, string>> = {
  team: "The line's best at speeding up the whole team: its grade only counts its own share.",
};
/** Eureka Seed species: how many slots a seed can still fill. */
const emptySlots = (b: PokemonBuild) =>
  isEureka(getSpecies(b.species)) ? SUBSKILL_UNLOCK_LEVELS.length - b.subskills.length + b.ingredients.filter((i) => i === EMPTY_SLOT).length : 0;
const pct = (x: number) => `${x >= 99.95 ? '100' : x.toFixed(x >= 10 ? 0 : 1)}%`;
const natureText = (name: string) => {
  const n = natureByName(name);
  return !n || n.positiveModifier === 'neutral' ? `${name} (neutral)` : `${name}: ↑ ${statLabel(n.positiveModifier)}, ↓ ${statLabel(n.negativeModifier)}`;
};

function edit(id: string) {
  router.push({ path: '/appraise', query: { edit: id } });
}
function remove(e: DenEntry) {
  if (window.confirm(`Remove ${entryLabel(e)} from the Den?`)) den.remove(e.id);
}
</script>

<template>
  <div class="stack">
    <HostBanner :src="bearUrl('ursaring')" alt="Ursaring">
      <h2>The Den</h2>
      <p v-if="den.entries.length">
        {{ den.entries.length }} Pokémon in {{ den.lines.length }} {{ den.lines.length === 1 ? 'line' : 'lines' }}, graded at Lv
        {{ settings.gradeLevel }}. The crown marks the best of each line.
        <template v-if="den.regrading.size"> Re-grading {{ den.regrading.size }}…</template>
      </p>
      <p v-else>Your keepers, grouped by evolution line, with a crown on the best of each.</p>
    </HostBanner>

    <section v-if="!den.entries.length" class="card empty">
      <img class="sticker" :src="sleepArtUrl('stufful', 'atop-belly-sleep')" alt="Stufful asleep on Snorlax's belly" />
      <div>
        <h3>Your den is empty</h3>
        <p class="muted">Appraise a catch and save it: it rests here, in this PC's data file. Settings can export the Den to your other PCs.</p>
        <RouterLink to="/appraise" class="btn primary">Appraise a catch</RouterLink>
      </div>
    </section>

    <template v-else>
      <div class="filters">
        <input v-model="query" class="search" type="search" placeholder="Search names, nicknames, notes" />
        <div class="chips" role="group" aria-label="Specialty">
          <button :class="{ on: specialty === null }" @click="specialty = null">Any</button>
          <button
            v-for="s in SPECIALTIES"
            :key="s.key"
            :class="['spec', `spec-${s.key}`, { on: specialty === s.key }]"
            @click="specialty = specialty === s.key ? null : s.key"
          >
            {{ s.label }}
          </button>
        </div>
      </div>
      <p v-if="den.unreadable" class="muted small">{{ den.unreadable }} saved entries couldn't be read and are hidden (left untouched in the file).</p>
      <p v-if="!shown.length" class="muted">Nothing matches.</p>

      <section v-for="line in shown" :key="line.root.name" class="card line">
        <header>
          <img :src="spriteUrl(line.root.name)" alt="" width="34" height="34" />
          <h3>{{ line.root.displayName }} line</h3>
          <span class="muted small">{{ line.entries.length }}</span>
        </header>
        <ul>
          <li v-for="e in line.entries" :key="e.id" :class="{ crown: honours(line.entries).crown === e.id }">
            <img class="sprite" :src="spriteUrl(e.build.species)" alt="" width="52" height="52" />
            <div class="who">
              <strong>
                <span v-if="honours(line.entries).crown === e.id" class="crown-icon" title="Best of the line">👑</span>
                {{ e.nickname || getSpecies(e.build.species).displayName }}
                <span class="muted lvl">Lv. {{ e.build.level }}</span>
              </strong>
              <span class="muted small">
                <template v-if="e.nickname">{{ getSpecies(e.build.species).displayName }} · </template>{{ natureText(e.build.nature) }}
              </span>
              <span class="subs">
                <SubskillChip
                  v-for="(s, i) in e.build.subskills"
                  :key="s"
                  :name="s"
                  :locked="e.build.level < (SUBSKILL_UNLOCK_LEVELS[i] ?? 999)"
                  small
                />
              </span>
              <span v-for="role in honours(line.entries).roles.get(e.id) ?? []" :key="role" :class="['role', role]" :title="ROLE_TITLE[role]">{{
                ROLE[role]
              }}</span>
              <span v-if="emptySlots(e.build)" class="seed" title="Slots a Eureka Seed can still fill (Edit shows where one does the most)">
                🌱 {{ emptySlots(e.build) }} empty {{ emptySlots(e.build) === 1 ? 'slot' : 'slots' }}
              </span>
              <span v-if="e.notes" class="notes muted small">{{ e.notes }}</span>
            </div>
            <img class="berry" :src="berryIconUrl(getSpecies(e.build.species).berry.name)" :alt="berryLabel(getSpecies(e.build.species).berry)" width="26" height="26" />
            <div class="mark">
              <template v-if="e.grade">
                <MoonGrade :grade="e.grade.grade" :size="34" />
                <span><b>{{ pct(e.grade.percentile) }}</b><br /><span class="muted small">{{ gradeLabel(e.grade.grade) }}</span></span>
              </template>
              <span v-if="den.regrading.has(e.id) || !e.grade" class="spinner" title="Grading…" />
            </div>
            <div class="row-actions">
              <button class="btn small" @click="edit(e.id)">Edit</button>
              <button class="btn small ghost" :aria-label="`Remove ${entryLabel(e)}`" @click="remove(e)">Remove</button>
            </div>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
}
.empty {
  display: flex;
  align-items: center;
  gap: 28px;
  padding: 28px 32px;
}
.empty img {
  width: 240px;
  height: auto;
  flex: none;
}
.empty h3 {
  font-size: 20px;
}
.empty p {
  margin: 8px 0 14px;
  max-width: 460px;
}
.empty .btn {
  display: inline-block;
  text-decoration: none;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.search {
  flex: 1;
  min-width: 220px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 9px 12px;
  color: var(--text);
  outline: none;
}
.search:focus {
  border-color: var(--accent);
}
.chips {
  display: flex;
  gap: 6px;
}
.chips button {
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--muted);
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 13px;
  font-weight: 700;
}
.chips button.on {
  border-color: currentColor;
}
.chips button:not(.spec).on {
  color: var(--accent);
}
.line {
  padding: 12px 14px;
}
.line header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.line h3 {
  font-size: 16px;
}
.line ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
}
.line li {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr) 28px 110px auto;
  align-items: center;
  gap: 12px;
  padding: 8px 10px;
  border-radius: 14px;
  background: var(--surface-2);
  border: 1px solid transparent;
}
.line li.crown {
  border-color: color-mix(in srgb, #f2c14e 60%, transparent);
}
.sprite {
  width: 52px;
  height: 52px;
  object-fit: contain;
}
.who {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.who strong {
  font-size: 15px;
}
.lvl {
  font-size: 13px;
  font-weight: 700;
}
.subs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.seed {
  justify-self: start;
  font-size: 11.5px;
  font-weight: 800;
  color: var(--spec-berry);
}
.role {
  justify-self: start;
  font-size: 11px;
  font-weight: 800;
  padding: 1px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--spec-skill) 22%, transparent);
  color: var(--spec-skill);
}
.role.team {
  background: color-mix(in srgb, var(--accent) 22%, transparent);
  color: var(--accent);
}
.notes {
  font-style: italic;
}
.mark {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  line-height: 1.15;
}
.row-actions {
  display: flex;
  gap: 6px;
}
.btn.small {
  padding: 5px 10px;
  font-size: 12px;
}
.btn.ghost {
  background: transparent;
}
.small {
  font-size: 12px;
}
.spinner {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 3px solid var(--line);
  border-top-color: var(--accent);
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
