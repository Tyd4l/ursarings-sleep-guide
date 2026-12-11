// The Appraise screen's draft: kept here so switching tabs doesn't lose what you typed.
// Whenever the draft is complete, it's graded in the background (latest input wins).
import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import {
  getSpecies,
  ingredientOptions,
  SUBSKILL_UNLOCK_LEVELS,
  unlockedIngredientSlots,
  unlockedSubskillSlots,
  type Appraisal,
  type PokemonBuild,
} from '@/engine';
import { Cancelled, interactiveGrading } from '@/engine/client';
import { useDen, type DenEntry } from './den';
import { useSettings } from './settings';

type Slot = number | null;

export const useAppraise = defineStore('appraise', () => {
  const settings = useSettings();
  const den = useDen();

  const species = ref<string | null>(null);
  const level = ref<number>(10);
  const nature = ref<string | null>(null);
  const subskills = ref<(string | null)[]>([null, null, null, null, null]);
  const ingredients = ref<[Slot, Slot, Slot]>([null, null, null]);
  const skillLevel = ref<number>(1);
  const nickname = ref('');
  const notes = ref('');
  /** Set when the draft came from a Den entry: saving updates that entry. */
  const editingId = ref<string | null>(null);

  const mon = computed(() => (species.value ? getSpecies(species.value) : null));
  const options = computed(() => (mon.value ? ingredientOptions(mon.value) : null));
  const gradeLevel = computed(() => Math.max(level.value || 1, settings.gradeLevel));

  function pickSpecies(name: string) {
    species.value = name;
    const opts = ingredientOptions(getSpecies(name));
    // Slots with a single option fill themselves; the others start unknown.
    ingredients.value = [0, 1, 2].map((s) => (opts[s as 0 | 1 | 2].length === 1 ? 0 : null)) as [Slot, Slot, Slot];
    skillLevel.value = Math.min(skillLevel.value, getSpecies(name).skill.maxLevel);
  }

  /** What's still missing before the catch can be graded, in screen order. */
  const missing = computed<string[]>(() => {
    const out: string[] = [];
    if (!mon.value) return ['Pick the species.'];
    if (!Number.isInteger(level.value) || level.value < 1 || level.value > 100) out.push('Enter its level (1–100).');
    if (!nature.value) out.push('Pick its nature.');
    // Every subskill that will be unlocked at the grading level matters.
    const needed = unlockedSubskillSlots(gradeLevel.value);
    for (let i = 0; i < needed; i++) {
      if (!subskills.value[i]) {
        out.push(`Pick its Lv ${SUBSKILL_UNLOCK_LEVELS[i]} subskill.`);
        break;
      }
    }
    for (let slot = 0; slot < unlockedIngredientSlots(level.value || 1); slot++) {
      if (ingredients.value[slot] === null) {
        out.push(`Pick its Lv ${[1, 30, 60][slot]} ingredient.`);
        break;
      }
    }
    if (!Number.isInteger(skillLevel.value) || skillLevel.value < 1 || skillLevel.value > mon.value.skill.maxLevel) {
      out.push(`Enter its skill level (1–${mon.value.skill.maxLevel}).`);
    }
    return out;
  });

  const build = computed<PokemonBuild | null>(() => {
    if (missing.value.length || !species.value || !nature.value) return null;
    const filled: string[] = [];
    for (const s of subskills.value) {
      if (!s) break;
      filled.push(s);
    }
    return {
      species: species.value,
      level: level.value,
      nature: nature.value,
      subskills: filled,
      ingredients: [...ingredients.value] as [Slot, Slot, Slot],
      skillLevel: skillLevel.value,
    };
  });

  // ---- grading
  const status = ref<'idle' | 'grading' | 'done' | 'error'>('idle');
  const appraisal = ref<Appraisal | null>(null);
  /** The grading key the current appraisal was made with (to store it with the entry). */
  const appraisalKey = ref<string | null>(null);
  const error = ref<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  watch(
    () => [JSON.stringify(build.value), den.gradeKey] as const,
    () => {
      clearTimeout(timer);
      const b = build.value;
      if (!b) {
        status.value = 'idle';
        appraisal.value = null;
        return;
      }
      status.value = 'grading';
      timer = setTimeout(async () => {
        const key = den.gradeKey;
        try {
          const result = await interactiveGrading.run(b, den.gradeOptions);
          appraisal.value = result;
          appraisalKey.value = key;
          status.value = 'done';
          error.value = null;
        } catch (e) {
          if (e instanceof Cancelled) return;
          status.value = 'error';
          error.value = e instanceof Error ? e.message : String(e);
        }
      }, 250);
    },
  );

  function reset() {
    species.value = null;
    level.value = 10;
    nature.value = null;
    subskills.value = [null, null, null, null, null];
    ingredients.value = [null, null, null];
    skillLevel.value = 1;
    nickname.value = '';
    notes.value = '';
    editingId.value = null;
  }

  function loadFrom(entry: DenEntry) {
    reset();
    species.value = entry.build.species;
    level.value = entry.build.level;
    nature.value = entry.build.nature;
    subskills.value = [0, 1, 2, 3, 4].map((i) => entry.build.subskills[i] ?? null);
    ingredients.value = [...entry.build.ingredients] as [Slot, Slot, Slot];
    skillLevel.value = entry.build.skillLevel;
    nickname.value = entry.nickname ?? '';
    notes.value = entry.notes ?? '';
    editingId.value = entry.id;
  }

  return {
    species, level, nature, subskills, ingredients, skillLevel, nickname, notes, editingId,
    mon, options, gradeLevel, missing, build, status, appraisal, appraisalKey, error,
    pickSpecies, reset, loadFrom,
  };
});
