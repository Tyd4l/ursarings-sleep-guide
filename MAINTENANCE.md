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
   - A changed **snapshot** in `tests/engine.test.ts` means a reference Pokémon's day moved.
     - **Small moves across most references** (under about 1%, skill triggers and helps alike) with
       nothing in the report to explain them: their simulator now draws its random numbers in a
       different order, so every run's luck is reshuffled. That's harmless: accept them with
       `npx vitest run -u`. Grades in the Den will move by about a point when it re-grades.
     - **Bigger moves, or moves on one skill, Pokémon or number only**: a real change. If the
       report explains it (a skill or a Pokémon changed), accept it; if not, find out why first.
   - A failure in **"gives the same day as running Neroli's Lab's team simulator directly"**: our
     translation (`src/engine/engines/team-of-one.ts`) no longer matches their simulator. Fix it.
   - A failure in **`tests/random-source.test.ts`**: their simulator now draws random numbers
     somewhere other than the stream we hand it (`Math.random`, or their own shared list). Runs
     would share their luck again. The failure lists the lines: if it's a new fallback of the same
     kind as theirs (`rng || createPreGeneratedRandom()`), allow it in the test; otherwise don't
     merge, and say so in the summary for Tydal.
   - A failure in **`tests/precision.test.ts`** (or "❌" in the pull request's Grading precision
     table): days got noisier, and grading's run lengths are no longer long enough. Run
     `npm run tune`, set `QUICK_DAYS` and `FULL_DAYS` from its report, bump `RATING_VERSION`, and
     note the new grading speed in the summary. If the table's **µs per day** jumped for a Pokémon
     since the last sync, grading it got slower: mention it even when the check passes.
   - A failure in **`tests/speedups.test.ts`**: a value `src/engine/speedups.ts` remembers no
     longer matches their code. Follow the test's message (update the speed-up, or remove it).
   - Any other failure, or a **type error**: Neroli's Lab changed something our translation layer
     (`src/engine/engines/`, `production.ts`, `team.ts`) relies on. Fix our side.
   - A new kind of skill or a big change to how days are simulated: see "How the app simulates a
     Pokémon" below.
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

## How the app simulates a Pokémon

Grading, the Den, the Dex and the Weekly Team all run Neroli's Lab's **team simulator**: a team of
one for a single Pokémon (`src/engine/engines/team-of-one.ts`), up to five for the Weekly Team
(`src/engine/team.ts`). Until 0.6.0, grading ran their older single-Pokémon simulator, which they
have marked for removal; the sync no longer copies it.

The simulator plays out real days, help by help, so every run carries luck: skill triggers above
all, a few a day, come out high or low by chance. Grades stay steady because of three settings,
measured on 2026-12-14 against runs ten times as long on a real Den of 58:

- **Each run draws its own random numbers** (`randomStream` in `src/engine/random.ts`), seeded by
  the build: the same build always gets the same luck, and the 1,000 random catches a grade
  compares against don't share theirs, so it averages out. Neroli's Lab's own random numbers are
  one shared list that every run starts at the top of, rounded to steps of 1/256 (a 2.5% skill
  chance acts like 2.7%). The Weekly Team still uses theirs, so teams compare on the same luck.
- **`RATING_SAMPLES` and `QUICK_DAYS`** (1,000 random catches of 56 days each): grades within
  about a point of 700-day runs, 3 at most.
- **`FULL_DAYS`** (5,600 days) for the catch itself and its explanations: a skill specialist's
  grade still moves by about 1.5 points between runs this long. Explanations under 1%
  (`MIN_EFFECT` in `src/engine/explain.ts`) aren't shown.

Together, a grade lands within about 2 points of what endless runs would give, and is the same
every time.

**What keeps it that way when their simulator changes:**

- **Repeatable, but only for the same code.** Any change in how many random numbers their code
  draws, or in what order, reshuffles every run's luck: reference days move a little and the Den's
  grades by about a point (see the review checklist above).
- **`tests/random-source.test.ts`** fails if their code starts drawing random numbers outside the
  stream we hand it. `randomStream` has no type cast, so a new method on their random-number type
  stops the build instead of being missed.
- **`tests/precision.test.ts`** grades seven reference Pokémon, and a middling catch of each, with
  today's run lengths and with runs four times as long (0.9 points apart typically on 2026-12-14,
  1.8 at most). It fails past 3 typically or 6 at most, and the sync pull request shows its table,
  with each Pokémon's simulation speed.
- **`npm run tune`** (`tests/tune.test.ts`) measures run lengths again on all 11 reference
  Pokémon and writes `.cache/tune-report.md`: points off the longest runs for each length, and the
  seconds a grade would take.
- **`src/engine/speedups.ts`** remembers what their code would recompute, without changing any
  result. Today: Metronome's list of skills, which their code rebuilt on every trigger (a
  Togekiss took about 43 s to grade in 0.6.0, under 3 s since).
  `tests/speedups.test.ts` checks it still matches theirs.

## Commands

| Command | Does |
|---|---|
| `npm run sync:data -- --latest` | Copy Neroli's Lab's newest code into `vendor/` (without `--latest`: re-copy the pinned commit) |
| `npm run build:vendor` | Build the copied code (tests and builds do this themselves) |
| `npm run digest` | Rewrite `vendor/data-digest.json` from the built data (a test checks it's current) |
| `npm run tune` | Measure which run lengths grading needs (several minutes; writes `.cache/tune-report.md`) |
| `node scripts/data-report.mjs old.json new.json` | Report the differences between two digests |
| `npm run sprites` | Build missing sprites and icons |
| `npm test` / `npm run build` | Tests / type-checked build |
