<script setup lang="ts">
// A screen's bear host, as a sticker beside a short speech card.
defineProps<{ src: string; alt: string }>();
</script>

<template>
  <section class="host card">
    <div class="speech">
      <slot />
    </div>
    <img class="sticker" :src="src" :alt="alt" width="132" height="132" />
  </section>
</template>

<style scoped>
.host {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 150px;
  padding: 18px 130px 18px 18px;
  overflow: hidden;
  background: linear-gradient(135deg, var(--surface-2), var(--surface));
}
.host img {
  position: absolute;
  right: 4px;
  bottom: -6px;
  width: 132px;
  height: 132px;
  object-fit: contain;
}
.speech :deep(h2) {
  font-size: 20px;
  margin-bottom: 6px;
}
.speech :deep(p) {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}
</style>
