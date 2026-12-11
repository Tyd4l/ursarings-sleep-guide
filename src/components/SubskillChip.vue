<script setup lang="ts">
import { rarityOf } from '@/data/traits';

withDefaults(defineProps<{ name: string; locked?: boolean; small?: boolean }>(), { locked: false, small: false });
</script>

<template>
  <span :class="['subskill', rarityOf(name), { locked, small }]" :title="locked ? `${name} (not unlocked yet)` : name">{{ name }}</span>
</template>

<style scoped>
.subskill {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  white-space: nowrap;
  border: 1px solid transparent;
}
.small {
  padding: 1px 8px;
  font-size: 11.5px;
}
.gold {
  background: linear-gradient(180deg, #f7dc7a, #d9a93a);
  color: #3a2a05;
}
.silver {
  background: linear-gradient(180deg, #9cc9ff, #5f96e0);
  color: #0b2142;
}
.white {
  background: #eef0f4;
  color: #2a2f3a;
}
.locked {
  opacity: 0.45;
  filter: grayscale(0.3);
}
</style>
