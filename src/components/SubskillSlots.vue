<script setup lang="ts">
// Five slots (unlocking at Lv. 10 / 25 / 50 / 70 / 80) and the palette of subskills.
// Clicking a subskill fills the selected slot, then moves to the next empty one.
import { computed, ref, watch } from 'vue';
import SubskillChip from './SubskillChip.vue';
import { SUBSKILL_UNLOCK_LEVELS } from '@/engine';
import { RARITIES, RARITY_LABEL, SUBSKILLS_BY_RARITY } from '@/data/traits';

const props = withDefaults(defineProps<{ modelValue: (string | null)[]; level: number; gradeLevel: number; emptyLabel?: string }>(), {
  emptyLabel: 'empty',
});
const emit = defineEmits<{ 'update:modelValue': [value: (string | null)[]] }>();

const firstEmpty = () => {
  const i = props.modelValue.findIndex((s) => !s);
  return i === -1 ? 4 : i;
};
const selected = ref(firstEmpty());
watch(
  () => props.modelValue.join('|'),
  () => {
    if (props.modelValue[selected.value]) selected.value = firstEmpty();
  },
);

const used = computed(() => new Set(props.modelValue.filter(Boolean)));

function choose(name: string) {
  const next = [...props.modelValue];
  next[selected.value] = name;
  emit('update:modelValue', next);
  const empty = next.findIndex((s) => !s);
  selected.value = empty === -1 ? selected.value : empty;
}
function clear(i: number) {
  const next = [...props.modelValue];
  next[i] = null;
  emit('update:modelValue', next);
  selected.value = i;
}
</script>

<template>
  <div>
    <div class="slots">
      <div
        v-for="(lv, i) in SUBSKILL_UNLOCK_LEVELS"
        :key="lv"
        :class="['slot', { on: selected === i, locked: level < lv, graded: gradeLevel >= lv }]"
        role="button"
        tabindex="0"
        :title="gradeLevel >= lv ? `Unlocks at Lv. ${lv}: counts for the grade` : `Unlocks at Lv. ${lv}: beyond the grading level`"
        @click="selected = i"
        @keydown.enter="selected = i"
      >
        <span class="head">
          <span class="lv">Lv. {{ lv }}</span>
          <button v-if="modelValue[i]" class="x" :aria-label="`Clear the Lv. ${lv} subskill`" @click.stop="clear(i)">×</button>
        </span>
        <SubskillChip v-if="modelValue[i]" :name="modelValue[i]!" :locked="level < lv" small />
        <span v-else class="empty muted">{{ selected === i ? 'pick below' : emptyLabel }}</span>
      </div>
    </div>
    <div class="palette">
      <div v-for="r in RARITIES" :key="r" class="group">
        <span class="rarity muted">{{ RARITY_LABEL[r] }}</span>
        <button
          v-for="s in SUBSKILLS_BY_RARITY[r]"
          :key="s.name"
          class="pick"
          :disabled="used.has(s.name)"
          :title="used.has(s.name) ? `${s.name} is already in a slot` : `Put ${s.name} in the Lv. ${SUBSKILL_UNLOCK_LEVELS[selected]} slot`"
          @click="choose(s.name)"
        >
          <SubskillChip :name="s.name" small />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.slots {
  display: grid;
  /* Five across when there's room; in a narrow window they wrap rather than squeeze the names. */
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 6px;
}
.slot {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  /* Every slot keeps the same height, whatever its subskill's name. */
  height: 64px;
  padding: 5px 7px 6px;
  border-radius: 12px;
  border: 1px dashed var(--line);
  background: var(--surface-2);
  cursor: pointer;
  overflow: hidden;
}
.slot.graded {
  border-style: solid;
}
.slot.on {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 35%, transparent);
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  align-self: stretch;
  height: 14px;
}
.lv {
  font-size: 11px;
  font-weight: 800;
  color: var(--muted);
}
.empty {
  font-size: 12px;
}
.x {
  border: 0;
  background: none;
  padding: 0 2px;
  color: var(--muted);
  font-size: 16px;
  line-height: 1;
}
.x:hover {
  color: var(--text);
}
/* Full names wrap inside the narrow slots, at most two lines (the full name is in the tooltip). */
.slot :deep(.subskill) {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  max-width: 100%;
  overflow: hidden;
  white-space: normal;
  line-height: 1.15;
  padding: 3px 7px;
  font-size: 11px;
  border-radius: 10px;
}
.palette {
  display: grid;
  gap: 6px;
  margin-top: 10px;
}
.group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.rarity {
  width: 40px;
  font-size: 11px;
  font-weight: 800;
}
.pick {
  border: 0;
  background: none;
  padding: 0;
  border-radius: 999px;
}
.pick:hover:not(:disabled) :deep(.subskill) {
  outline: 2px solid var(--accent);
}
.pick:disabled {
  opacity: 0.3;
  cursor: default;
}
</style>
