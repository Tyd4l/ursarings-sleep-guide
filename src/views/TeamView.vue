<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed, ref } from 'vue';
import HostBanner from '@/components/HostBanner.vue';
import { bearUrl, berryIconUrl, snorlaxSceneUrl, spriteUrl } from '@/data/assets';
import { BERRIES, berryLabel } from '@/data/game';
import { getSpecies } from '@/engine';
import type { MemberReason } from '@/engine/planner';
import type { MemberWeek } from '@/engine/team';
import { entryLabel, useDen } from '@/stores/den';
import { useSettings } from '@/stores/settings';
import { AREAS, DISHES, EXPERT_BONUSES, EXPERT_RULES, POT_SIZE_RANGE, RECIPE_LEVEL_RANGE, useWeek, type ExpertShortName } from '@/stores/week';

const week = useWeek();
const den = useDen();
const settings = useSettings();
const { island, dish, potSize, recipeLevel } = storeToRefs(week);

const scene = computed(() => snorlaxSceneUrl(week.area.scene));
const rules = computed(() => (week.area.expert ? EXPERT_RULES[island.value as ExpertShortName] : null));
const mainPerks = computed(() => {
  const r = rules.value;
  if (!r) return '';
  return [`helps ${r.mainFaster}% faster`, r.mainCarry ? `carries ${r.mainCarry} more` : '', `+${r.mainSkillLevels} skill level`].filter(Boolean).join(', ');
});
const berryByName = new Map(BERRIES.map((b) => [b.name, b]));
const labelOf = (name: string) => berryLabel(berryByName.get(name)!);

// ---- favourite berries
function toggleGreengrass(name: string) {
  const picked = week.greengrass;
  week.greengrass = picked.includes(name) ? picked.filter((b) => b !== name) : picked.length < 3 ? [...picked, name] : picked;
}
function pickExpert(role: 'main' | 'sub', name: string) {
  const key = island.value as ExpertShortName;
  const picks = week.expertOf(key);
  if (role === 'main') {
    week.setExpert(key, { ...picks, main: picks.main === name ? null : name, subs: picks.subs.filter((b) => b !== name) });
  } else if (name !== picks.main) {
    const subs = picks.subs.includes(name) ? picks.subs.filter((b) => b !== name) : picks.subs.length < 2 ? [...picks.subs, name] : picks.subs;
    week.setExpert(key, { ...picks, subs });
  }
}
function pickBonus(bonus: (typeof EXPERT_BONUSES)[number]['key']) {
  const key = island.value as ExpertShortName;
  week.setExpert(key, { ...week.expertOf(key), bonus });
}
const step = (field: 'potSize' | 'recipeLevel', d: number) => {
  week[field] = week[field] + d;
};

// ---- the team shown: a hand-made swap, or the plan
const shown = computed(() => week.custom ?? week.plan);
const entry = (id: string) => den.find(id);
const speciesOf = (id: string) => getSpecies(entry(id)!.build.species);
const favourites = computed(() => new Set(week.weekSettings?.expert ? [week.weekSettings.expert.main, ...week.weekSettings.expert.subs] : (week.weekSettings?.favorites ?? [])));
const mainFavourite = computed(() => week.weekSettings?.expert?.main ?? null);

const k = (x: number) => {
  const a = Math.abs(x);
  return a >= 1e6 ? `${(x / 1e6).toFixed(2)}M` : a >= 1e4 ? `${Math.round(x / 1000)}k` : a >= 1e3 ? `${(x / 1000).toFixed(1)}k` : `${Math.round(x)}`;
};
const signedK = (x: number) => `${x >= 0 ? '+' : '−'}${k(Math.abs(x))}`;
const share = (x: number, of: number) => `${of > 0 ? Math.round((x / of) * 100) : 0}%`;

interface Row {
  id: string;
  member: MemberWeek;
  reason: MemberReason;
  /** Strength the rest of the team makes thanks to it (energy, helps, Helping Bonus…). */
  boost: number;
  role: string;
  /** Its main ingredients per week (skills like Metronome bring a little of everything). */
  ingredients: { main: { longName: string; perWeek: number }[]; others: number };
}
const rows = computed<Row[]>(() => {
  const s = shown.value;
  if (!s) return [];
  return s.ids
    .filter((id) => entry(id))
    .map((id) => {
      const member = s.week.members.find((m) => m.id === id)!;
      const reason = s.reasons.find((r) => r.id === id)!;
      const boost = reason.berries - member.berryStrength + (reason.skills - member.skillStrength);
      const parts: [string, number][] = [
        ['Berries', reason.berries],
        ['Skill', reason.skills],
        ['Ingredients', reason.cooking],
      ];
      const role = parts.sort((a, b) => b[1] - a[1])[0]![0];
      const sorted = [...member.ingredients].sort((a, b) => b.perWeek - a.perWeek);
      const main = sorted.filter((i, n) => n < 3 && i.perWeek >= (sorted[0]?.perWeek ?? 0) * 0.15);
      return { id, member, reason, boost, role, ingredients: { main, others: sorted.length - main.length } };
    })
    .sort((a, b) => b.reason.adds - a.reason.adds);
});
const totals = computed(() => {
  const w = shown.value?.week;
  if (!w) return [];
  return [
    { key: 'berries', label: 'Berries', value: w.berries },
    { key: 'skills', label: 'Skills', value: w.skills },
    { key: 'cooking', label: DISHES.find((d) => d.key === dish.value)!.label, value: w.cooking },
  ];
});
const versusPlan = computed(() => (week.custom && week.plan ? week.custom.week.total - week.plan.week.total : 0));

// ---- swapping by hand
const swapping = ref<string | null>(null);
const swapSearch = ref('');
const swapChoices = computed(() => {
  const inTeam = new Set(shown.value?.ids ?? []);
  const q = swapSearch.value.trim().toLowerCase();
  return den.entries
    .filter((e) => !inTeam.has(e.id) && !week.excluded.includes(e.id))
    .filter((e) => !q || entryLabel(e).toLowerCase().includes(q) || getSpecies(e.build.species).displayName.toLowerCase().includes(q))
    .slice(0, 40);
});
function startSwap(id: string) {
  swapping.value = swapping.value === id ? null : id;
  swapSearch.value = '';
}
async function doSwap(outId: string, inId: string) {
  swapping.value = null;
  await week.swap(outId, inId);
}
const busy = computed(() => week.status === 'planning' || week.customStatus === 'working');
</script>

<template>
  <div class="stack">
    <HostBanner :src="bearUrl('urshifu-single-strike')" alt="Urshifu">
      <h2>This week's squad</h2>
      <p>
        Tell me where Snorlax is and what it's hungry for: I'll pick the five from your Den that make it strongest, berries,
        skills and cooking together.
      </p>
    </HostBanner>

    <!-- ======== the week ======== -->
    <section class="card week">
      <div class="side">
        <h3>Island</h3>
        <div class="chips-row" role="tablist" aria-label="Island">
          <button
            v-for="a in AREAS"
            :key="a.shortName"
            role="tab"
            :aria-selected="a.shortName === island"
            :class="['pill', { on: a.shortName === island, expert: a.expert }]"
            @click="island = a.shortName"
          >
            {{ a.name }}
          </button>
        </div>

        <template v-if="week.expert">
          <h3>Main favourite <small class="muted">· {{ mainPerks }}</small></h3>
          <div class="berry-grid">
            <button
              v-for="b in BERRIES"
              :key="b.name"
              :class="['berry', { on: week.expert.main === b.name }]"
              :title="labelOf(b.name)"
              :aria-pressed="week.expert.main === b.name"
              @click="pickExpert('main', b.name)"
            >
              <img :src="berryIconUrl(b.name)" alt="" width="34" height="34" />
              <span class="visually-hidden">{{ labelOf(b.name) }}</span>
            </button>
          </div>
          <h3>Sub-favourites <small class="muted">· two more, worth double too</small></h3>
          <div class="berry-grid">
            <button
              v-for="b in BERRIES"
              :key="b.name"
              :class="['berry', { on: week.expert.subs.includes(b.name), off: week.expert.main === b.name }]"
              :title="labelOf(b.name)"
              :disabled="week.expert.main === b.name"
              :aria-pressed="week.expert.subs.includes(b.name)"
              @click="pickExpert('sub', b.name)"
            >
              <img :src="berryIconUrl(b.name)" alt="" width="34" height="34" />
              <span class="visually-hidden">{{ labelOf(b.name) }}</span>
            </button>
          </div>
          <h3>This week's bonus</h3>
          <div class="chips-row">
            <button
              v-for="b in EXPERT_BONUSES"
              :key="b.key"
              :class="['pill', { on: week.expert.bonus === b.key }]"
              :title="b.help"
              @click="pickBonus(b.key)"
            >
              {{ b.label }}
            </button>
          </div>
          <p class="muted small">Pokémon whose berry isn't a favourite help {{ rules?.offSlower }}% slower here.</p>
        </template>

        <template v-else-if="island === 'greengrass'">
          <h3>This week's favourites <small class="muted">· pick three ({{ week.greengrass.length }}/3)</small></h3>
          <div class="berry-grid">
            <button
              v-for="b in BERRIES"
              :key="b.name"
              :class="['berry', { on: week.greengrass.includes(b.name) }]"
              :title="labelOf(b.name)"
              :aria-pressed="week.greengrass.includes(b.name)"
              @click="toggleGreengrass(b.name)"
            >
              <img :src="berryIconUrl(b.name)" alt="" width="34" height="34" />
              <span class="visually-hidden">{{ labelOf(b.name) }}</span>
            </button>
          </div>
        </template>

        <template v-else>
          <h3>Favourite berries <small class="muted">· worth double</small></h3>
          <ul class="berries">
            <li v-for="b in week.area.berries" :key="b.name">
              <img :src="berryIconUrl(b.name)" alt="" width="36" height="36" />
              <span>{{ berryLabel(b) }}</span>
            </li>
          </ul>
        </template>

        <h3>Dish of the week</h3>
        <div class="chips-row">
          <button v-for="d in DISHES" :key="d.key" :class="['pill', { on: dish === d.key }]" @click="dish = d.key">{{ d.label }}</button>
        </div>

        <div class="numbers">
          <label class="num">
            <span>Pot size</span>
            <span class="stepper">
              <button aria-label="Smaller pot" @click="step('potSize', -1)">−</button>
              <input v-model.number="potSize" type="number" :min="POT_SIZE_RANGE[0]" :max="POT_SIZE_RANGE[1]" />
              <button aria-label="Bigger pot" @click="step('potSize', 1)">+</button>
            </span>
          </label>
          <label class="num">
            <span>Recipe level <small class="muted">(typical)</small></span>
            <span class="stepper">
              <button aria-label="Lower recipe level" @click="step('recipeLevel', -1)">−</button>
              <input v-model.number="recipeLevel" type="number" :min="RECIPE_LEVEL_RANGE[0]" :max="RECIPE_LEVEL_RANGE[1]" />
              <button aria-label="Higher recipe level" @click="step('recipeLevel', 1)">+</button>
            </span>
          </label>
        </div>
      </div>

      <img v-if="scene" class="scene" :src="scene" :alt="`Snorlax on ${week.area.name}`" />
      <img v-else class="scene sticker fallback" :src="bearUrl('snorlax')" alt="Snorlax" />
    </section>

    <!-- ======== the team ======== -->
    <section v-if="week.missing" class="card note">
      <p>{{ week.missing }}</p>
    </section>

    <section v-else-if="week.status === 'error'" class="card note">
      <p>Something went wrong while planning: {{ week.error }}</p>
    </section>

    <section v-else-if="!shown" class="card note">
      <p>Trying teams from your {{ den.entries.length }} Pokémon…</p>
      <span class="progress"><span :style="{ width: `${Math.round(week.progress * 100)}%` }" /></span>
    </section>

    <section v-else :class="['card', 'team', { stale: busy }]">
      <header>
        <div>
          <p class="muted small">{{ week.custom ? 'Your swap' : 'Suggested team' }} · {{ week.area.name }}</p>
          <h2>{{ k(shown.week.total) }} <small>strength a week</small></h2>
          <p v-if="week.custom" class="custom">
            {{ versusPlan >= 0 ? `${k(versusPlan)} more` : `${k(-versusPlan)} less` }} than the suggestion ({{ signedK(versusPlan) }},
            {{ share(Math.abs(versusPlan), week.plan!.week.total) }}).
            <button class="btn small" @click="week.backToPlan()">Back to the suggestion</button>
          </p>
        </div>
        <div v-if="week.status === 'planning'" class="planning">
          <span class="muted small">Replanning…</span>
          <span class="progress"><span :style="{ width: `${Math.round(week.progress * 100)}%` }" /></span>
        </div>
      </header>

      <div class="split">
        <div v-for="t in totals" :key="t.key" :class="['part', t.key]">
          <span class="muted small">{{ t.label }}</span>
          <strong>{{ k(t.value) }}</strong>
          <span class="bar"><span :style="{ width: share(t.value, shown.week.total) }" /></span>
        </div>
      </div>
      <p v-if="shown.week.dishes.length" class="dishes muted small">
        Cooks
        <template v-for="(d, i) in shown.week.dishes.slice(0, 3)" :key="d.name">
          {{ i ? ', ' : '' }}<b>{{ d.perWeek.toFixed(1) }} × {{ d.name }}</b>
        </template>
        a week.
      </p>

      <ul class="members">
        <li v-for="r in rows" :key="r.id" :class="{ locked: week.locked.includes(r.id) }">
          <img class="sprite" :src="spriteUrl(entry(r.id)!.build.species)" alt="" width="56" height="56" />
          <div class="who">
            <strong>
              {{ entryLabel(entry(r.id)!) }}
              <span v-if="entry(r.id)!.nickname" class="muted lvl">{{ speciesOf(r.id).displayName }} Lv. {{ entry(r.id)!.build.level }}</span>
            </strong>
            <span class="why">
              <span :class="['role', r.role.toLowerCase()]">{{ r.role }}</span>
              <span v-if="favourites.has(speciesOf(r.id).berry.name)" class="fav">
                {{ mainFavourite === speciesOf(r.id).berry.name ? '★ Main favourite' : '♥ Favourite berry' }}
              </span>
              <span v-if="r.boost > shown.week.total * 0.03" class="boost" title="Strength the rest of the team makes thanks to it">
                Boosts the team {{ signedK(r.boost) }}
              </span>
            </span>
            <span class="muted small">
              Berries {{ k(r.member.berryStrength) }}
              <template v-if="r.member.skillStrength >= 1"> · skill {{ k(r.member.skillStrength) }}</template>
              · {{ r.member.skillProcsPerDay.toFixed(1) }} skills a day
              <template v-if="r.ingredients.main.length">
                · ingredients
                <template v-for="(ing, i) in r.ingredients.main" :key="ing.longName">{{ i ? ', ' : ' ' }}{{ Math.round(ing.perWeek) }} {{ ing.longName }}</template>
                <template v-if="r.ingredients.others"> and {{ r.ingredients.others }} more kinds</template>
              </template>
            </span>
          </div>
          <img class="berry-icon" :src="berryIconUrl(speciesOf(r.id).berry.name)" :alt="berryLabel(speciesOf(r.id).berry)" width="30" height="30" />
          <div class="adds" title="What the team would lose without it, per week">
            <strong>{{ signedK(r.reason.adds) }}</strong>
            <span class="muted small">a week</span>
          </div>
          <div class="row-actions">
            <button
              :class="['btn', 'small', { on: week.locked.includes(r.id) }]"
              :aria-pressed="week.locked.includes(r.id)"
              :title="week.locked.includes(r.id) ? 'Unlock: the planner may replace it' : 'Lock: always keep it in the team'"
              @click="week.toggleLock(r.id)"
            >
              {{ week.locked.includes(r.id) ? '🔒 Locked' : 'Lock' }}
            </button>
            <button class="btn small" :disabled="busy" @click="startSwap(r.id)">Swap…</button>
            <button class="btn small ghost" title="Leave it out of this week's plans" @click="week.toggleExclude(r.id)">Leave out</button>
          </div>
          <div v-if="swapping === r.id" class="swap">
            <input v-model="swapSearch" class="search" type="search" placeholder="Swap in… (search the Den)" />
            <div class="choices">
              <button v-for="e in swapChoices" :key="e.id" class="choice" @click="doSwap(r.id, e.id)">
                <img :src="spriteUrl(e.build.species)" alt="" width="28" height="28" />
                {{ entryLabel(e) }}
              </button>
              <p v-if="!swapChoices.length" class="muted small">Nothing matches.</p>
            </div>
          </div>
        </li>
      </ul>

      <div v-if="!week.custom && week.plan?.bench.length" class="bench">
        <h4>Close calls</h4>
        <p class="muted small">The next best, each in place of {{ entryLabel(entry(week.plan.bench[0]!.replaces)!) }}, the member the team needs least.</p>
        <ul>
          <li v-for="b in week.plan.bench" :key="b.id">
            <img :src="spriteUrl(entry(b.id)!.build.species)" alt="" width="32" height="32" />
            <span>{{ entryLabel(entry(b.id)!) }}</span>
            <span class="muted">{{ signedK(b.change) }} a week</span>
            <button class="btn small" :disabled="busy" @click="doSwap(b.replaces, b.id)">Try it</button>
          </li>
        </ul>
      </div>

      <div v-if="week.excluded.length" class="excluded muted small">
        Left out this week:
        <button v-for="id in week.excluded" :key="id" class="link" title="Bring it back" @click="week.toggleExclude(id)">{{ entryLabel(entry(id)!) }} ×</button>
      </div>

      <p class="foot muted small">
        Each team is simulated day by day with Neroli's Lab's team simulator: energy, skills, favourite berries and cooking with
        a pot of {{ potSize }} and every recipe at Lv. {{ recipeLevel }}. Members are at their Den level, and you sleep
        {{ settings.sleep.bedtime }}–{{ settings.sleep.wakeup }} (Settings). Teams are compared over 6 weeks; this one is
        reported over 50.
      </p>
    </section>
  </div>
</template>

<style scoped>
.stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
.week {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 320px);
  gap: 28px;
  padding: 22px;
  align-items: start;
}
h3 {
  font-size: 15px;
  margin: 16px 0 8px;
}
h3:first-child {
  margin-top: 0;
}
h3 small {
  font-weight: 600;
  font-size: 12px;
}
.chips-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.pill {
  border: 1px solid var(--line);
  background: var(--surface-2);
  border-radius: 999px;
  padding: 6px 13px;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--muted);
}
.pill:hover {
  color: var(--text);
}
.pill.on {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-ink);
}
.pill.expert:not(.on) {
  border-style: dashed;
}
.berry-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.berry {
  border: 2px solid transparent;
  background: var(--surface-2);
  border-radius: 12px;
  padding: 3px;
}
.berry:hover:not(:disabled) {
  border-color: var(--line);
}
.berry.on {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 25%, var(--surface-2));
}
.berry.off {
  opacity: 0.3;
}
.berries {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.berries li {
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--surface-2);
  border-radius: 999px;
  padding: 3px 14px 3px 4px;
  font-size: 14px;
  font-weight: 700;
}
.numbers {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-top: 16px;
}
.num {
  display: grid;
  gap: 4px;
  font-size: 12px;
  font-weight: 800;
  color: var(--muted);
}
.stepper {
  display: inline-flex;
  border: 1px solid var(--line);
  border-radius: 12px;
  overflow: hidden;
  background: var(--surface-2);
}
.stepper button {
  border: 0;
  background: none;
  width: 32px;
  font-size: 18px;
  color: var(--muted);
}
.stepper button:hover {
  color: var(--text);
}
.stepper input {
  width: 52px;
  border: 0;
  background: transparent;
  text-align: center;
  font-size: 17px;
  font-weight: 800;
  color: var(--text);
  outline: none;
  -moz-appearance: textfield;
}
.stepper input::-webkit-inner-spin-button {
  -webkit-appearance: none;
}
.scene {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 20px;
  border: 3px solid var(--text);
  box-shadow: 0 10px 24px rgb(0 0 0 / 0.4);
}
.scene.fallback {
  object-fit: contain;
  border: 0;
  box-shadow: none;
  padding: 30px;
}
p {
  margin: 0;
  font-size: 14px;
}
.small {
  font-size: 12px;
}
.note {
  padding: 18px 20px;
  display: grid;
  gap: 10px;
}
.progress {
  display: block;
  height: 8px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
  min-width: 160px;
}
.progress span {
  display: block;
  height: 100%;
  background: var(--accent);
  transition: width 0.2s;
}
.team {
  padding: 18px 20px;
}
.team.stale .members,
.team.stale .split {
  opacity: 0.6;
}
.team header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}
.team h2 {
  font-size: 28px;
  margin: 2px 0 4px;
}
.team h2 small {
  font-size: 14px;
  color: var(--muted);
  font-weight: 700;
}
.custom {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.planning {
  display: grid;
  gap: 4px;
  justify-items: end;
}
.btn.small {
  padding: 4px 10px;
  font-size: 12px;
}
.btn.on {
  border-color: var(--accent);
  color: var(--accent);
}
.split {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 14px 0 6px;
}
.part {
  display: grid;
  gap: 3px;
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--surface-2);
}
.part strong {
  font-size: 18px;
}
.bar {
  height: 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--text) 10%, transparent);
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
}
.part.berries .bar span {
  background: var(--spec-berry);
}
.part.skills .bar span {
  background: var(--spec-skill);
}
.part.cooking .bar span {
  background: var(--spec-ingredient);
}
.dishes {
  margin: 6px 0 10px;
}
.members {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.members li {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr) 32px 84px auto;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-radius: 14px;
  background: var(--surface-2);
  border: 1px solid transparent;
}
.members li.locked {
  border-color: var(--accent);
}
.sprite {
  width: 56px;
  height: 56px;
}
.who {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.lvl {
  font-size: 12px;
  font-weight: 700;
  margin-left: 4px;
}
.why {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.role,
.fav,
.boost {
  font-size: 11px;
  font-weight: 800;
  padding: 1px 8px;
  border-radius: 999px;
}
.role.berries {
  background: color-mix(in srgb, var(--spec-berry) 22%, transparent);
  color: var(--spec-berry);
}
.role.ingredients {
  background: color-mix(in srgb, var(--spec-ingredient) 22%, transparent);
  color: var(--spec-ingredient);
}
.role.skill {
  background: color-mix(in srgb, var(--spec-skill) 22%, transparent);
  color: var(--spec-skill);
}
.fav {
  background: color-mix(in srgb, #f27a9b 22%, transparent);
  color: #ff9db8;
}
.boost {
  background: color-mix(in srgb, var(--accent) 20%, transparent);
  color: var(--accent);
}
.adds {
  display: grid;
  text-align: right;
}
.adds strong {
  font-size: 17px;
}
.row-actions {
  display: flex;
  gap: 6px;
}
.swap {
  grid-column: 1 / -1;
  display: grid;
  gap: 8px;
  padding-top: 6px;
}
.search {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 8px 10px;
  color: var(--text);
  outline: none;
}
.search:focus {
  border-color: var(--accent);
}
.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 180px;
  overflow: auto;
}
.choice {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: 999px;
  padding: 2px 12px 2px 3px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}
.choice:hover {
  border-color: var(--accent);
}
.bench {
  margin-top: 16px;
}
h4 {
  font-size: 14px;
  margin: 0 0 4px;
}
.bench ul {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: grid;
  gap: 4px;
}
.bench li {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 10px;
  font-size: 13.5px;
  font-weight: 700;
}
.excluded {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.link {
  border: 0;
  background: none;
  color: var(--accent);
  font-weight: 800;
  padding: 0;
}
.foot {
  margin-top: 14px;
}
</style>
