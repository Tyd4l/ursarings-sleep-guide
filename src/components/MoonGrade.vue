<script setup lang="ts">
// Moon-phase grades, from Teddiursa's crescent to Ursaring's ring (and a Bloodmoon at the very top).
import { computed } from 'vue';
import { gradeLabel, type Grade } from '@/data/grades';

const props = withDefaults(defineProps<{ grade: Grade; size?: number }>(), { size: 40 });

const LIT: Record<Grade, number> = { new: 0, half: 0.5, gibbous: 0.78, full: 1, bloodmoon: 1 };

const r = 18;
const c = 20;
// Lit area: the right half of the disc, closed by an elliptical terminator.
const litPath = computed(() => {
  const f = LIT[props.grade];
  if (f <= 0 || f >= 1) return '';
  const rx = Math.abs(1 - 2 * f) * r;
  const sweep = f > 0.5 ? 1 : 0;
  return `M ${c} ${c - r} A ${r} ${r} 0 0 1 ${c} ${c + r} A ${rx} ${r} 0 0 ${sweep} ${c} ${c - r} Z`;
});
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 40 40" role="img" :aria-label="gradeLabel(grade)" :class="['moon', grade]">
    <circle :cx="c" :cy="c" :r="r" class="dark" />
    <path v-if="litPath" :d="litPath" class="lit" />
    <template v-if="grade === 'full' || grade === 'bloodmoon'">
      <circle :cx="c" :cy="c" :r="r" class="lit" />
      <circle :cx="c" :cy="c" :r="r * 0.55" class="ring" />
    </template>
  </svg>
</template>

<style scoped>
.moon {
  flex: none;
}
.dark {
  fill: color-mix(in srgb, var(--text) 10%, var(--bg));
  stroke: color-mix(in srgb, var(--text) 35%, transparent);
  stroke-width: 1.2;
}
.lit {
  fill: #f6e7bf;
}
.ring {
  fill: none;
  stroke: #d9a440;
  stroke-width: 3;
}
.bloodmoon .lit {
  fill: #d8434b;
}
.bloodmoon .ring {
  stroke: #ffb3a8;
}
.bloodmoon {
  filter: drop-shadow(0 0 6px rgb(216 67 75 / 0.7));
}
</style>
