<script setup lang="ts">
// The 25 natures as the classic table: each row raises a stat, each column lowers one.
// Colours say roughly whether the nature suits this species' specialty.
import type { PokemonSpecialty } from '@/data/game';
import { NATURE_GRID, NATURE_STATS, natureLean } from '@/data/traits';

defineProps<{ modelValue: string | null; specialty: PokemonSpecialty | null }>();
const emit = defineEmits<{ 'update:modelValue': [name: string] }>();
const short: Record<string, string> = { speed: 'Speed', ingredient: 'Ingr.', skill: 'Skill', energy: 'Energy', exp: 'EXP' };
</script>

<template>
  <div class="grid" role="radiogroup" aria-label="Nature">
    <span class="corner muted">↑ raises · ↓ lowers</span>
    <span v-for="s in NATURE_STATS" :key="s.key" class="head muted" :title="s.label">↓ {{ short[s.key] }}</span>
    <template v-for="(row, r) in NATURE_GRID" :key="r">
      <span class="head side muted" :title="NATURE_STATS[r]!.label">↑ {{ short[NATURE_STATS[r]!.key] }}</span>
      <button
        v-for="n in row"
        :key="n.name"
        role="radio"
        :aria-checked="modelValue === n.name"
        :class="['cell', specialty ? natureLean(n, specialty) : 'neutral', { on: modelValue === n.name }]"
        :title="n.positiveModifier === 'neutral' ? `${n.name}: no effect` : n.prettyName"
        @click="emit('update:modelValue', n.name)"
      >
        {{ n.name }}
      </button>
    </template>
  </div>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 64px repeat(5, minmax(0, 1fr));
  gap: 4px;
  align-items: center;
}
.head {
  font-size: 11px;
  font-weight: 800;
  text-align: center;
}
.side {
  text-align: left;
}
.corner {
  font-size: 10px;
  line-height: 1.1;
}
.cell {
  padding: 6px 2px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}
.cell.good {
  background: color-mix(in srgb, var(--spec-berry) 18%, var(--surface-2));
  border-color: color-mix(in srgb, var(--spec-berry) 40%, var(--line));
}
.cell.bad {
  background: color-mix(in srgb, #e46a6a 16%, var(--surface-2));
  border-color: color-mix(in srgb, #e46a6a 35%, var(--line));
}
.cell.neutral {
  color: var(--muted);
}
.cell:hover {
  border-color: var(--accent);
}
.cell.on {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-ink);
}
</style>
