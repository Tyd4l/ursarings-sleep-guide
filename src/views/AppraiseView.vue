<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import HostBanner from '@/components/HostBanner.vue';
import MoonGrade from '@/components/MoonGrade.vue';
import NatureGrid from '@/components/NatureGrid.vue';
import SpeciesPicker from '@/components/SpeciesPicker.vue';
import SubskillSlots from '@/components/SubskillSlots.vue';
import { bearUrl, berryIconUrl, ingredientIconUrl } from '@/data/assets';
import { berryLabel, formatInterval } from '@/data/game';
import { GRADES, gradeLabel } from '@/data/grades';
import { lineRoot } from '@/data/lines';
import { natureByName } from '@/data/traits';
import { EMPTY_SLOT, INGREDIENT_UNLOCK_LEVELS, snapshotOf, type Metric, type SeedOption } from '@/engine';
import { TEAM_BOOSTERS, teamBoostsOf, verdictFor, type Verdict } from '@/engine/verdict';
import { useAppraise } from '@/stores/appraise';
import { entryLabel, useDen } from '@/stores/den';
import { useSettings } from '@/stores/settings';

const draft = useAppraise();
const den = useDen();
const settings = useSettings();
const route = useRoute();
const router = useRouter();
const { species, level, nature, subskills, ingredients, skillLevel, nickname, notes } = storeToRefs(draft);
const picker = ref<InstanceType<typeof SpeciesPicker> | null>(null);
const levelInput = ref<HTMLInputElement | null>(null);
const saved = ref<{ id: string; label: string; updated: boolean } | null>(null);

// Opened from the Den to edit an entry: /appraise?edit=<id>
watch(
  () => route.query.edit,
  (id) => {
    if (typeof id !== 'string') return;
    const entry = den.find(id);
    if (entry && draft.editingId !== id) draft.loadFrom(entry);
    saved.value = null;
    router.replace({ query: {} });
  },
  { immediate: true },
);
onMounted(() => {
  if (!species.value) picker.value?.focus();
});

function onPick(name: string) {
  draft.pickSpecies(name);
  saved.value = null;
  setTimeout(() => levelInput.value?.select(), 0);
}
const step = (field: 'level' | 'skillLevel', d: number, max: number) => {
  draft[field] = Math.min(max, Math.max(1, (Number(draft[field]) || 1) + d));
};

const METRIC_LABEL: Record<Metric, string> = { berry: 'Berry strength', ingredient: 'Ingredient value', skill: 'Skill output' };
const fmt = (x: number, digits = 1) => x.toLocaleString('en-US', { maximumFractionDigits: digits });
const pct = (x: number) => `${x >= 99.95 ? '100' : x.toFixed(x >= 10 ? 0 : 1)}%`;
const signed = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(Math.abs(x) < 0.1 ? 1 : 0)}%`;
const points = (x: number) => (x < 0.05 ? '±0' : `+${x.toFixed(x >= 10 ? 0 : 1)}`);

const rating = computed(() => draft.appraisal?.rating ?? null);
const lifts = computed(() => (draft.appraisal?.factors ?? []).filter((f) => f.effect > 0));
const holds = computed(() => (draft.appraisal?.factors ?? []).filter((f) => f.effect < 0).reverse());
const SHORT_STAT: Record<string, string> = { speed: 'Speed', ingredient: 'Ingredients', skill: 'Skill', energy: 'Energy', exp: 'EXP' };
const factorLabel = (f: { kind: string; name: string }) => {
  if (f.kind !== 'nature') return f.name;
  const n = natureByName(f.name);
  return n ? `${f.name} (↑ ${SHORT_STAT[n.positiveModifier]}, ↓ ${SHORT_STAT[n.negativeModifier]})` : f.name;
};

// How it compares with its line in the Den (the entry being edited is left out).
const lineName = computed(() => (species.value ? `${lineRoot(species.value)?.displayName ?? ''} line` : ''));
const verdict = computed<Verdict | null>(() => {
  if (!rating.value || !species.value || draft.status !== 'done') return null;
  const line = den.lineOf(species.value);
  const others = (line?.entries ?? [])
    .filter((e) => e.id !== draft.editingId)
    .map((e) => ({ id: e.id, label: entryLabel(e), grade: e.grade, teamBoosts: e.grade ? teamBoostsOf(e.build, e.grade.targetLevel) : [] }));
  const teamBoosts = draft.build ? teamBoostsOf(draft.build, rating.value.targetLevel) : [];
  return verdictFor({ ...snapshotOf(rating.value, draft.appraisalKey ?? ''), teamBoosts }, others);
});
const ROLE_LABEL: Record<Metric, string> = { berry: 'berry', ingredient: 'ingredient', skill: 'skill' };
/** "Helping Bonus helps" / "Helping Bonus and Energy Recovery Bonus help". */
const boostsText = computed(() => {
  const boosts = draft.build && rating.value ? teamBoostsOf(draft.build, rating.value.targetLevel) : [];
  return `${boosts.join(' and ')} ${boosts.length > 1 ? 'help' : 'helps'}`;
});
const helpsTeam = (name: string) => TEAM_BOOSTERS.includes(name);

// Eureka Seed advice (Mew, Darkrai…).
const seeds = computed(() => draft.appraisal?.seeds ?? null);
const bestSeed = computed(() => {
  const top = seeds.value?.options[0];
  return top && top.gain >= 0.05 ? top : null;
});
const seedLabel = (o: SeedOption) =>
  o.action === 'fill'
    ? `Fill the Lv. ${o.unlockLevel} ${o.target} slot`
    : `Re-roll ${o.current ?? `the Lv. ${o.unlockLevel} ${o.target}`} (Lv. ${o.unlockLevel})`;

async function save() {
  const b = draft.build;
  if (!b || !rating.value) return;
  const grade = draft.appraisalKey === den.gradeKey ? snapshotOf(rating.value, den.gradeKey) : undefined;
  const extras = { nickname: nickname.value.trim() || undefined, notes: notes.value.trim() || undefined };
  let id = draft.editingId;
  if (id) den.update(id, { build: b, ...extras, grade });
  else id = den.add(b, extras, grade);
  const entry = den.find(id)!;
  saved.value = { id, label: entryLabel(entry), updated: Boolean(draft.editingId) };
  draft.reset();
  await nextTick(); // the species box appears once the cleared form has rendered
  picker.value?.focus();
}
async function discard() {
  draft.reset();
  saved.value = null;
  await nextTick();
  picker.value?.focus();
}
</script>

<template>
  <div class="appraise">
    <!-- ======== the catch ======== -->
    <section class="card form">
      <h2 v-if="draft.editingId" class="editing">Editing a Den entry <button class="btn small" @click="discard">Stop editing</button></h2>
      <SpeciesPicker ref="picker" :model-value="species" @pick="onPick" @clear="species = null" />

      <template v-if="draft.mon">
        <div class="row">
          <label class="num">
            <span>Level</span>
            <span class="stepper">
              <button aria-label="Level down" @click="step('level', -1, 100)">−</button>
              <input ref="levelInput" v-model.number="level" type="number" min="1" max="100" />
              <button aria-label="Level up" @click="step('level', 1, 100)">+</button>
            </span>
          </label>
          <label class="num">
            <span>Skill level <small class="muted">(as shown)</small></span>
            <span class="stepper">
              <button aria-label="Skill level down" @click="step('skillLevel', -1, draft.mon.skill.maxLevel)">−</button>
              <input v-model.number="skillLevel" type="number" min="1" :max="draft.mon.skill.maxLevel" />
              <button aria-label="Skill level up" @click="step('skillLevel', 1, draft.mon.skill.maxLevel)">+</button>
            </span>
          </label>
          <p class="muted small skill">{{ draft.mon.skill.name }}, max Lv. {{ draft.mon.skill.maxLevel }}</p>
        </div>

        <p v-if="draft.eureka" class="eureka-note">
          <strong>🌱 {{ draft.mon.displayName }} grows through Eureka Seeds.</strong> Its slots start empty, and each seed fills or
          re-rolls one, lower slots first. Enter what it has now and leave the rest empty: it's graded against fully seeded
          {{ draft.mon.displayName }}, with advice on where your next seed does the most.
        </p>

        <h3>Nature</h3>
        <NatureGrid v-model="nature" :specialty="draft.mon.specialty" />

        <h3>
          Subskills
          <small class="muted">· {{ draft.eureka ? 'the ones seeded so far' : 'solid slots count at the grading level' }} (Lv. {{ draft.gradeLevel }})</small>
        </h3>
        <SubskillSlots v-model="subskills" :level="level || 1" :grade-level="draft.gradeLevel" :empty-label="draft.eureka ? 'not seeded' : 'empty'" />

        <h3>Ingredients <small class="muted">· {{ draft.eureka ? 'the ones seeded so far' : 'all three show on the summary screen, locked ones greyed out' }}</small></h3>
        <div
          v-for="(unlock, slot) in INGREDIENT_UNLOCK_LEVELS"
          :key="unlock"
          :class="['ing-row', { later: (level || 1) < unlock, beyond: unlock > draft.gradeLevel }]"
          :title="unlock > draft.gradeLevel ? `Unlocks at Lv. ${unlock}: beyond the grading level` : (level || 1) < unlock ? `Unlocks at Lv. ${unlock}` : undefined"
        >
          <span class="lv">Lv. {{ unlock }}</span>
          <button v-if="draft.eureka && slot > 0" :class="['ing', 'none', { on: ingredients[slot] === EMPTY_SLOT }]" @click="ingredients[slot] = EMPTY_SLOT">
            Not seeded
          </button>
          <button
            v-for="(opt, i) in draft.options?.[slot] ?? []"
            :key="i"
            :class="['ing', { on: ingredients[slot] === i }]"
            :title="`${opt.ingredient.longName} ×${opt.amount}`"
            @click="ingredients[slot] = i"
          >
            <img :src="ingredientIconUrl(opt.ingredient.longName)" alt="" width="26" height="26" />
            <!-- The short name ("Soybean", "Ginger") keeps a row of three on one line; the icon and tooltip say the rest. -->
            {{ opt.ingredient.name }} ×{{ opt.amount }}
          </button>
        </div>

        <div class="row extras">
          <label class="text">
            <span>Nickname <small class="muted">(optional)</small></span>
            <input v-model="nickname" type="text" maxlength="40" />
          </label>
          <label class="text grow">
            <span>Notes <small class="muted">(optional)</small></span>
            <input v-model="notes" type="text" maxlength="200" />
          </label>
        </div>
      </template>
    </section>

    <!-- ======== the verdict ======== -->
    <aside class="result">
      <div v-if="saved" class="card saved" role="status">
        <strong>{{ saved.updated ? 'Updated' : 'Saved to the Den' }}: {{ saved.label }}</strong>
        <RouterLink to="/den" class="link">See the Den</RouterLink>
      </div>

      <HostBanner v-if="!rating" :src="bearUrl('pangoro')" alt="Pangoro">
        <h2>Show me the new recruit.</h2>
        <p v-if="draft.status === 'grading'">Sizing it up against every way it could have rolled…</p>
        <p v-else-if="draft.status === 'error'">Something went wrong: {{ draft.error }}</p>
        <p v-else>{{ draft.missing[0] ?? '' }}</p>
      </HostBanner>

      <section v-if="rating" :class="['card', 'grade', { stale: draft.status === 'grading' }]">
        <header>
          <MoonGrade :grade="rating.grade" :size="72" />
          <div>
            <p class="muted small">Graded at Lv. {{ rating.targetLevel }}</p>
            <h2>{{ gradeLabel(rating.grade) }}</h2>
            <p>
              Beats <strong>{{ pct(rating.percentile) }}</strong> of {{ seeds ? 'fully seeded' : 'possible' }} {{ draft.mon?.displayName }}
              <span v-if="!seeds" class="muted">· {{ GRADES.find((g) => g.key === rating!.grade)?.meaning }}</span>
            </p>
          </div>
          <span v-if="draft.status === 'grading'" class="spinner" aria-label="Updating" />
        </header>

        <div class="metrics">
          <div v-for="m in (['berry', 'ingredient', 'skill'] as Metric[])" :key="m" :class="['metric', { focus: rating.focus.includes(m) }]">
            <span class="name">{{ METRIC_LABEL[m] }}<span v-if="rating.focus.includes(m)" class="tag">graded</span></span>
            <span class="bar"><span :style="{ width: `${rating.metrics[m].percentile}%` }" /></span>
            <span class="val">{{ pct(rating.metrics[m].percentile) }}</span>
          </div>
        </div>

        <div v-if="lifts.length || holds.length" class="factors">
          <div v-if="lifts.length">
            <h4>Lifts it</h4>
            <span
              v-for="f in lifts"
              :key="f.name"
              class="factor up"
              :title="helpsTeam(f.name) ? 'Its own share. It speeds up every teammate as well, which the grade doesn\'t count.' : undefined"
              >{{ factorLabel(f) }} <b>{{ signed(f.effect) }}</b><span v-if="helpsTeam(f.name)" class="team-note">+ teammates</span></span
            >
          </div>
          <div v-if="holds.length">
            <h4>Holds it back</h4>
            <span v-for="f in holds" :key="f.name" class="factor down">{{ factorLabel(f) }} <b>{{ signed(f.effect) }}</b></span>
          </div>
        </div>

        <h4>A day at Lv. {{ rating.targetLevel }}</h4>
        <dl class="day">
          <div><dt>Helps every</dt><dd>{{ formatInterval(rating.production.helpInterval) }}</dd></div>
          <div><dt>Helps / day</dt><dd>{{ fmt(rating.production.helpsPerDay) }}</dd></div>
          <div>
            <dt>Berries / day</dt>
            <dd>
              <img :src="berryIconUrl(rating.production.berry.name)" :alt="berryLabel({ name: rating.production.berry.name, value: 0, type: '' })" width="20" height="20" />
              {{ fmt(rating.production.berry.perDay) }} <span class="sub">· {{ fmt(rating.production.berry.strengthPerDay, 0) }}</span>
            </dd>
          </div>
          <div><dt>Skill / day</dt><dd>{{ fmt(rating.production.skill.triggersPerDay, 2) }} <span class="sub">Lv. {{ rating.production.skill.level }}</span></dd></div>
        </dl>
        <div class="ings">
          <span v-for="i in rating.production.ingredients.filter((x) => x.perDay >= 0.05)" :key="i.longName" class="ing small" :title="i.longName">
            <img :src="ingredientIconUrl(i.longName)" alt="" width="22" height="22" />{{ fmt(i.perDay) }}
          </span>
        </div>

        <div v-if="seeds" class="seeds">
          <h4>Your next Eureka Seed</h4>
          <p v-if="bestSeed">
            Best use: <strong>{{ seedLabel(bestSeed) }}</strong>, from {{ pct(seeds.score) }} to {{ pct(bestSeed.expected) }} on average.
          </p>
          <p v-else>No seed changes anything at Lv. {{ rating.targetLevel }}: it's worth more as 40 candies.</p>
          <table>
            <thead>
              <tr>
                <th>Seed</th>
                <th class="fig">Gain</th>
                <th class="fig" title="Share of the picks it can draw that beat what it has now">Helps</th>
                <th>Best pick</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="o in seeds.options" :key="`${o.action}${o.target}${o.slot}`" :class="{ dim: o.beyondGrade || o.gain < 0.05 }">
                <td>{{ seedLabel(o) }}<span v-if="o.beyondGrade" class="muted"> · counts from Lv. {{ o.unlockLevel }}</span></td>
                <td class="fig">{{ points(o.gain) }}</td>
                <td class="fig">{{ pct(o.chanceBetter * 100) }}</td>
                <td>{{ o.bestPick }}</td>
              </tr>
            </tbody>
          </table>
          <p class="muted small">
            Gains are in grade points, averaged over every pick a seed can draw, each equally likely. A re-roll shows its pick
            before you confirm, so re-rolls assume you'd keep the better one. A seed can also become 40 candies.
          </p>
        </div>

        <div v-if="verdict" :class="['verdict', verdict.kind]">
          <template v-if="verdict.kind === 'first'"><strong>Keep it.</strong> It's the first of the {{ lineName }} in your Den.</template>
          <template v-else-if="verdict.kind === 'replace'">
            <strong>Upgrade.</strong> Better than your best, {{ verdict.versus!.label }} ({{ pct(verdict.versus!.percentile) }}).
          </template>
          <template v-else-if="verdict.kind === 'even'">
            <strong>About even</strong> with {{ verdict.versus!.label }} ({{ pct(verdict.versus!.percentile) }}): keep whichever you like.
          </template>
          <template v-else-if="verdict.kind === 'role' && verdict.role === 'team'">
            <strong>Keep as your team booster.</strong> Its {{ boostsText }} every teammate, which its grade doesn't count,
            <template v-if="verdict.versus">and it boosts more than your current one, {{ verdict.versus.label }} ({{ pct(verdict.versus.percentile) }}).</template>
            <template v-else>and nothing else in your {{ lineName }} boosts the team.</template>
          </template>
          <template v-else-if="verdict.kind === 'role'">
            <strong>Keep as your {{ ROLE_LABEL[verdict.role as Metric] }} build.</strong> Better at it than {{ verdict.versus!.label }}
            ({{ pct(verdict.versus!.percentile) }}).
          </template>
          <template v-else>
            <strong>Candy material.</strong> {{ verdict.versus!.label }} is better ({{ pct(verdict.versus!.percentile) }} vs
            {{ pct(rating.percentile) }}).
          </template>
        </div>

        <div class="actions">
          <button class="btn primary" :disabled="!draft.build || draft.status !== 'done'" @click="save">
            {{ draft.editingId ? 'Update in the Den' : 'Save to the Den' }}
          </button>
          <button class="btn" @click="discard">Discard</button>
        </div>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.appraise {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}
.card {
  padding: 18px 20px;
}
.form h3 {
  font-size: 15px;
  margin: 18px 0 8px;
}
.form h3 small {
  font-weight: 600;
  font-size: 12px;
}
.editing {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
  color: var(--accent);
  margin-bottom: 12px;
}
.btn.small {
  padding: 4px 10px;
  font-size: 12px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 14px;
  margin-top: 16px;
}
.num,
.text {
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
.skill {
  margin: 0 0 8px;
}
.small {
  font-size: 12px;
}
.ing-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
}
.ing-row .ing {
  white-space: nowrap;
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
  gap: 4px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  border-radius: 999px;
  padding: 2px 12px 2px 3px;
  font-size: 13px;
  font-weight: 700;
}
.ing.on {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 22%, var(--surface-2));
}
.ing.small {
  padding: 1px 9px 1px 2px;
  font-size: 12.5px;
}
.ing.none {
  padding: 5px 12px;
  color: var(--muted);
}
/* Slots not unlocked yet: picked like the others, shown dimmer (the game greys them out). */
.ing-row.later .ing.on {
  opacity: 0.7;
}
.ing-row.beyond .lv {
  opacity: 0.6;
}
.eureka-note {
  margin: 14px 0 0;
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 13px;
  background: color-mix(in srgb, var(--spec-berry) 12%, var(--surface-2));
  border-left: 4px solid var(--spec-berry);
}
.seeds table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}
.seeds th {
  text-align: left;
  font-size: 11px;
  color: var(--muted);
  font-weight: 700;
  padding: 0 6px 4px 0;
}
.seeds td {
  padding: 4px 6px 4px 0;
  border-top: 1px solid var(--line);
}
.seeds th.fig {
  text-align: right;
}
.seeds td.fig {
  text-align: right;
  white-space: nowrap;
  font-weight: 800;
}
.seeds tr.dim td {
  color: var(--muted);
  font-weight: 600;
}
.seeds p {
  margin: 0 0 8px;
  font-size: 13.5px;
}
.seeds p.small {
  margin: 8px 0 0;
  font-size: 11.5px;
}
.extras .text input {
  background: var(--surface-2);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 8px 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  outline: none;
}
.extras .grow {
  flex: 1;
}
.extras .grow input {
  width: 100%;
}
.result {
  position: sticky;
  top: 16px;
  display: grid;
  gap: 14px;
}
.saved {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  border-color: var(--spec-berry);
}
.link {
  color: var(--accent);
  font-weight: 800;
}
.grade header {
  display: flex;
  align-items: center;
  gap: 16px;
}
.grade h2 {
  font-size: 26px;
}
.grade header p {
  margin: 2px 0 0;
}
.grade.stale > :not(header) {
  opacity: 0.55;
}
.spinner {
  margin-left: auto;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 3px solid var(--line);
  border-top-color: var(--accent);
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
.metrics {
  display: grid;
  gap: 6px;
  margin: 16px 0 4px;
}
.metric {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr) 48px;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--muted);
}
.metric.focus {
  color: var(--text);
  font-weight: 800;
}
.metric .tag {
  margin-left: 6px;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--accent);
  color: var(--accent-ink);
}
.bar {
  height: 8px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
}
.metric:not(.focus) .bar span {
  background: var(--muted);
}
.val {
  text-align: right;
}
h4 {
  font-size: 13px;
  margin: 14px 0 6px;
}
.factors {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}
.factor {
  display: inline-flex;
  gap: 6px;
  margin: 0 6px 6px 0;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 700;
}
.factor.up {
  background: color-mix(in srgb, var(--spec-berry) 20%, transparent);
  color: var(--spec-berry);
}
.team-note {
  font-weight: 600;
  opacity: 0.8;
}
.factor.down {
  background: color-mix(in srgb, #e46a6a 20%, transparent);
  color: #ff9a9a;
}
.day {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin: 0 0 8px;
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--surface-2);
}
dt {
  font-size: 11px;
  color: var(--muted);
}
dd {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 800;
}
.sub {
  font-size: 11px;
  color: var(--muted);
  font-weight: 600;
}
.ings {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.verdict {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 14px;
  font-size: 14px;
  background: var(--surface-2);
  border-left: 4px solid var(--accent);
}
.verdict.replace,
.verdict.first {
  border-left-color: var(--spec-berry);
}
.verdict.release {
  border-left-color: #e46a6a;
}
.verdict.role {
  border-left-color: var(--spec-skill);
}
.actions {
  display: flex;
  gap: 8px;
  margin-top: 14px;
}
</style>
