<script setup lang="ts">
import { computed, ref } from 'vue';
import { berryIconUrl, ingredientIconUrl, spriteUrl } from '@/data/assets';
import { SPECIALTIES, SPECIES, berryLabel, formatInterval, specialtyLabel, type PokemonSpecialty } from '@/data/game';

const query = ref('');
const specialty = ref<PokemonSpecialty | null>(null);
const open = ref<string | null>(null);

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const list = computed(() => {
  const q = normalize(query.value.trim());
  return SPECIES.filter(
    (p) =>
      (!specialty.value || p.specialty === specialty.value) &&
      (!q || normalize(p.displayName).includes(q) || String(p.pokedexNumber) === q),
  );
});

const levels = [
  { key: 'ingredient0', label: 'Lv 1' },
  { key: 'ingredient30', label: 'Lv 30' },
  { key: 'ingredient60', label: 'Lv 60' },
] as const;
</script>

<template>
  <div>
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

    <ul class="dex">
      <li v-for="p in list" :key="p.name" class="card" :class="{ expanded: open === p.name }">
        <button class="row" :aria-expanded="open === p.name" @click="open = open === p.name ? null : p.name">
          <img class="sprite" :src="spriteUrl(p.name)" alt="" width="56" height="56" loading="lazy" />
          <span class="who">
            <strong>{{ p.displayName }}</strong>
            <span class="muted">#{{ String(p.pokedexNumber).padStart(3, '0') }} · {{ p.skill.name }}</span>
          </span>
          <span :class="['chip', `spec-${p.specialty}`]">{{ specialtyLabel(p.specialty) }}</span>
          <img class="berry" :src="berryIconUrl(p.berry.name)" :alt="berryLabel(p.berry)" :title="berryLabel(p.berry)" width="30" height="30" loading="lazy" />
        </button>

        <div v-if="open === p.name" class="details">
          <dl>
            <div><dt>Base help interval</dt><dd>{{ formatInterval(p.frequency) }}</dd></div>
            <div><dt>Carry limit</dt><dd>{{ p.carrySize }}</dd></div>
            <div><dt>Ingredient chance</dt><dd>{{ p.ingredientPercentage }}%</dd></div>
            <div><dt>Skill chance</dt><dd>{{ p.skillPercentage }}%</dd></div>
          </dl>
          <div v-for="lv in levels" :key="lv.key" class="ings">
            <span class="lv">{{ lv.label }}</span>
            <span v-for="set in p[lv.key].filter((s) => s.amount > 0)" :key="set.ingredient.name" class="ing" :title="set.ingredient.longName">
              <img :src="ingredientIconUrl(set.ingredient.longName)" :alt="set.ingredient.longName" width="26" height="26" loading="lazy" />
              ×{{ set.amount }}
            </span>
          </div>
          <p v-if="p.evolvesFrom || p.evolvesInto.length" class="muted evo">
            <template v-if="p.evolvesFrom">Evolves from {{ SPECIES.find((x) => x.name === p.evolvesFrom)?.displayName ?? p.evolvesFrom }}. </template>
            <template v-if="p.evolvesInto.length">
              Evolves into {{ p.evolvesInto.map((n) => SPECIES.find((x) => x.name === n)?.displayName ?? n).join(' or ') }}.
            </template>
          </p>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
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
  padding: 11px 0;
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
.dex {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.dex li {
  border-radius: 16px;
  overflow: hidden;
}
.row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 12px 6px 6px;
  border: 0;
  background: none;
  text-align: left;
}
.sprite {
  width: 56px;
  height: 56px;
  object-fit: contain;
  flex: none;
}
.who {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.who strong {
  font-size: 16px;
}
.who .muted {
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.berry {
  flex: none;
  width: 30px;
  height: 30px;
}
.details {
  padding: 4px 14px 14px;
  border-top: 1px solid var(--line);
}
dl {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px 16px;
  margin: 10px 0 12px;
}
dt {
  font-size: 12px;
  color: var(--muted);
}
dd {
  margin: 0;
  font-weight: 800;
}
.ings {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.lv {
  width: 46px;
  font-size: 12px;
  font-weight: 800;
  color: var(--muted);
}
.ing {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  background: var(--surface-2);
  border-radius: 999px;
  padding: 2px 9px 2px 3px;
  font-size: 13px;
  font-weight: 700;
}
.evo {
  margin: 10px 0 0;
  font-size: 13px;
}
</style>
