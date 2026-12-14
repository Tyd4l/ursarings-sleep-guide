# Ursaring's Sleep Guide — Build Plan

*Drafted 2026-12-11, updated the same day with your answers. A personal, ad-free Pokémon Sleep companion: appraise new catches, keep the best of each evolution line, and plan the weekly team. For personal use only; never sold.*

**Decided:**
- **Platform:** a Windows desktop app that runs locally.
- **Distribution:** installed on your other PCs from the GitHub repository's Releases page, and it updates itself from there.
- **Data:** your data is a file on each PC, with export/import to move it between machines.
- **Language:** app text in English, matching the game's English names.
- **Roles:** Claude builds and you test.
- **Content:** grading and layout are our own, not a copy of RaenonX.

*(Revised 2026-12-11: the first draft targeted an Android web app.)*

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
| App type | Windows desktop app built with **Electron** | Electron puts our Vue app in a native window with a Start-menu entry and taskbar icon. It runs fully offline, since everything ships inside the app. It needs no new tools on your PC beyond Node.js, and the whole project stays in TypeScript. The cost is a larger installer, about 120 MB, though updates download only the changed parts. **Tauri** would make it about 10 MB, but needs Rust and Visual Studio's C++ tools (several GB) on this PC, plus a signing key to manage. That doesn't seem worth it for a personal tool. |
| Language and framework | TypeScript, Vue 3, Vite | Neroli's Lab, the main reference, is TypeScript and Vue, so its math ports almost line for line. |
| Installer | `electron-builder`, one-click NSIS installer | Installs per user, with no admin rights needed, and adds a Start-menu shortcut. The app isn't code-signed (a certificate costs money), so on each PC's first install Windows SmartScreen asks you to confirm: **More info → Run anyway**. |
| Updates | `electron-updater` reading GitHub Releases | At startup the app checks the repo's latest release, downloads it in the background and offers **Restart to update**. |
| Storage | One JSON data file per PC, in `%APPDATA%\Ursaring's Sleep Guide\` | It holds settings now and the Den from step 2. Saves are atomic (write, then swap), so a crash can't corrupt it. **Export…** writes a copy anywhere you like (USB stick, cloud folder); **Import…** loads one on another PC. Updates and uninstalls leave it alone. |
| Tests | Vitest | The production math is checked against reference numbers. |
| Online repository | GitHub, public, with Releases built by GitHub Actions | Pushing a version tag (for example `v0.2.0`) builds the Windows installer on GitHub's machines and publishes it as a release. Your other PCs install from that page, and installed copies update from it. On a free account the repo is public. That's fine: your data never leaves your PCs, and the public part is code, game data and sprites, like any community tool. |
| Tooling | Node.js LTS | Installed in Phase 0. |

**Project layout** (as built in step 0)

```
vendor/nerolis-lab-common/   Neroli's Lab's common/src (unmodified, minus tests), pinned in SOURCE.json,
                             built to one ES module + type declarations (dist/, not committed)
vendor/nerolis-lab-sim/      the files of their backend that their simulator needs, unmodified (27 at first,
                             61 since 0.6.0), plus our one-file entry point (index.ts)
scripts/sync-nerolis-lab.mjs re-copies both at the pinned (or latest) commit
scripts/build-vendor.mjs     builds both (runs automatically before dev, test and build)
scripts/build-sprites.mjs    PokéAPI renders + Handpicked Artworks → public/ (webp)
public/                      sprites, icons, bear hosts, Sleep scenes, app icons
electron/                    desktop shell: main.ts (window, data file, export/import, updater), preload.ts
src/platform/                the app's door to the desktop shell (falls back to the browser for development)
src/data/                    game.ts (the app's only door to game data), assets.ts, grades.ts
src/engine/                  production.ts (a Pokémon's average day, via their simulator), rating.ts (grade
                             against random catches), types.ts; team scoring in step 3
src/stores/                  Pinia stores: app data (the saved file), settings (theme); den and weekly plan later
src/views/                   Appraise, Den, Team, Dex, Settings
src/styles/                  themes.css (six bear themes), base.css (sticker treatment, chips)
tests/                       data and image checks; engine tests with pinned reference days (__snapshots__)
.github/workflows/release.yml  builds the installer and publishes a GitHub Release for each version tag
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

**What the engine models, per Pokémon, per day.** Since 0.6.0, the engine runs Neroli's Lab's team simulator with a team of one (steps 1 to 5 ran their older single-Pokémon simulator, which they've marked for removal). It plays out real days in 5-minute ticks, help by help: energy decay, meals, help timing, the inventory filling up, overnight sneaky snacking, and skill triggers (up to two stored overnight), every skill's effect included. Every run draws its own seeded random numbers, so a result never changes between runs (MAINTENANCE.md, "How the app simulates a Pokémon").

- **Help interval:** base frequency, level, nature, Helping Speed S/M, the team's Helping Bonus, and energy.
- **Ingredient and skill chance:** base percentages, nature (±20%), and Ingredient Finder or Skill Trigger S/M (+18% / +36%).
- **Carry limit:** the base value, evolutions, and Inventory Up S/M/L (+6 / +12 / +18), plus overflow while the inventory is full at night.
- **Berries:** strength by level, Berry Finding S, and the favorite-berry bonus.
- **Ingredients:** the slots unlocked at Lv 1, 30 and 60, and their quantities.
- **Main skill:** skill level, including Skill Level Up S/M.
- **Subskill slots:** unlocked at Lv 10, 25, 50, 70 and 80. Version 3.6.0 (June 2026) moved the last two from 75 and 100, and raised the level cap to 70.

**Recent changes the plan has to handle**

- **Expert mode** (announced in 2.9.0, June 2025). Snorlax has one main favorite berry and two sub-favorites. Helpers gathering the main favorite get bonuses, helpers matching none get penalties, and a random Snorlax bonus is added each week. It exists for Greengrass Isle (Expert) and, since 2026-08-10, Cyan Beach (Expert).
- **Main skills are rebalanced every few updates** (3.3.0, 3.4.0, 3.7.0, 3.10.0), and new species keep arriving (Snom and Frosmoth on 2026-12-09). So data is never typed by hand: run `npm run sync:data`, review the diff, and release a new version.
- **Befriending Badges** (2.7.0) guarantee gold subskills on encounters. They don't change the rating math.

**Research status:**
- **Answered by Neroli's Lab's data:**
  - the favorite-berry multiplier (`BASE_FAVORED_BERRY_MULTIPLIER`);
  - Expert mode's bonuses (`EXPERT_MODE_*`, `EXPERT_ISLANDS`);
  - each island's fixed favorite berries (`ISLANDS`; Greengrass Isle's change weekly).
- **Still unknown:** how often each subskill rolls. The grading uses an assumption for now (section 4).

---

## 4. Rating method

Rather than hand-picked weights, the appraiser ranks a catch against every way that species could have turned out:

1. Simulate 1,000 random catches of the same species at a target level: Lv 60 by default, or the catch's own level if higher. Each gets a random nature, five subskills rolled the way the game does, and random ingredient picks, and is simulated for 56 days with its own luck. The random numbers are seeded, so a grade never changes between runs.
2. Project your catch to the same level, and simulate it for 5,600 days:
   - Skill Level Up subskills raise the skill level as their slots unlock.
   - Ingredient slots not yet unlocked are averaged over everything they could roll.
3. Score each catch for its specialty:
   - Berry specialists: berry strength per day.
   - Ingredient specialists: ingredient value per day, using Neroli's Lab's per-ingredient values.
   - Skill specialists: skill triggers per day × the skill's effect at its level.
   - "All" specialists (Darkrai, Mew): the average of the three.

   All three scores are kept, so the result can show each one.
4. Turn your catch's score into a percentile, such as "beats 87% of possible Ursaring", and a moon-phase grade.
5. *(Step 2)* Compare it with the current best of the same line in your Den, and suggest **Keep**, **Replace** or **Release/Candy**. A catch carrying Helping Bonus or Energy Recovery Bonus can also be kept as the line's team booster: those help every teammate, which its grade doesn't count.

**Settled:**
- **Subskill odds:** measured by the [RaenonX Pokémon Sleep Wiki](https://pks.raenonx.cc/en/docs/view/mechanics/subskill-probability), from 44,765 rolls (data by @powderrrrrrrrrrrrrrrrrrrrrrrrrrr and @noko17, credited in the app). `SUBSKILL_RARITY_ODDS` holds them.
  - Each slot rolls its rarity first: 14% gold, 33% blue (Neroli's Lab's "silver"), 53% white.
  - Then it rolls a subskill of that rarity that the Pokémon doesn't have yet.
  - A fifth white after four whites becomes gold.
- **Team effects:** Helping Bonus and Energy Recovery Bonus count only for the Pokémon itself; their value to the team comes in step 3.
- **Day:** your schedule, asleep 03:00–10:00 by default, adjustable under **Settings → Your sleep**. No team bonuses.
- **Eureka Seed species (Mew, Darkrai, and later mythicals):** they arrive with empty slots, and each Eureka Seed fills or re-rolls one, lower slots first, with a random pick from the species' pool (Serebii, Pokébip, WikiDex).
  - They're recognised from Neroli's Lab's data (a "Locked" option in their later ingredient slots), so new ones need no code.
  - An empty ingredient slot is left out of ingredient helps, as Neroli's Lab does.
  - They're graded against 1,000 fully seeded ones: every subskill and ingredient equally likely (Pokébip says the draw is equiprobable).
  - **Seed advice:** the expected grade after filling the next empty slot or re-rolling a filled one. A re-roll shows its pick before you confirm, so it counts the better of old and new.
  - **Open:** no source lists the subskill pool, so it's assumed to be every subskill. `EUREKA_SUBSKILL_POOL` is the one list to change once the in-game pool is known.

A percentile is also forgiving: if the formulas are slightly off, every simulated catch is off by the same amount, so the ranking barely moves.

**Grades**, for example as moon phases running from Teddiursa's crescent to Ursaring's ring (final names in Phase 4):

| Grade | Percentile | Meaning |
|---|---|---|
| 🌑 New Moon | below 40% | Candy fodder |
| 🌓 Half Moon | 40–75% | Placeholder |
| 🌔 Gibbous | 75–90% | Solid keeper |
| 🌕 Full Ring | 90–98% | Ursaring-tier |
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

**The Den** (host: Ursaring and Ursaluna). Your Pokémon grouped by evolution line, with a crown on the best of each line. A line can deserve two keepers, such as one berry build and one ingredient build. You can update levels as you train, add notes, and filter by specialty or berry type.

**Weekly Team** (host: Urshifu, with a Snorlax header). Pick the island (Expert included), then this week's favorite berries (filled in automatically for islands where they're fixed), then the dish type. You get a ranked list and a suggested 5, each with a reason, for example "main-favorite berry, top curry ingredient builder". You can lock members, swap one and see what changes.

**Dex** (host: Beartic). Species pages, natures, subskills and islands.

**Backup** (host: Bewear, whose hug never lets go), in Settings. **Export…** and **Import…** move the data file between PCs or into a backup folder.

---

## 6. Look and feel: "The Hibernation Den"

Bears hibernate, so the app is the den where your sleepy crew rests.

- **Base:** deep night blue, warm brown and cream, with a rounded, friendly typeface (for example Nunito, bundled for offline use).
- **Six switchable themes, one per line:**
  - Ursaluna: amber and moonlight.
  - Beartic: frost.
  - Bewear: pink and black.
  - Pangoro: ink and bamboo green.
  - Urshifu: stone grey with Single Strike red or Rapid Strike blue.
  - Snorlax: teal and cream.
- **Baby forms** in empty and loading states, for example a sleeping Teddiursa for "Your den is empty" and a snoring Munchlax while loading.

**Art direction (approved).**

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
| **0. Foundations** | Node.js install, git repo, Vite + Vue + TypeScript, data sync and sprite scripts, theme tokens, desktop shell (window, data file, export/import, auto-update), desktop layout, installer, release workflow | The app installs from a GitHub Release, runs offline, lists every species, and updates itself when a newer release is out |
| **1. Engine** | Production model and rating sampler, with tests | The engine reproduces Neroli's Lab's simulator exactly, with a direct comparison test. Reference days for 11 builds are pinned, every species simulates, and grades are stable and sensible. *Done 2026-12-11.* |
| **2. Appraise + Den (MVP)** | The core catch flow | A real catch is appraised in under 30 seconds, saved and compared. At this point the ad-filled guide can go. |
| **3. Weekly Team** | Island, berries and dish type in; suggested team out | On a real week, the planner suggests a team you agree with |
| **4. Bear polish** | Themes, mascots, your Pokémon Sleep art and icons, animations | It looks like the den |
| **5. Extras (optional)** | Recipe planner, screenshot import (a screenshot of the in-game summary screen fills in the form), more Expert mode detail | As wanted |

**Maintenance after each game update:** `npm run sync:data -- --latest`, check the diff, run the tests, then release a new version (`npm version minor`, then push the tag).

---

## 8. Status

**Step 0 (2026-12-11):** built and verified locally as a Windows desktop app.
- **Content:**
  - All 253 species and forms, with sprites; 18 berry and 20 ingredient icons.
  - The six themes, including a matching window title bar.
  - The Dex as a list with a detail panel: stats, ingredients by level, evolution line, arrow-key browsing.
  - Placeholder Appraise, Den and Team screens with their hosts. The island picker shows each island's fixed favorite berries.
- **Data:** a data file in `%APPDATA%`, saved automatically and atomically, with Export/Import. The settings survived a restart.
- **Shell:** the window remembers its size and position. Links open in your browser, and a strict content policy means no remote code.
- **Releases:** the installer builds locally: `ursarings-sleep-guide-setup-0.1.0.exe`, about 120 MB. Updates download only the changed parts. A release workflow publishes it on each `v*` tag.
- **Verified by you (2026-12-11):** installing v0.1.1, and Export/Import through the real file dialogs.
- **Not yet verified:** an update from one release to the next.

Art direction approved. Your handpicked art is in use:
- The purple Halloween costumes are kept as alternates in `sprites/pokemon/alt/`.
- The very big Mago Berry is unused.
- Amber Canyon has no Snorlax scene yet; it falls back to the Snorlax sticker.

**Published:** [github.com/Tyd4l/ursarings-sleep-guide](https://github.com/Tyd4l/ursarings-sleep-guide), with release **v0.1.1** containing the installer, blockmap and `latest.yml`.
- v0.1.0 was split into two releases by electron-builder's uploader. The release workflow now builds with `--publish never` and creates each release once with `gh release create`.

The broken v0.1.0 releases have been deleted.

**Step 1 (2026-12-11): the engine.**
- **Production:** `src/engine/production.ts` runs Neroli's Lab's simulator, vendored as 27 of their files in `vendor/nerolis-lab-sim`.
  - A direct comparison test confirms our translation gives identical results.
  - 11 reference builds are pinned in a snapshot, covering every specialty and the energy, Metronome, Disguise and Ingredient Magnet skills.
  - Every one of the 253 species simulates.
- **Grading:** `src/engine/rating.ts` takes about 1 s per appraisal, or about 1.5 s for the Monte Carlo skills.
- **Dex:** each species now shows "A day at Lv 10 / 30 / 60" for a plain catch, straight from the engine.
- **Fixed along the way:** Minun and Toxtricity (Low Key) crashed the older simulator. Their skill's partner-only energy effect is now left out when simulating them alone.

**Release 0.2.0:**
- The engine.
- The measured subskill odds.
- Your sleep schedule (03:00–10:00) as the default, editable in Settings. It's stored in the data file, so it travels with Export/Import.

You tested the update from 0.1.1 to 0.2.0: it worked, so the desktop setup is fully checked. The leftover `v0.1.0` tag is deleted.

**Step 2 (2026-12-11): Appraise + the Den.**
- **Appraise:**
  - **Species:** type a name or Pokédex number, then Enter.
  - **Level and skill level:** typed in or stepped with +/−.
  - **Nature:** a 5 × 5 table of stat raised × stat lowered, roughly coloured for the species' specialty.
  - **Subskills:** five slots with their unlock levels. A palette grouped gold/blue/white fills the next empty slot.
  - **Ingredients:** only the species' real options. Slots not unlocked yet are averaged.
  - **Extras:** optional nickname and notes.
  - **The result:**
    - The grade and percentile, the three scores, and what lifts or holds back the catch (each trait's measured effect).
    - A day at the grading level.
    - The verdict against the Den.
- **Verdict** against the Den's Pokémon of the same evolution line:
  - Rules: **Keep** (first of its line), **Upgrade**, **About even** (within 2 points), **Keep as your skill build**, or **Candy material**.
  - Grades are percentiles within each species, so they compare across a line's stages.
  - Roles: a second keeper only for the species' own specialty or its skill, never for an output the species isn't built for.
- **The Den:**
  - Pokémon grouped by line, a 👑 on each line's best and a badge on its best skill build.
  - Search, a specialty filter, Edit (back into Appraise) and Remove.
  - Entries live in the data file, so Export/Import carries them.
- **Grading:**
  - It runs in a background worker. In the packaged app, a catch is graded in about 0.8 s and the window never freezes.
  - Each entry keeps a grade snapshot. When the game data, your sleep schedule or the new **Settings → Grading** level (30 / 50 / 60 / 70) changes, the Den re-grades in the background.
- **Tests:** 45, including the verdict rules, the explanations and validation of builds read from files.
- **Test runs** can use `USG_DATA_DIR` to keep their data file away from your real one.

**Release 0.3.0:** Appraise and the Den. You entered your whole roster.

**After 0.3.0: your feedback.**
- **Ingredients at Lv. 30 and 60** are entered on catch, like the subskills (the game shows them all from the start). They're required up to the grading level, so the grade no longer averages them. Entries saved earlier keep their averaged slots until edited.
- **Eureka Seed species:** Appraise accepts empty slots, grades them against fully seeded ones, and shows where the next seed does the most. The Den shows how many slots are still empty. Grades are recomputed (rating version 3).
- **Subskill slots** keep one height: names wrap to two lines at most, and the slots wrap to a second row in a narrow window.
- **Sprites and icons** are no longer stretched to a square box.
- **"Lv."** with a dot everywhere, as the game writes it.
- **Tests:** 53.

**Open:** rename the local folder to `Ursaring's Sleep Guide` while no session has it open.

**Release 0.4.0:** Eureka Seeds, later ingredients, tidier slots. You updated without trouble.

**After 0.4.0:** Appraise's ingredient chips use the game's short names ("Soybean ×7"), so a row of three fits on one line.

**Step 3 (2026-12-11): the Weekly Team.**
- **Engine:** Neroli's Lab's team simulator, vendored with the rest: 79 of their backend files now, plus `seedrandom` for their random numbers.
  - It simulates up to five helpers together, day after day: energy, every skill's effect on teammates, Snorlax's favourite berries (×2, or ×2.4 with an Expert berry bonus), Expert mode (main favourite +1 skill level and faster: 10% on Greengrass, 20% and a bigger bag on Cyan; non-favourites 15% or 35% slower) and cooking.
  - `src/engine/team.ts` turns Den entries and the week into their inputs, the way their backend does. Members go in by id, so a team's result doesn't depend on order.
  - A team of one agrees with the single-Pokémon simulator within a few percent.
- **The week:** island (Expert ones included), favourite berries (fixed, or picked for Greengrass Isle, or main + two sub-favourites and the week's bonus on Expert islands), dish type, pot size and one recipe level for every recipe. All saved in the data file.
- **The search** (`src/engine/planner.ts`):
  1. Each Pokémon alone finds a core of four.
  2. Each Pokémon added to that core shows what it adds to a real team, support and cooking included. The best 16 go on.
  3. Members are swapped for those 16 while the team gets stronger. Teams are compared over 6 weeks.
  4. The final team is reported over 50 weeks, with what each member adds (the team without it). The five closest alternatives to its weakest member are measured over 50 weeks too.
  - About 2 s for 150 Pokémon. On a test Den of 8, it found the best of all 56 possible teams.
- **The screen:** total strength a week split into berries, skills and the dish, the dishes cooked, and each member with its role, favourite-berry mark, support boost and what it adds. **Lock** keeps one in, **Leave out** drops one for the week, **Swap…** tries any Den Pokémon in its place, and **Close calls** tries the best alternatives.
- **Tests:** 62.

**Not modelled:** the island's research bonus (it scales every team alike), recipe levels one by one, and the ingredients already in your pot at the start of the week.

**Release 0.5.0:** the Weekly Team.

**Maintenance (2026-12-13):** see [MAINTENANCE.md](MAINTENANCE.md).
- **Weekly sync** (`.github/workflows/sync.yml`, Mondays 05:00 UTC): Neroli's Lab's latest, rebuilt and tested, as a pull request with a change report. Nothing happens when nothing the app uses changed.
- **Data digest** (`vendor/data-digest.json`, `npm run digest`): every number the app uses as readable JSON, so a sync's diff shows exactly what moved. `scripts/data-report.mjs` turns two digests into the report: species added, removed or renamed, changed stats, ingredient options, skills, recipes, constants, and missing art.
- **Rename protection** (`src/data/migrate.ts`): Den entries keep their ingredients by name, and rename tables carry species, subskill, nature and ingredient names across. It runs on every load and import.
- **Dependabot:** monthly grouped pull requests for Electron, the build tools and the GitHub Actions.
- **A weekly Claude routine** ([weekly data review](https://claude.ai/code/routines/trig_01VYrCfezMwvEJcej9uaUp6L), Mondays 09:00 Paris time, Sonnet 5.5) reviews the sync pull request and comments; releases stay with you.
- **Release 0.5.1** ships the rename protection before any data sync is merged.
- **Fixed:** the Weekly Team screen now shows each Expert island's own rules (Cyan Beach: main favourite 20% faster with 5 more carry, others 35% slower).
- **Tests:** 70.

**Replacement engine (2026-12-13):** Neroli's Lab's team simulator with a team of one (`src/engine/engines/team-of-one.ts`) is built and switched off (`PRODUCTION_ENGINE = 'single'` in `src/engine/production.ts`). `tests/engines.test.ts` compares it with the single-Pokémon simulator on every test run, the weekly sync included. MAINTENANCE.md lists the switch-over steps. Tests: 88.

**The switch (2026-12-14):** grading, the Den and the Dex now run Neroli's Lab's team simulator with a team of one. Their single-Pokémon simulator is gone, with the 18 files only it needed (61 remain in `vendor/nerolis-lab-sim`).
- **Each run draws its own random numbers** (`src/engine/random.ts`). Neroli's Lab's are one shared list that every run starts at the top of, so thousands of random catches shared their luck, and they're rounded to steps of 1/256, so a 2.5% skill chance acted like 2.7%. That caused most of the gap first measured between the two simulators: with it fixed, they agree on a copy of your Den within 1.8 points (median; 6.4 at most).
- **Settings**, measured against runs ten times as long: 1,000 random catches of 56 days each, and 5,600 days for the catch itself and its explanations. A grade lands within about 2 points of endless runs, and is the same every time. Explanations under 1% aren't shown.
- **On your Den (58 Pokémon):** no crown changes, 6 grades change tier (all by a few points across a boundary), and Togepi's explanation is sensible again. A grade takes 1.9 s on average (2.6 s before); Metronome and Ingredient Magnet ones take 5 to 10 s.
- `RATING_VERSION` 4: the Den re-grades once after the update. Tests: 70 (the comparison with the old simulator is gone with it).

**Release 0.6.0:** grading on the team simulator.

**Safeguards for simulator updates (2026-12-14):** how a Neroli's Lab update meets the new grading, in MAINTENANCE.md ("How the app simulates a Pokémon").
- **Random-source check** (`tests/random-source.test.ts`): fails if their code draws random numbers outside the stream we hand it, which would bring back shared luck and rounded chances without any other test noticing.
- **Precision check** (`tests/precision.test.ts`): seven reference Pokémon and a middling catch of each, graded with today's run lengths and with runs four times as long (0.9 points apart typically, 1.8 at most). The sync pull request shows its table, with each Pokémon's simulation speed.
- **`npm run tune`** measures run lengths again when needed.
- **Found by the speed column:** Metronome rebuilt its list of skills on every trigger, so a Togekiss took about 43 s to grade in 0.6.0. `src/engine/speedups.ts` remembers the list: same results, and under 3 s per grade now.
- **Guide:** how to tell reshuffled luck (small moves across all reference days) from a real change. Tests: 75, plus `npm run tune`, which `npm test` skips.

**Release 0.6.1:** faster Metronome grading, and the safeguards.

**Team boosters (2026-12-14):** Helping Bonus and Energy Recovery Bonus help every teammate, but a grade counts only the Pokémon's own share.
- **Measured** in a sample team of five: about three quarters of what they add goes to the teammates. They lift a team about as much as Helping Speed M, yet raise the grade 15 to 30 points less.
- **The line's best team booster** (more boosters first, then the better grade) gets a "Team booster" badge in the Den, and Appraise says "Keep as your team booster" instead of advising candy (`src/engine/verdict.ts`).
- **Explanations** mark them "+ teammates".
- **Grades are unchanged.** A "team value" score, with each catch graded inside a standard team, is a candidate for later.
- Tests: 80.

**Next:** step 4, bear polish.
