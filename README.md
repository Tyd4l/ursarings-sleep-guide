# Ursaking's Sleep Guide

A personal, ad-free Pokémon Sleep companion: appraise new catches, keep the best of each evolution line, and plan the weekly team. It installs on an Android phone as an offline web app. See [PLAN.md](PLAN.md) for the roadmap.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies (Node.js 26+) |
| `npm run dev` | Local dev server with hot reload |
| `npm test` | Data and image checks |
| `npm run build` | Type-check and build the installable app into `dist/` |
| `npm run sync:data` | Re-copy Neroli's Lab's code at the commit pinned in `vendor/nerolis-lab-common/SOURCE.json` (`-- --latest` moves the pin to their newest commit) |
| `npm run sprites` | Fetch PokéAPI sprites and process `Handpicked Artworks/` into `public/` (`-- --force` rebuilds everything) |

**After a game update:** run `npm run sync:data -- --latest`, then `npm run sprites` (for new species) and `npm test`. Review `git diff vendor/`, then commit. Pushing to `main` deploys to GitHub Pages.

## Where things come from

- **Game data and formulas:** [Neroli's Lab](https://github.com/nerolis-lab/nerolis-lab), Apache-2.0. Their `common/src` is copied unmodified, minus tests, into `vendor/nerolis-lab-common/`, with their LICENSE and NOTICE.
- **Species sprites and bear hosts:** [PokéAPI](https://pokeapi.co) HOME renders.
- **Berry and ingredient icons, event costumes, Stufful/Bewear/Snorlax scenes:** Pokémon Sleep art, in `Handpicked Artworks/`.

Pokémon and Pokémon Sleep are trademarks of Nintendo, Creatures Inc., GAME FREAK inc. and The Pokémon Company. This is a non-commercial fan tool, not affiliated with them.
