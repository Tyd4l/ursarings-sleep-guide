# Ursaking's Sleep Guide — Build Plan

*Drafted 2026-12-11, updated the same day with your answers. A personal, ad-free Pokémon Sleep companion: appraise new catches, keep the best of each evolution line, and plan the weekly team. For personal use only; never sold.*

**Decided:** runs on Android (Chrome); app text in English, matching the game's English names; Claude builds and you test on the phone; hosted on GitHub Pages, like Tineful; grading and layout are our own, not a copy of RaenonX.

---

## 1. Scope

**In scope, by priority**

1. **Appraise a catch.** Enter what the game shows on a new Pokémon's summary screen and get a verdict.
2. **The Den (your Box).** The Pokémon you keep, grouped by evolution line, with the current best of each line marked.
3. **Weekly team planner.** Pick the island, this week's favorite berries and the dish type, and get a ranked team of 5 from your Den.
4. **Light reference.** Species pages, natures, subskills and islands.

**Out of scope for now:** sleep tracking, news and event feeds, accounts, social features and ads.

---

## 2. How it's built

| Choice | Pick | Why |
|---|---|---|
| App type | Installable web app (PWA) | On Android, Chrome installs it as a real app: it gets an icon in the app drawer, opens without the browser bar and works offline. There's no app store. If you ever want an actual APK file, the same app can be wrapped later (Trusted Web Activity or Capacitor). |
| Language and framework | TypeScript, Vue 3, Vite | Neroli's Lab, the main reference, is TypeScript and Vue, so its math ports almost line for line. |
| Offline and install | `vite-plugin-pwa` | Service worker and manifest. |
| Storage | IndexedDB on the phone (via Dexie) | Your Den never leaves the device. JSON export and import cover backups and moving to a new phone. |
| Tests | Vitest | The production math is checked against reference numbers. |
| Hosting | GitHub Pages, deployed by a GitHub Actions workflow on every push | You already know it from Tineful, and it gives the HTTPS a PWA needs to install. On a free GitHub account the repo must be public, and the site always is. That's fine here, because your Den lives only on your phone: the public part is code, game data and sprites, like any community tool. Cloudflare Pages would only matter if you later want the site itself behind a login. |
| Tooling | Node.js LTS (installed in Phase 0) | It isn't on this PC yet. It's needed to build the app. |

**Project layout** (as built in step 0)

```
vendor/nerolis-lab-common/   Neroli's Lab's common/src (unmodified, minus tests), pinned in SOURCE.json,
                             built to one ES module + type declarations (dist/, not committed)
scripts/sync-nerolis-lab.mjs re-copies it at the pinned (or latest) commit
scripts/build-vendor.mjs     builds it (runs automatically before dev, test and build)
scripts/build-sprites.mjs    PokéAPI renders + Handpicked Artworks → public/ (webp)
public/                      sprites, icons, bear hosts, Sleep scenes, app icons
src/data/                    game.ts (the app's only door to game data), assets.ts, grades.ts
src/engine/                  (step 1) help interval, chances, carry limit, strength,
                             production per day, rating sampler, team scoring
src/db/                      (step 2) Dexie schema, backup export/import
src/stores/                  Pinia stores: settings (theme); den and weekly plan later
src/views/                   Appraise, Den, Team, Dex, Settings
src/styles/                  themes.css (six bear themes), base.css (sticker treatment, chips)
sw/sw.ts                     service worker: precaches the whole app for offline use
tests/                       data and image checks
```

Rather than converting Neroli's Lab's data to JSON, the app imports their code directly. That gives us their data *and* their tested formulas, and updates are a re-copy plus a diff review. Their `ISLANDS`, `EXPERT_ISLANDS`, `BASE_FAVORED_BERRY_MULTIPLIER` and `EXPERT_MODE_*` exports cover most of the "still to research" list in section 3.

---

## 3. Game data and mechanics

Pokémon Sleep doesn't publish its formulas. The community has worked them out, so the app builds on that work.

| Source | Use |
|---|---|
| Neroli's Lab: `github.com/nerolis-lab/nerolis-lab` (Apache-2.0, TypeScript, last commit 2026-12-07) | Primary source. Data: species, berries, ingredients, main skills, natures, subskills and recipes under `common/src/types/…`. Math: calculation utilities under `common/src/utils/…`. We keep their LICENSE and NOTICE in our repo, as Apache-2.0 requires. |
| Serebii's Pokémon Sleep section | Cross-check for natures, subskills, research areas and favorite berries. |
| Official notices: `pokemonsleep.net/en/news` | Shows when the data needs a resync. |
| RaenonX Pokémon Sleep Wiki (`pks.raenonx.cc`) | Manual cross-check of ratings only. Its site code isn't public, so nothing is copied from it. |
| PokéAPI | Sprites for every species (see section 6) and type icons. |

**Checked on 2026-12-11:** Neroli's Lab lists **253 Pokémon Sleep entries**: species, regional forms, Pumpkaboo and Gourgeist sizes, and event costumes. It also has 18 berries and 20 ingredients, Snackable Nuts included. Snom and Frosmoth, released on 2026-12-09, aren't in it yet. Until a new species reaches Neroli's Lab, it can be added by hand in `overrides.json`.

**What the engine models, per Pokémon, per day**

- **Help interval:** base frequency, level, nature, Helping Speed S/M, the team's Helping Bonus, and energy.
- **Ingredient and skill chance:** base percentages, nature (±20%), and Ingredient Finder or Skill Trigger S/M (+18% / +36%).
- **Carry limit:** the base value, evolutions, and Inventory Up S/M/L (+6 / +12 / +18), plus overflow while the inventory is full at night.
- **Berries:** strength by level, Berry Finding S, and the favorite-berry bonus.
- **Ingredients:** the slots unlocked at Lv 1, 30 and 60, and their quantities.
- **Main skill:** skill level, including Skill Level Up S/M.
- **Subskill slots:** unlocked at Lv 10, 25, 50, 70 and 80. Version 3.6.0 (June 2026) moved the last two from 75 and 100, and raised the level cap to 70.

**Recent changes the plan has to handle**

- **Expert mode** (announced in 2.9.0, June 2025). Snorlax has one main favorite berry and two sub-favorites. Helpers gathering the main favorite get bonuses, helpers matching none get penalties, and a random Snorlax bonus is added each week. It exists for Greengrass Isle (Expert) and, since 2026-08-10, Cyan Beach (Expert).
- **Main skills are rebalanced every few updates** (3.3.0, 3.4.0, 3.7.0, 3.10.0), and new species keep arriving (Snom and Frosmoth on 2026-12-09). So data is never typed by hand: run `npm run sync-data`, review the diff, redeploy.
- **Befriending Badges** (2.7.0) guarantee gold subskills on encounters. They don't change the rating math.

**Still to research during the build:** the favorite-berry multiplier, Expert mode's exact bonus and penalty values and its weekly bonus types, each island's current favorite berries, and the odds of each subskill appearing.

---

## 4. Rating method

Rather than hand-picked weights, the appraiser ranks a catch against every way that species could have turned out:

1. Simulate about 10,000 random catches of the same species (random nature, subskills and ingredient picks) at a target level (Lv 60 by default, adjustable).
2. Score each one for its specialty: berry strength for Berry specialists, ingredient value for Ingredient specialists, and skill triggers for Skill specialists. Pokémon that contribute in two ways get a blended score.
3. Turn your catch's score into a percentile, such as "beats 87% of possible Ursaring".
4. Compare it with the current best of the same line in your Den, and suggest **Keep**, **Replace** or **Release/Candy**.

A percentile is also forgiving: if the formulas are slightly off, every simulated catch is off by the same amount, so the ranking barely moves.

**Grades**, for example as moon phases running from Teddiursa's crescent to Ursaring's ring (final names in Phase 4):

| Grade | Percentile | Meaning |
|---|---|---|
| 🌑 New Moon | below 40% | Candy fodder |
| 🌓 Half Moon | 40–75% | Placeholder |
| 🌔 Gibbous | 75–90% | Solid keeper |
| 🌕 Full Ring | 90–98% | Ursaking-tier |
| 🔴 Bloodmoon | top 2% | As good as it gets |

---

## 5. Screens

**Appraise** (host: Pangoro). One fast screen:

- Species search with sprite.
- Level.
- Nature, as chips whose ↑/↓ are colored for this species' specialty.
- Subskills: five slots labeled with their unlock levels, in gold, blue or white.
- Ingredients: one picker per unlock level, offering only this species' valid choices.
- Skill level.

The result card shows the grade, the percentile, the output per day, what lifts the catch and what holds it back (for example "held back by: −Speed nature"), and the verdict against your Den. Buttons: **Save to Den** and **Discard**.

**The Den** (host: Ursaring and Ursaking). Your Pokémon grouped by evolution line, with a crown on the best of each line. A line can deserve two keepers, such as one berry build and one ingredient build. You can update levels as you train, add notes, and filter by specialty or berry type.

**Weekly Team** (host: Urshifu, with a Snorlax header). Pick the island (Expert included), then this week's favorite berries (filled in automatically for islands where they're fixed), then the dish type. You get a ranked list and a suggested 5, each with a reason, for example "main-favorite berry, top curry ingredient builder". You can lock members, swap one and see what changes.

**Dex** (host: Beartic). Species pages, natures, subskills and islands.

**Backup** (host: Bewear, whose hug never lets go). Export and import JSON. Clearing Chrome's site data or changing phones would otherwise erase the Den.

---

## 6. Look and feel: "The Hibernation Den"

Bears hibernate, so the app is the den where your sleepy crew rests.

- **Base:** deep night blue, warm brown and cream, with a rounded, friendly typeface (for example Nunito, bundled for offline use).
- **Six switchable themes, one per line:**
  - Ursaking: amber and moonlight.
  - Beartic: frost.
  - Bewear: pink and black.
  - Pangoro: ink and bamboo green.
  - Urshifu: stone grey with Single Strike red or Rapid Strike blue.
  - Snorlax: teal and cream.
- **Baby forms** in empty and loading states, for example a sleeping Teddiursa for "Your den is empty" and a snoring Munchlax while loading.

**Art direction (proposed, awaiting your OK).** Compare the styles in `design/sprite-styles.html`.

1. **Every species in data screens uses PokéAPI's HOME renders.** These are 512 px renders of the 3D models, the closest match to Pokémon Sleep's own soft 3D art. All 253 entries are covered, and so are Snom and Frosmoth. Mimikyu is listed as `mimikyu-disguised`, Pumpkaboo's "medium" is `average` and "jumbo" is `super`. The 6 event costumes (Pikachu Halloween/Holiday/Captain, Eevee Halloween/Holiday, Spheal Holiday) aren't in PokéAPI, so they show the base sprite with a small costume badge unless you supply them. A list never mixes two styles.
2. **The bear hosts use HOME renders too, with one shared "sticker" treatment:** a cream outline and a soft shadow on the theme card. PokéAPI has every bear: all six lines, Bloodmoon Ursaluna and both Urshifu styles. So the cast is complete from day one, and it looks like one set.
3. **Bewear is the lead host,** being the one bear actually in Pokémon Sleep. Your Pokémon Sleep art of Stufful, Bewear and Snorlax goes into the big standalone scenes: the home header, the empty Den and the weekly Snorlax banner. It gets the same sticker treatment, and since those scenes stand alone, nothing clashes.
4. **The moon-phase grade is drawn in SVG,** so it needs no sprite.

**Assets wanted from you (everything else comes from PokéAPI)**

- **The 18 berry and 20 ingredient icons, as they appear in Pokémon Sleep.** PokéAPI has all 18 berries, but only as 30 px pixel icons or 90 px Dream World drawings. It has none of the ingredients as Pokémon Sleep draws them. Matching the in-game icons also makes entering a catch faster.
- **Pokémon Sleep art of Stufful, Bewear and Snorlax** for the scenes: sleeping styles, Snorlax on an island, whatever you like.
- **Optional:** the 6 event-costume icons, and main-skill or subskill icons. Colored chips work without them.

---

## 7. Phases

| Phase | Builds | Done when |
|---|---|---|
| **0. Foundations** | Node.js install, git repo, Vite + Vue + TypeScript + PWA scaffold, data sync script and schema, sprite fetch script, theme tokens, navigation shell, GitHub Pages deploy | The app installs on your phone, works in airplane mode and lists every species |
| **1. Engine** | Production model and rating sampler, with tests | Output per day matches Neroli's Lab within about 2% for about 10 reference Pokémon |
| **2. Appraise + Den (MVP)** | The core catch flow | A real catch is appraised in under 30 seconds, saved and compared. At this point the ad-filled guide can go. |
| **3. Weekly Team** | Island, berries and dish type in; suggested team out | On a real week, the planner suggests a team you agree with |
| **4. Bear polish** | Themes, mascots, your Pokémon Sleep art and icons, animations | It looks like the den |
| **5. Extras (optional)** | Recipe planner, screenshot import (a photo of the summary screen fills in the form), Android APK, more Expert mode detail | As wanted |

**Maintenance after each game update:** `npm run sync-data`, check the diff, run the tests and redeploy.

---

## 8. Status

**Step 0 (2026-12-11):** built and verified locally.
- All 253 species and forms, with sprites; 18 berry and 20 ingredient icons; the six themes; the Dex with search, specialty filter and details.
- Placeholder Appraise, Den and Team screens with their hosts; the island picker shows each island's fixed favorite berries.
- Works offline after the first load (checked with the server stopped).

Art direction approved. Your handpicked art is in use:
- The purple Halloween costumes are kept as alternates in `sprites/pokemon/alt/`.
- The very big Mago Berry is unused.
- Amber Canyon has no Snorlax scene yet; it falls back to the Snorlax sticker.

**Open:** create the GitHub repo and turn on Pages ("GitHub Actions" as the source); the first push then deploys.
