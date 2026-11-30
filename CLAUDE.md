# Card Games – how to work on this repo

Mobile card games (Belot, Santase, Blackjack) on PixiJS 8 + TypeScript + RxJS + XState 5, with a docs site and a showcase. Owner: Martin. Full documentation (Bulgarian) is in `docs/` – read `docs/README.md` and the chapter for the area you touch before changing it.

## Working with Martin
- Reply in **Bulgarian**, short: he works from a phone. Lead with the result.
- After each change: run the checks, commit on `main`, push, wait for the deploy (`gh run list -R martinBrankov/Card-games -L 1`), then end the reply with the link and a cache-buster: `https://martinbrankov.github.io/Card-games/play.html?game=<id>&v=<short sha>` (or the docs page, e.g. `…/Card-games/?v=<sha>#/assets/gold`).
- He reports visual problems with phone screenshots. Reproduce at 390 × 844, fix, and **look at your own screenshots** (crop and zoom) before saying it is fixed.
- Keep `docs/` true: a change to architecture, games, components, assets or tooling updates its chapter.

## Rules of the code
- Package boundaries (checked by `node scripts/check-architecture.mjs`): elements → nothing · components → elements · game → components (+ rxjs, xstate; no pixi.js) · core → all · docs → core data modules.
- Every element / component / game has three layers: `config` (with `texts` and `assets`), `commands`, `output` (typed RxJS `SignalBus`).
- A game = `<Game>Factory` (asset roles, components, logic) + `<Game>Logic` (XState machine over pure functions in `moves.ts`; commit steps with `enqueue.assign(() => step.context)`) + `<Game>Game` (wiring, layout on a 400-wide FRAME). Games put only components on the scene; if something new must appear, make a component first.
- `GameHost` (game) ↔ `ContainerGameHost` (core): `create()`, `loadPack()` → `LoadedPack { skin, roles }`; a pack's theme goes into the game's own DI scope.
- Assets live in `public/asset-packs/` (`index.json`: roles, decks, packs; `<pack>/pack.json`: assets, extras, skin, theme). Pack `gold` is the gold skin (`src/game/skins/GoldSkin.ts`), default for all games.
- 9-slice: slices are in texture points (`@2x` → half the pixels) and must hold the whole rounded corner; framed pictures drawn bigger than shown use `scale: 'fit'`.
- Card faces are optional roles `card<code>` (`card7C`, `card10H`, `cardAS`); decks are `DeckKind` `'full' | '7-A' | '9-A'`.
- Constants at the top of a file, one job per method, a doc comment (English) on every class; texts for people are Bulgarian and live in game configs.

## Checking (no npm in the cloud session)
```bash
tools/check/setup.sh      # once per session: clones pixi.js / rxjs / xstate sources into tools/check/.vendor
tools/check/all.sh        # boundaries, typecheck, logic simulations, bundle, browser smoke test
python3 tools/check/shot.py "play.html?game=belot" --tap 195,748 --name belot   # screenshots after taps
```
Screenshots land in `tools/check/.shots/`. See `tools/check/README.md`.

## Image work
- Python with Pillow / numpy / scipy; open files that came from outside with `python3 -I`.
- `scripts/build-gold-deck.py` rebuilds the 52 gold card faces; `scripts/flatten-plate.py` evens the inside of framed buttons / plates for 9-slice.
