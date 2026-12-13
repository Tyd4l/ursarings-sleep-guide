# Ursaring's Sleep Guide

A personal, ad-free Pokémon Sleep companion for Windows: appraise new catches, keep the best of each evolution line, and plan the weekly team. See [PLAN.md](PLAN.md) for the roadmap.

## Install on a PC

1. Open the repository's **Releases** page and download `ursarings-sleep-guide-setup-<version>.exe`.
2. Run it. The app isn't code-signed, so the first time Windows SmartScreen says "Windows protected your PC": choose **More info → Run anyway**.
3. It installs for your user account only (no admin rights) and adds a Start-menu shortcut.

Installed copies check the Releases page at startup and every six hours, download new versions in the background, and offer **Restart to update**.

**Moving your data:** everything is saved in `%APPDATA%\Ursaring's Sleep Guide\usg-data.json`. In the app, **Settings → Export…** writes a copy anywhere you like; on the other PC, **Settings → Import…** loads it, after keeping a backup of what was there.

## Commands (development)

| Command | What it does |
|---|---|
| `npm install` | Install dependencies (Node.js 26+) |
| `npm run dev` | The app in its desktop window, with live reload |
| `npm run dev:web` | The screens alone in a browser at http://localhost:5173 (data kept in browser storage) |
| `npm test` | Data and image checks |
| `npm run build` | Type-check everything and build `dist/` and `dist-electron/` |
| `npm run app` | Build, then run the real app |
| `npm run pack` | Build an unpacked app in `release/win-unpacked/` |
| `npm run dist` | Build the installer in `release/` (no upload) |
| `npm run sync:data` | Re-copy Neroli's Lab's code at the commit pinned in `vendor/nerolis-lab-common/SOURCE.json` (`-- --latest` moves the pin to their newest commit) |
| `npm run digest` | Rewrite `vendor/data-digest.json`, the readable summary of the game data (a test checks it's current) |
| `npm run sprites` | Fetch PokéAPI sprites and process `Handpicked Artworks/` into `public/` (`-- --force` rebuilds everything) |

## Releasing a new version

```
npm version minor          # or patch / major: bumps package.json and makes a v* git tag
git push --follow-tags     # GitHub Actions builds the installer and publishes the release
```

**After a game update:** a weekly workflow takes Neroli's Lab's latest and opens a pull request with a report of what changed. See [MAINTENANCE.md](MAINTENANCE.md) for the whole loop: reviewing, renames, art, releasing, and Dependabot.

## Where things come from

- **Game data, formulas and the production simulator:** [Neroli's Lab](https://github.com/nerolis-lab/nerolis-lab), Apache-2.0. Their `common/src` is copied unmodified, minus tests, into `vendor/nerolis-lab-common/`. The backend files their single-Pokémon and team simulators need are copied unmodified into `vendor/nerolis-lab-sim/src/`. Both keep their LICENSE and NOTICE.
- **Grading:** our own (`src/engine/rating.ts`). Each catch is ranked against thousands of random catches of its species, simulated the same way. Subskills roll with the odds measured by the [RaenonX Pokémon Sleep Wiki](https://pks.raenonx.cc/en/docs/view/mechanics/subskill-probability): 14% gold, 33% blue, 53% white, from 44,765 rolls. Data by @powderrrrrrrrrrrrrrrrrrrrrrrrrrr and @noko17.
- **Species sprites and bear hosts:** [PokéAPI](https://pokeapi.co) HOME renders.
- **Berry and ingredient icons, event costumes, Stufful/Bewear/Snorlax scenes:** Pokémon Sleep art, in `Handpicked Artworks/`.

Pokémon and Pokémon Sleep are trademarks of Nintendo, Creatures Inc., GAME FREAK inc. and The Pokémon Company. This is a non-commercial fan tool, not affiliated with them.
