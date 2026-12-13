# Keeping the app up to date

Pokémon Sleep changes every few weeks: new Pokémon, skill rebalances, recipes, Expert mode rules.
[Neroli's Lab](https://github.com/nerolis-lab/nerolis-lab) follows those changes within days, and
the app takes its game data and its simulators from there. This is how those changes reach the app,
and how to review them. It's written for whoever does the review: Tydal, a Claude session, or the
weekly Claude routine.

## The weekly loop

| When | What | Who |
|---|---|---|
| Mondays 05:00 UTC | **Sync game data** workflow (`.github/workflows/sync.yml`): takes Neroli's Lab's latest, rebuilds, fetches sprites for anything new, runs the tests, and opens or updates the pull request **"Sync game data: Neroli's Lab …"** with a report. If nothing the app uses changed, it does nothing. | GitHub Actions |
| Mondays 09:00 Paris time | Review the pull request (below), push any fixes to its branch, and comment with a summary. | The weekly Claude routine |
| When ready | Merge the pull request and release a patch version (below). The installed app updates itself, and the Den re-grades against the new data on its own. | Tydal, or Claude when Tydal says so |
| Monthly | **Dependabot** opens update pull requests for Electron, the build tools and the GitHub Actions. The **Check** workflow tests and builds each one. | Dependabot, then a review |

The sync can also be started by hand: GitHub → Actions → Sync game data → Run workflow.

Each sync rebuilds the branch `sync/nerolis-lab` from `main`. Merge a reviewed sync within the week:
the next Monday's sync replaces the branch, review fixes included (the routine then reviews the new
one from scratch).

## Reviewing a sync pull request

The pull request's text has the change report (`scripts/data-report.mjs`), and the diff of
`vendor/data-digest.json` shows every changed number. Go through it in this order:

1. **Species names that disappeared.** A saved Pokémon whose species name no longer exists is
   hidden in the Den. If the report says "probably renamed", or the name clearly moved, add
   `'OLD_NAME': 'NEW_NAME'` to `SPECIES_RENAMES` in `src/data/migrate.ts` (likewise
   `SUBSKILL_RENAMES`, `NATURE_RENAMES` and `INGREDIENT_RENAMES` for those). Saved entries are
   renamed the next time the app opens.
2. **Ingredient options that changed.** Nothing to do: saved Pokémon are matched back by ingredient
   name. An ingredient that left a slot becomes unknown, and Appraise asks for it again.
3. **Missing art.**
   - A sprite: the workflow already ran `npm run sprites`. If it still fails, PokéAPI names the
     Pokémon differently: add it to `POKEAPI_NAME` in `scripts/build-sprites.mjs`, run
     `npm run sprites`, and look at the result.
   - A berry or ingredient icon: it has to come from Tydal (the Pokémon Sleep icons go in
     `Handpicked Artworks/`). Leave the pull request open and ask for it in a comment.
4. **Tests.**
   - A changed **snapshot** in `tests/engine.test.ts` means a reference Pokémon's day moved. If the
     report explains it (a skill or a Pokémon changed), accept it with `npx vitest run -u`. If it
     moved and nothing in the report explains it, find out why before accepting.
   - A failure in `tests/engines.test.ts`: the replacement engine drifted from the one in use (see
     "If the single-Pokémon simulator disappears" below). Fix `src/engine/engines/team-of-one.ts`.
   - Any other failure, or a **type error**: Neroli's Lab changed something our translation layer
     (`src/engine/engines/`, `production.ts`, `team.ts`) relies on. Fix our side.
   - **Never edit files under `vendor/` by hand**: every sync copies them again. Our own code
     adapts to theirs.
5. **New mechanics.**
   - A new island appears in the app by itself. A new **Expert** island also needs its rules in
     `EXPERT_RULES` and `ExpertShortName` in `src/stores/week.ts` (the report's Constants section
     shows its numbers).
   - New constants or changed Expert rules: check that the Weekly Team screen's text still matches.
   - Anything the report can't show (a whole new kind of skill, say): read the upstream commits
     between the two snapshots and decide whether the app needs to show it.
6. **Check the result.** `npm test` and `npm run build` pass. For big changes, run the app
   (`npm run dev`) and look at a Pokémon in the Dex and the Weekly Team.
7. **Summarise** in a pull request comment: what changed in the game, what was fixed, what's still
   open, and whether it's ready to release.

Grades follow the data on their own: they're tied to the data snapshot, so after an update the Den
re-grades in the background. `RATING_VERSION` only needs a bump when our grading itself changes.

## Releasing

After merging (squash) into `main`:

```bash
npm version patch --no-git-tag-version   # data updates are patches: 0.5.0 → 0.5.1
git commit -am "Release 0.5.1: game data of <date>"
git tag v0.5.1 && git push origin main v0.5.1
```

The **Release** workflow builds the installer and publishes it. Check that the release has the
installer, its `.blockmap` and `latest.yml`. New features are minor versions (0.6.0).

## Dependabot pull requests

- **Build tools (grouped):** if the Check workflow passes, merge.
- **Electron:** read its release notes for breaking changes, then run the app (`npm run app`) and
  try Appraise, the Den, the Weekly Team, Export/Import and Settings → Updates before merging.
  Electron security fixes are worth a release of their own.
- **Majors of anything else** come one by one and may need code changes.

## The weekly Claude routine

A cloud scheduled task on Tydal's Claude account:
[Ursaring's Sleep Guide: weekly data review](https://claude.ai/code/routines/trig_01VYrCfezMwvEJcej9uaUp6L),
Mondays at 09:00 Paris time, Sonnet 5.5, no connectors. Its runs and their summaries are listed on
that page. It reviews; it doesn't release.

- **May:** review the open sync pull request as above, push fixes to its branch (renames, sprites,
  snapshot updates the report explains, translation-layer fixes), review Dependabot pull requests,
  and leave a summary comment on each.
- **Must not:** merge, tag or release without Tydal's go-ahead; edit `vendor/` by hand; touch anyone's
  data file; force-push `main`.
- **When nothing is open:** say so in one line and stop.

## If the single-Pokémon simulator disappears

Grading, the Den and the Dex run Neroli's Lab's older single-Pokémon simulator
(`setupAndRunProductionSimulation`), which they've marked for removal in their "Sleep API 2.0".
A replacement is built and waiting: their newer team simulator with a team of one
(`src/engine/engines/team-of-one.ts`). The switch is `PRODUCTION_ENGINE` in
`src/engine/production.ts`, set to `'single'` for now.

**Kept ready:** `tests/engines.test.ts` compares the two on every test run, the weekly sync
included. It checks the 11 reference Pokémon (`tests/fixtures/references.ts`) and five grades, and
it runs a whole appraisal on the replacement. If a sync makes them drift apart, the sync pull
request shows it. Fix the translation in `team-of-one.ts` then, while the old one still works to
compare against.

**What to expect from the switch** (measured 2026-12-13): identical help intervals, helps and
berries within a few percent, skill triggers 4–16% higher (the newer simulator counts them
differently), and bigger differences for skills like Extra Helpful and Disguise. Grades mostly move
by 1–3 points, and up to about 13 for some skill specialists. A grade takes about half as long.

**When a sync removes it** (`scripts/sync-nerolis-lab.mjs` fails on the missing entry point, so the
sync pull request shows an error):

1. Don't merge the failing sync. The app keeps working with the copy it has.
2. On `main`, switch over:
   - `src/engine/production.ts`: set `PRODUCTION_ENGINE` to `'team'`, and remove the
     `simulateSingle` import and its branch in `simulate()`.
   - Delete `src/engine/engines/single.ts`, `tests/engines.test.ts`, and the direct-comparison test
     in `tests/engine.test.ts` (the one that imports `setupAndRunProductionSimulation`).
   - `vendor/nerolis-lab-sim/index.ts`: remove the `setupAndRunProductionSimulation` and
     `ProductionStats` exports (`calculateHelpSpeedBeforeEnergy` stays: the team simulator uses it).
   - `scripts/sync-nerolis-lab.mjs`: remove `simulation-service.ts` from `SIM_ENTRIES`.
   - Bump `RATING_VERSION` in `src/engine/appraisal.ts`, so the Den re-grades once.
   - `npx vitest run -u` to accept the moved reference days, then `npm test` and `npm run build`.
3. Release that, then run the sync again: it now copies only what the team simulator needs.

## Commands

| Command | Does |
|---|---|
| `npm run sync:data -- --latest` | Copy Neroli's Lab's newest code into `vendor/` (without `--latest`: re-copy the pinned commit) |
| `npm run build:vendor` | Build the copied code (tests and builds do this themselves) |
| `npm run digest` | Rewrite `vendor/data-digest.json` from the built data (a test checks it's current) |
| `node scripts/data-report.mjs old.json new.json` | Report the differences between two digests |
| `npm run sprites` | Build missing sprites and icons |
| `npm test` / `npm run build` | Tests / type-checked build |
