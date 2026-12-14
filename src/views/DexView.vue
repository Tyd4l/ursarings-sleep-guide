<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { berryIconUrl, ingredientIconUrl, spriteUrl } from '@/data/assets';
import { SPECIALTIES, SPECIES, berryLabel, formatInterval, specialtyLabel, type Pokemon, type PokemonSpecialty } from '@/data/game';
import { project, type Production } from '@/engine';
import { useSettings } from '@/stores/settings';

const settings = useSettings();

const query = ref('');
const specialty = ref<PokemonSpecialty | null>(null);
const selectedName = ref(SPECIES[0]?.name ?? '');
const listEl = ref<HTMLElement | null>(null);

const byName = new Map(SPECIES.map((p) => [p.name, p]));
const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const list = computed(() => {
  const q = normalize(query.value.trim());
  return SPECIES.filter(
    (p) =>
      (!specialty.value || p.specialty === specialty.value) &&
      (!q || normalize(p.displayName).includes(q) || String(p.pokedexNumber) === q.replace(/^#?0*/, '')),
  );
});
const selected = computed(() => byName.get(selectedName.value));

/** The whole evolution line, from its first stage, in order. */
const line = computed(() => {
  let root = selected.value;
  while (root?.evolvesFrom && byName.has(root.evolvesFrom)) root = byName.get(root.evolvesFrom);
  const out: Pokemon[][] = [];
  let stage = root ? [root] : [];
  while (stage.length) {
    out.push(stage);
    stage = stage.flatMap((p) => p.evolvesInto.map((n) => byName.get(n)).filter((x): x is Pokemon => Boolean(x)));
  }
  return out;
});

const levels = [
  { key: 'ingredient0', label: 'Lv. 1' },
  { key: 'ingredient30', label: 'Lv. 30' },
  { key: 'ingredient60', label: 'Lv. 60' },
] as const;

/** A plain catch's average day (neutral nature, no subskills), from the engine. */
const dayLevels = [10, 30, 60] as const;
const dayLevel = ref<(typeof dayLevels)[number]>(60);
const day = computed<Production | { error: string } | null>(() => {
  const p = selected.value;
  if (!p) return null;
  try {
    return project(
      { species: p.name, level: 1, nature: 'Bashful', subskills: [], ingredients: [null, null, null], skillLevel: 1 },
      dayLevel.value,
      // Runs on the screen's own thread, once per ingredient combination: 350 days (within a
      // few percent of a long run) keeps clicks snappy.
      { context: settings.context, days: 350 },
    );
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
});
const fmt = (x: number, digits = 1) => x.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });

async function onKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  const i = list.value.findIndex((p) => p.name === selectedName.value);
  const next = list.value[Math.min(list.value.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
  if (!next) return;
  selectedName.value = next.name;
  await nextTick();
  listEl.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
}
</script>

<template>
  <div class="dex">
    <section class="browse">
      <div class="filters">
        <label class="search">
          <span class="visually-hidden">Search species</span>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path fill="currentColor" d="M10.5 3a7.5 7.5 0 0 1 6 12l4.3 4.3-1.5 1.5-4.3-4.3A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z" />
          </svg>
          <input v-model="query" type="search" placeholder="Name or Pokédex number" autocomplete="off" />
        </label>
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
        <p class="count muted">{{ list.length }} of {{ SPECIES.length }} species and forms</p>
      </div>

      <ul ref="listEl" class="list" role="listbox" aria-label="Species" @keydown="onKey">
        <li
          v-for="p in list"
          :key="p.name"
          role="option"
          tabindex="0"
          :aria-selected="p.name === selectedName"
          :class="{ on: p.name === selectedName }"
          @click="selectedName = p.name"
          @keydown.enter="selectedName = p.name"
        >
          <img class="sprite" :src="spriteUrl(p.name)" alt="" width="44" height="44" loading="lazy" />
          <span class="who">
            <strong>{{ p.displayName }}</strong>
            <span class="muted">#{{ String(p.pokedexNumber).padStart(3, '0') }}</span>
          </span>
          <span :class="['chip', `spec-${p.specialty}`]">{{ specialtyLabel(p.specialty) }}</span>
          <img class="berry" :src="berryIconUrl(p.berry.name)" :alt="berryLabel(p.berry)" :title="berryLabel(p.berry)" width="28" height="28" loading="lazy" />
        </li>
      </ul>
    </section>

    <article v-if="selected" class="detail card" aria-live="polite">
      <header>
        <img class="big sticker" :src="spriteUrl(selected.name)" :alt="selected.displayName" width="150" height="150" />
        <div>
          <p class="muted num">#{{ String(selected.pokedexNumber).padStart(3, '0') }}</p>
          <h2>{{ selected.displayName }}</h2>
          <div class="tags">
            <span :class="['chip', `spec-${selected.specialty}`]">{{ specialtyLabel(selected.specialty) }}</span>
            <span class="tag"><img :src="berryIconUrl(selected.berry.name)" alt="" width="22" height="22" />{{ berryLabel(selected.berry) }}</span>
          </div>
          <p class="skill"><span class="muted">Main skill</span> {{ selected.skill.name }}</p>
        </div>
      </header>

      <dl class="stats">
        <div><dt>Base help interval</dt><dd>{{ formatInterval(selected.frequency) }}</dd></div>
        <div><dt>Carry limit</dt><dd>{{ selected.carrySize }}</dd></div>
        <div><dt>Ingredient chance</dt><dd>{{ selected.ingredientPercentage }}%</dd></div>
        <div><dt>Skill chance</dt><dd>{{ selected.skillPercentage }}%</dd></div>
      </dl>

      <h3>Ingredients</h3>
      <div v-for="lv in levels" :key="lv.key" class="ings">
        <span class="lv">{{ lv.label }}</span>
        <span v-for="set in selected[lv.key].filter((s) => s.amount > 0)" :key="set.ingredient.name" class="ing">
          <img :src="ingredientIconUrl(set.ingredient.longName)" alt="" width="28" height="28" />
          {{ set.ingredient.longName }} <b>×{{ set.amount }}</b>
        </span>
      </div>

      <div class="day-head">
        <h3>A day at</h3>
        <div class="seg" role="group" aria-label="Level">
          <button v-for="l in dayLevels" :key="l" :class="{ on: dayLevel === l }" @click="dayLevel = l">Lv. {{ l }}</button>
        </div>
      </div>
      <p v-if="day && 'error' in day" class="muted small">Couldn't simulate this one: {{ day.error }}</p>
      <template v-else-if="day">
        <dl class="stats day">
          <div><dt>Helps every</dt><dd>{{ formatInterval(day.helpInterval) }}</dd></div>
          <div><dt>Helps per day</dt><dd>{{ fmt(day.helpsPerDay) }}</dd></div>
          <div>
            <dt>Berries per day</dt>
            <dd :title="`${fmt(day.berry.perDay)} × ${day.berry.strengthEach} strength each`">
              {{ fmt(day.berry.perDay) }} <span class="sub">· {{ fmt(day.berry.strengthPerDay, 0) }} strength</span>
            </dd>
          </div>
          <div>
            <dt>Skill per day</dt>
            <dd>{{ fmt(day.skill.triggersPerDay, 2) }} <span class="sub">triggers</span></dd>
          </div>
        </dl>
        <div class="ings">
          <span class="lv">Per day</span>
          <span v-for="i in day.ingredients.filter((x) => x.perDay >= 0.05)" :key="i.longName" class="ing" :title="i.longName">
            <img :src="ingredientIconUrl(i.longName)" alt="" width="28" height="28" />
            {{ i.longName }} <b>{{ fmt(i.perDay) }}</b>
          </span>
        </div>
        <p class="muted small note">
          A plain catch: neutral nature, no subskills, skill Lv. 1, ingredients averaged over what it can roll. Asleep
          {{ settings.sleep.bedtime }}–{{ settings.sleep.wakeup }} (change it in Settings), no team bonuses.
        </p>
      </template>

      <template v-if="line.length > 1">
        <h3>Evolution line</h3>
        <div class="line">
          <template v-for="(stage, i) in line" :key="i">
            <span v-if="i" class="arrow" aria-hidden="true">›</span>
            <div class="stage">
              <button v-for="p in stage" :key="p.name" :class="{ on: p.name === selected.name }" @click="selectedName = p.name">
                <img :src="spriteUrl(p.name)" alt="" width="48" height="48" />
                <span>{{ p.displayName }}</span>
              </button>
            </div>
          </template>
        </div>
      </template>
    </article>
  </div>
</template>

<style scoped>
.dex {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  gap: 20px;
  align-items: start;
}
.filters {
  display: grid;
  gap: 10px;
  margin-bottom: 12px;
}
.search {
  display: flex;
  align-items: center;
  gap: 8px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 0 12px;
  color: var(--muted);
}
.search:focus-within {
  border-color: var(--accent);
}
.search input {
  flex: 1;
  border: 0;
  outline: 0;
  background: transparent;
  padding: 10px 0;
  color: var(--text);
}
.chips {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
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
.count {
  margin: 0;
  font-size: 13px;
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 4px;
}
.list li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 12px 4px 4px;
  border-radius: 14px;
  border: 1px solid transparent;
  cursor: pointer;
  outline: none;
}
.list li:hover {
  background: var(--surface);
}
.list li.on {
  background: var(--surface-2);
  border-color: var(--accent);
}
.list li:focus-visible {
  box-shadow: 0 0 0 2px var(--accent);
}
.sprite {
  width: 44px;
  height: 44px;
  object-fit: contain;
  flex: none;
}
.who {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.who strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.who .muted {
  font-size: 12px;
}
.berry {
  flex: none;
  width: 28px;
  height: 28px;
}
.detail {
  position: sticky;
  top: 16px;
  max-height: calc(100vh - 48px - 32px);
  overflow-y: auto;
  padding: 22px 24px 24px;
}
.detail header {
  display: flex;
  align-items: center;
  gap: 20px;
}
.big {
  width: 150px;
  height: 150px;
  object-fit: contain;
  flex: none;
}
.num {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
}
.detail h2 {
  font-size: 26px;
  margin: 2px 0 8px;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  font-weight: 700;
}
.skill {
  margin: 10px 0 0;
  font-weight: 700;
}
.skill .muted {
  font-weight: 600;
  margin-right: 6px;
}
.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin: 20px 0;
  padding: 14px;
  border-radius: 16px;
  background: var(--surface-2);
}
dt {
  font-size: 12px;
  color: var(--muted);
}
dd {
  margin: 0;
  font-weight: 800;
  font-size: 17px;
}
h3 {
  font-size: 15px;
  margin: 18px 0 8px;
}
.ings {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.lv {
  width: 50px;
  font-size: 12px;
  font-weight: 800;
  color: var(--muted);
}
.ing {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: var(--surface-2);
  border-radius: 999px;
  padding: 2px 12px 2px 3px;
  font-size: 13px;
  font-weight: 600;
}
.line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.stage {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.stage button {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 12px 3px 3px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  font-weight: 700;
  font-size: 13px;
}
.stage button.on {
  border-color: var(--accent);
  color: var(--accent);
}
.stage img {
  width: 40px;
  height: 40px;
  object-fit: contain;
}
.arrow {
  color: var(--muted);
  font-size: 22px;
}
.day-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 20px 0 8px;
}
.day-head h3 {
  margin: 0;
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
  padding: 4px 12px;
  font-size: 13px;
  font-weight: 700;
}
.seg button.on {
  background: var(--accent);
  color: var(--accent-ink);
}
.stats.day {
  margin: 0 0 10px;
}
.sub {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.note {
  margin: 10px 0 0;
}
.small {
  font-size: 12px;
}
</style>
