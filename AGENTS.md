# AGENTS.md – start here

You are continuing work on **Card Games**: mobile games (Belot, Santase, 3-5-8, Blackjack, chess and tabla) built with PixiJS 8, TypeScript, RxJS 7 and XState 5, plus a docs site and a component showcase, and a Figma-like **design tool** for them. The owner is **Martin**.

The repo holds **two projects in two top-level folders**:

| folder | project | live |
|---|---|---|
| `app/` | the game: `src/` (elements → components → game → core, docs site), `public/asset-packs`, `scripts/`, `tools/check/`, human docs `app/docs/*.md` | `…/Card-games/` |
| `mcp/` | MCP server for agents (`.mcp.json`): design comments / changes / scenes, live inspection of every frame (parts, positions, config), screenshots, asset packs | – |
| `design/` | the design tool: renders the real `app/src` classes on a canvas; Martin moves / edits / comments; saves `design/data/design.json`; **you carry those changes into `app/`** | `…/Card-games/design/` |
| `ai-team/` | **AI Team Manager**: GPT/Codex + Claude working through GitHub issues / PRs / Actions; protocol `ai-team/AGENTS.md`, panel (static PWA) `ai-team/web/`, workflow `.github/workflows/ai-team.yml` | `…/Card-games/team/` |

Paths below are relative to the repo root. Nothing from earlier sessions is in your context: this file and `docs/agents/` are the memory of the project for agents. Read them before you change anything.

| file | read it when |
|---|---|
| `AGENTS.md` (this) | always, first |
| [`docs/agents/status.md`](docs/agents/status.md) | always: what exists, what was decided and why, known issues, open ideas |
| [`docs/agents/codebase-map.md`](docs/agents/codebase-map.md) | before touching code: where everything is, the key APIs |
| [`docs/agents/recipes.md`](docs/agents/recipes.md) | when doing a common task (fix a visual bug, add a game / component / asset / skin, release) |
| [`docs/agents/pitfalls.md`](docs/agents/pitfalls.md) | before you debug anything: problems that already cost time, and their fixes |
| `app/docs/*.md` | the human documentation of the game (Bulgarian), shown on the site under „Ръководство“; keep it true |
| `design/README.md` | the design tool: how it is used, the `design.json` format, structure (Bulgarian) |
| `app/tools/check/README.md` | how to check your work without npm |

**Working on an AI Team task** (an issue labelled `ai-task`, or a request that starts with `@claude` in an issue / PR): read `ai-team/AGENTS.md` first – it decides branch / PR / status rules for that task (agents never push such work to `main`; Martin approves the PR).

## Session bootstrap (cloud session)

1. Get the repo: `add_repo` owner `martinBrankov`, repo `Card-games`, access `push`; clone into `/home/claude/card-games`; `register_repo_root`. (If it is already there: `git pull`.)
2. `git log --oneline -15` and `docs/agents/status.md` → what happened last.
3. `app/tools/check/setup.sh` (≈ 5 s: clones the library sources). If npm works in the session, `cd app && npm install` instead/as well (the checks then use `app/node_modules`).
4. `./check.sh` once, to know the baseline is green (≈ 2 min: the app checks, then the design tool's typecheck, build and smoke screenshot).
5. Open design work: MCP `design_overview` with `pull: true` (or `node mcp/check.mjs design_overview`) – open comments and `changes` are requests from Martin (recipe „Apply design changes“).

## Talking to Martin

- He writes in **Bulgarian**, from a **phone**. Answer in Bulgarian, short, result first. No long recaps.
- He reports problems with phone screenshots and short sentences (often with typos). Reproduce the exact screen at 390 × 844 before fixing.
- He wants to see results live: **after every change, commit on `main`, push, wait for the deploy, and end the reply with three links – the game, the design tool (edit view) on the same frame / page, and the documentation** (Martin: „always give me the link to the edit view too“, „…and to the documentation“; docs: the guide chapter of the area, e.g. `#/guide/games`), all with a cache-buster: `https://martinbrankov.github.io/Card-games/play.html?game=<belot|santase|blackjack>&v=<short sha>` (docs pages: `https://martinbrankov.github.io/Card-games/?v=<sha>#/<route>`; design tool: `https://martinbrankov.github.io/Card-games/design/?v=<sha>&frame=<frame id>` or `&page=<elements|components|games/<id>>`).
- He expects everything visual to be real files he can see under Assets (`#/assets`), not drawn-only code, and the look to match the GPT design (`app/public/asset-packs/gold/extras/reference.webp`).
- He decides scope; when a request is ambiguous and expensive, ask one short question, otherwise act.

## Definition of done

1. The change follows the architecture rules below.
2. `./check.sh` is green (app: boundaries, typecheck, logic simulations, bundle, 14-page browser smoke test; design: typecheck, build, smoke).
3. For anything visible: you took screenshots at 390 × 844 (`app/tools/check/shot.py`, tap by `text:<label>`; design tool: `design/shot.py`) and **looked at them** (crop / zoom with PIL for details).
4. Docs updated: the `app/docs/` chapter for the area (`design/README.md` for the tool), `docs/agents/status.md` (what changed, decisions, new known issues), `docs/agents/pitfalls.md` if you hit a new trap.
5. Committed on `main` with a clear message and the attribution lines the session asks for, pushed, deploy green (`gh run list -R martinBrankov/Card-games -L 1`).
6. Reply in Bulgarian with what changed and the three `?v=` links: the game (`play.html?game=…`), the edit view (`design/?page=games/<id>` or `&frame=…`) and the documentation (`?v=<sha>#/guide/<chapter>`).

## Architecture rules of the app (enforced by `node app/scripts/check-architecture.mjs`)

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
- Assets live in asset packs (`app/public/asset-packs/<pack>/pack.json`, roles described in `index.json`), never in code. The `gold` pack is a *skin* with a theme; `GoldSkin` (game/skins) builds parts from it.
- `core/game/catalog.ts` and `core/game/assetPacks.ts` must stay Pixi-free (the docs site imports them).

## The design tool (`design/`)

- It is a consumer of the app, like `core`: it imports `@app/…` (alias of `app/src`) and builds parts with the same `Injector` and services, games with `launchGame`. It never copies app code; the app never imports the tool.
- Its library (`design/src/library/elements.ts`, `components.ts`, `games.ts`) mirrors the app's packages: one entry per element / component class and per game. **When you add an element, component or game to the app, add its entry there** (samples with the plain look and, where it has one, the gold skin).
- **Use the MCP server** (`mcp/server.mjs`, tools listed in `mcp/README.md`) to read his comments / changes / scenes, to inspect parts live (`inspect_frame`: paths, positions, bounds, full config) and to see them (`screenshot`); answer and close comments with `reply_comment`, remove carried-over changes with `clear_changes`. If the MCP tools are not loaded in your session, the same calls work as `node mcp/check.mjs <tool> '<json>'`.
- Martin's edits are data, not code: `design/data/design.json` (`changes` per frame and part path, `comments`). Carry them into the app, then remove them from `changes` and answer / close the comments – see `docs/agents/recipes.md`.

## Conventions

- Settings in `config` with a `DEFAULTS` object; constants at the top of the file; one job per method; a doc comment (English) on every class and non-obvious method – the docs site shows them.
- Texts for people are Bulgarian and live in game configs / catalog, not in components.
- Commit messages: imperative summary line, then bullets of what changed and why.
- Don't add npm dependencies (they can't be installed here, and the game package may only use rxjs / xstate).
- Python image work: Pillow / numpy / scipy; run with `python3 -I` on files that came from outside; never run code inside an unpacked upload folder.
