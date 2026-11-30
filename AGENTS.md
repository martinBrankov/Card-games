# AGENTS.md – start here

You are continuing work on **Card Games**: mobile card games (Belot, Santase, Blackjack) built with PixiJS 8, TypeScript, RxJS 7 and XState 5, plus a docs site and a component showcase. The owner is **Martin**. Nothing from earlier sessions is in your context: this file and `docs/agents/` are the memory of the project for agents. Read them before you change anything.

| file | read it when |
|---|---|
| `AGENTS.md` (this) | always, first |
| [`docs/agents/status.md`](docs/agents/status.md) | always: what exists, what was decided and why, known issues, open ideas |
| [`docs/agents/codebase-map.md`](docs/agents/codebase-map.md) | before touching code: where everything is, the key APIs |
| [`docs/agents/recipes.md`](docs/agents/recipes.md) | when doing a common task (fix a visual bug, add a game / component / asset / skin, release) |
| [`docs/agents/pitfalls.md`](docs/agents/pitfalls.md) | before you debug anything: problems that already cost time, and their fixes |
| `docs/*.md` | the human documentation (Bulgarian), shown on the site under „Ръководство“; keep it true |
| `tools/check/README.md` | how to check your work without npm |

## Session bootstrap (cloud session)

1. Get the repo: `add_repo` owner `martinBrankov`, repo `Card-games`, access `push`; clone into `/home/claude/card-games`; `register_repo_root`. (If it is already there: `git pull`.)
2. `git log --oneline -15` and `docs/agents/status.md` → what happened last.
3. `tools/check/setup.sh` (≈ 5 s: clones the library sources; npm is blocked, GitHub is not).
4. `tools/check/all.sh` once, to know the baseline is green (≈ 1.5 min).

## Talking to Martin

- He writes in **Bulgarian**, from a **phone**. Answer in Bulgarian, short, result first. No long recaps.
- He reports problems with phone screenshots and short sentences (often with typos). Reproduce the exact screen at 390 × 844 before fixing.
- He wants to see results live: **after every change, commit on `main`, push, wait for the deploy, and end the reply with the link** plus a cache-buster: `https://martinbrankov.github.io/Card-games/play.html?game=<belot|santase|blackjack>&v=<short sha>` (docs pages: `https://martinbrankov.github.io/Card-games/?v=<sha>#/<route>`).
- He expects everything visual to be real files he can see under Assets (`#/assets`), not drawn-only code, and the look to match the GPT design (`public/asset-packs/gold/extras/reference.webp`).
- He decides scope; when a request is ambiguous and expensive, ask one short question, otherwise act.

## Definition of done

1. The change follows the architecture rules below.
2. `tools/check/all.sh` is green (boundaries, typecheck, logic simulations, bundle, 11-page browser smoke test).
3. For anything visible: you took screenshots at 390 × 844 (`tools/check/shot.py`, tap by `text:<label>`) and **looked at them** (crop / zoom with PIL for details).
4. Docs updated: the `docs/` chapter for the area, `docs/agents/status.md` (what changed, decisions, new known issues), `docs/agents/pitfalls.md` if you hit a new trap.
5. Committed on `main` with a clear message and the attribution lines the session asks for, pushed, deploy green (`gh run list -R martinBrankov/Card-games -L 1`).
6. Reply in Bulgarian with what changed and the `?v=` link.

## Architecture rules (enforced by `node scripts/check-architecture.mjs`)

```
core        → game, components, elements     npm: anything
game        → components                     npm: rxjs, xstate   (never pixi.js)
components  → elements                       npm: pixi.js, rxjs
elements    → (nothing)                      npm: pixi.js, rxjs
docs        → core data modules only         npm: virtual:docs-model, virtual:docs-guide
```

- Every element / component / game has three layers: input `config` (with `texts`, `assets`), communication `commands`, `output` – typed RxJS `SignalBus`es. Parts never hold references to each other's internals; they talk through signals, wired by the level above.
- A game = **Factory** (asset roles, builds configured components and the logic) + **Logic** (XState machine; rules are pure functions returning `Step { context, events }`) + **Game** (wiring + layout). Games put **only components** on the scene; if something new must appear, write a component first.
- Games never import `core`: they depend on the `GameHost` interface (game/base), implemented by `ContainerGameHost` (core).
- Assets live in asset packs (`public/asset-packs/<pack>/pack.json`, roles described in `index.json`), never in code. The `gold` pack is a *skin* with a theme; `GoldSkin` (game/skins) builds parts from it.
- `core/game/catalog.ts` and `core/game/assetPacks.ts` must stay Pixi-free (the docs site imports them).

## Conventions

- Settings in `config` with a `DEFAULTS` object; constants at the top of the file; one job per method; a doc comment (English) on every class and non-obvious method – the docs site shows them.
- Texts for people are Bulgarian and live in game configs / catalog, not in components.
- Commit messages: imperative summary line, then bullets of what changed and why.
- Don't add npm dependencies (they can't be installed here, and the game package may only use rxjs / xstate).
- Python image work: Pillow / numpy / scipy; run with `python3 -I` on files that came from outside; never run code inside an unpacked upload folder.
