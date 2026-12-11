<script setup lang="ts">
// Type a name or Pokédex number; arrows to move, Enter to pick.
import { computed, nextTick, ref } from 'vue';
import { berryIconUrl, spriteUrl } from '@/data/assets';
import { SPECIES, berryLabel, specialtyLabel } from '@/data/game';

const props = defineProps<{ modelValue: string | null }>();
const emit = defineEmits<{ pick: [name: string]; clear: [] }>();

const query = ref('');
const active = ref(0);
const input = ref<HTMLInputElement | null>(null);
const selected = computed(() => SPECIES.find((p) => p.name === props.modelValue));

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const matches = computed(() => {
  const q = normalize(query.value.trim());
  if (!q) return [];
  const num = q.replace(/^#?0*/, '');
  const starts = SPECIES.filter((p) => normalize(p.displayName).startsWith(q) || String(p.pokedexNumber) === num);
  const contains = SPECIES.filter((p) => !starts.includes(p) && normalize(p.displayName).includes(q));
  return [...starts, ...contains].slice(0, 8);
});

function pick(name: string) {
  emit('pick', name);
  query.value = '';
  active.value = 0;
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') active.value = Math.min(matches.value.length - 1, active.value + 1);
  else if (e.key === 'ArrowUp') active.value = Math.max(0, active.value - 1);
  else if (e.key === 'Enter' && matches.value[active.value]) pick(matches.value[active.value]!.name);
  else return;
  e.preventDefault();
}
async function change() {
  emit('clear');
  await nextTick();
  input.value?.focus();
}
defineExpose({ focus: () => input.value?.focus() });
</script>

<template>
  <div class="picker">
    <div v-if="selected" class="chosen">
      <img class="sticker" :src="spriteUrl(selected.name)" alt="" width="64" height="64" />
      <div>
        <strong>{{ selected.displayName }}</strong>
        <div class="tags">
          <span :class="['chip', `spec-${selected.specialty}`]">{{ specialtyLabel(selected.specialty) }}</span>
          <img :src="berryIconUrl(selected.berry.name)" :alt="berryLabel(selected.berry)" :title="berryLabel(selected.berry)" width="24" height="24" />
          <span class="muted small">{{ selected.skill.name }}</span>
        </div>
      </div>
      <button class="btn change" @click="change">Change</button>
    </div>
    <template v-else>
      <input
        ref="input"
        v-model="query"
        class="field"
        type="search"
        placeholder="Species: type a name or Pokédex number"
        autocomplete="off"
        @input="active = 0"
        @keydown="onKey"
      />
      <ul v-if="matches.length" class="matches" role="listbox">
        <li
          v-for="(p, i) in matches"
          :key="p.name"
          role="option"
          :aria-selected="i === active"
          :class="{ on: i === active }"
          @mousedown.prevent="pick(p.name)"
          @mouseenter="active = i"
        >
          <img :src="spriteUrl(p.name)" alt="" width="36" height="36" />
          <span class="name">{{ p.displayName }}</span>
          <span class="muted small">#{{ String(p.pokedexNumber).padStart(3, '0') }}</span>
          <span :class="['chip', `spec-${p.specialty}`]">{{ specialtyLabel(p.specialty) }}</span>
        </li>
      </ul>
      <p v-else-if="query.trim()" class="muted small none">No species matches “{{ query }}”.</p>
    </template>
  </div>
</template>

<style scoped>
.picker {
  position: relative;
}
.field {
  width: 100%;
  background: var(--surface-2);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 11px 14px;
  font-size: 16px;
  color: var(--text);
  outline: none;
}
.field:focus {
  border-color: var(--accent);
}
.matches {
  position: absolute;
  z-index: 5;
  left: 0;
  right: 0;
  top: calc(100% + 6px);
  margin: 0;
  padding: 6px;
  list-style: none;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: 0 12px 30px rgb(0 0 0 / 0.45);
}
.matches li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 3px 10px 3px 4px;
  border-radius: 10px;
  cursor: pointer;
}
.matches li.on {
  background: var(--surface-2);
}
.matches img {
  object-fit: contain;
}
.name {
  font-weight: 800;
  flex: 1;
}
.chosen {
  display: flex;
  align-items: center;
  gap: 14px;
}
.chosen img.sticker {
  width: 64px;
  height: 64px;
  object-fit: contain;
}
.chosen strong {
  font-size: 20px;
}
.tags {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
}
.change {
  margin-left: auto;
}
.small {
  font-size: 12px;
}
.none {
  margin: 6px 4px 0;
}
</style>
