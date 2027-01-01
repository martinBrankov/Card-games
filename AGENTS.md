# AGENTS.md – start here

You are continuing work on **Card Games**: mobile games (Belot, Santase, 3-5-8, Blackjack, chess and tabla) built with PixiJS 8, TypeScript, RxJS 7 and XState 5, plus a docs site and a component showcase, and a Figma-like **design tool** for them. The owner is **Martin**.

The repo holds **two projects in two top-level folders**:

| folder | project | live |
|---|---|---|
| `app/` | the game: `src/` (elements → components → game → core, docs site), `public/asset-packs`, `scripts/`, `tools/check/`, human docs `app/docs/*.md` | `…/Card-games/` |
| `mcp/` | MCP server for agents (`.mcp.json`): design comments / changes / scenes, live inspection of every frame (parts, positions, config), screenshots, asset packs | – |
| `design/` | the design tool: renders the real `app/src` classes on a canvas; Martin moves / edits / comments; saves `design/data/design.json`; **you carry those changes into `app/`** | `…/Card-games/design/` |
| `lobby/` | the **lobby**: every game of the catalog as banners, by kind (Карти / Казино / Настолни / Други); kinds and banner shapes in `lobby/data/lobby.json`, pictures in `lobby/banners/`; DOM + CSS grid, no Pixi; reads the app's catalog (`@app/core/game/catalog`) | `…/Card-games/lobby/` |
| `site/` | static pages with description and rules of every game, for people and search engines (`/igri/<game>/`, `sitemap.xml`); texts in `site/data/`, keywords in `site/README.md`; Node only, no scripts in the pages | `https://gamuko.com/igri/` |
| `server/` | real game servers (Node, no npm deps): `server/associations/` = WebSocket server of „Съзвучия“ (the same `AssociationsServer` the page runs for the demo), `server/flight/` = the same for „Полет“ (`FlightServer`); each has `start.mjs`, `test.mjs`, README with hosting; `server/deploy/` = setup of the Hetzner server that runs both (Caddy, systemd, auto-deploy of green `main`) | `wss://api.gamuko.com/<game>`; the platform's games in instances, `/s92/games/<game>` … (Hetzner, see `server/deploy/README.md`) |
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
| [`docs/gpt-assets/`](docs/gpt-assets/README.md) | which pictures every game has from GPT, which are flat / drawn by code or by Claude, and the prompts for the missing ones (for GPT; keep the ✅ / ❌ tables true) |
| `design/README.md` | the design tool: how it is used, the `design.json` format, structure (Bulgarian) |
| `app/tools/check/README.md` | how to check your work without npm |

**Working on an AI Team task** (an issue labelled `ai-task` or an `@claude` request): read `ai-team/AGENTS.md` for issue tracking and reporting. The [publication rule below](#publication) applies to every agent.

## Publication

**Всеки агент, включително GPT/Codex и Claude, комитва всички промени по възложената задача директно в `main`, изчаква автоматичния билд и публикуването в GitHub Pages и чак тогава изпраща актуалните линкове на Мартин.** Това важи и за документация, асети и корекции.

1. Синхронизирай с `origin/main`, провери промените и включи само файловете по задачата. Запази чуждата работа. Направи комит и изпрати промените в `main` без принудително презаписване. Обичайният ред не изисква PR или отделно одобрение за всяка задача.
2. Запиши пълния SHA на изпратения комит. В [GitHub Actions](https://github.com/martinBrankov/Card-games/actions/workflows/deploy.yml) проследи точно `deploy.yml` за събитието `push` в `main` с този SHA. Изчакай успешно приключване на **build** и **deploy**. Проверка на PR или пропуснато публикуване не потвърждават нова версия.
3. Ако по-нов комит измести изпълнението, провери, че съдържа промените, и изчакай неговото публикуване. Използвай краткия SHA на действително публикуваната версия във всички [линкове](#the-links), включително [лобито](https://martinbrankov.github.io/Card-games/lobby/).
4. При грешка провери логовете, отстрани причината в рамките на задачата и изчакай новото изпълнение. Ако липсват права или средата изисква PR, спази ограничението и опиши пречката в „Какво остава“. До успешно публикуване обозначавай линка към предишната работеща версия като такъв.

Виж [стъпките за публикуване](docs/agents/recipes.md#release).

## Session bootstrap (cloud session)

1. Get the repo: `add_repo` owner `martinBrankov`, repo `Card-games`, access `push`; clone into `/home/claude/card-games` with `git clone --filter=blob:none --single-branch` (the history holds ~2 GB of GPT originals; they now live in the branch `gpt-originals`); `register_repo_root`. (If it is already there: `git pull`.)
2. `git log --oneline -15` and `docs/agents/status.md` → what happened last.
3. `app/tools/check/setup.sh` (≈ 5 s: clones the library sources). If npm works in the session, `cd app && npm install` instead/as well (the checks then use `app/node_modules`).
4. `./check.sh` once, to know the baseline is green (≈ 2 min: the app checks, then the design tool's typecheck, build and smoke screenshot).
5. Open design work: MCP `design_overview` with `pull: true` (or `node mcp/check.mjs design_overview`) – open comments and `changes` are requests from Martin (recipe „Apply design changes“).

## Talking to Martin

- He writes in **Bulgarian**, from a **phone**. Answer in Bulgarian, short, result first. No long recaps.
- He reports problems with phone screenshots and short sentences (often with typos). Reproduce the exact screen at 390 × 844 before fixing.
- He wants to see results live: after every change, commit on `main`, push, wait for the deploy, then reply in the **reply format** below, which ends with **four links** (see „The links“) – the lobby link in **every** reply.
- He expects everything visual to be real files he can see under Assets (`#/assets`), not drawn-only code, and the look to match the GPT design (`app/public/asset-packs/gold/extras/reference.webp`).
- **Every new picture is GPT's** (Martin, 10.12.2026: „всички нови асети да се оставят за генериране от GPT“): when something new must be seen, order it in `docs/gpt-assets/` (code, role, shape, background, English description, and a text for Codex in its README) and put only a temporary placeholder of the same name in the game (`app/scripts/game-packs/placeholders.py`), which GPT's picture replaces by name (`import.py`). Never make the final art yourself. Lines and grids stay code (geometry).
- He decides scope; when a request is ambiguous and expensive, ask one short question, otherwise act.

## Reply format

Всеки агент (GPT/Codex, Claude и други) прилага този формат във **всеки отговор към Мартин** в чата и в GitHub, включително при въпрос, частичен резултат, блокирана задача или работа без комит. Пиши кратко на български. Запази задължителните маркери на AI Team в началото на коментара.

```markdown
**Заявка**

<Какво поиска Мартин с едно изречение.>

**Какво направих**

<Конкретният резултат, как го проверих и къде е достъпен.>

**Какво остава**

<Какво предстои, какво е блокирано и защо. Ако задачата е завършена, напиши „Нищо.“>

**Какво трябва да направиш ти**

<Точното действие, въпрос или решение за Мартин с нужния линк. Ако няма такова, напиши „Нищо.“>

[🏠 Лоби](https://martinbrankov.github.io/Card-games/lobby/?v=<sha>)
```

- Завършвай всяка задача в GamePlatform с кратък статус в този ред — **Какво направих**, **Какво остава**, **Какво трябва да направиш ти** и на последния ред **🏠 Лоби**. Дори при „Нищо.“ запази съответния раздел. Разграничавай оставащата работа на агента от действията за Мартин.
- При промени добави линковете за играта, редактора и документацията преди линка за лобито. При отворена заявка за сливане добави линк към нея в отчета и уточни дали промените са публикувани.
- Винаги завършвай с активен линк към последното успешно публикувано лоби от `main`. Замени `<sha>` с краткия хеш на публикуваната версия. Ако не можеш да го провериш, използвай [🏠 Лоби](https://martinbrankov.github.io/Card-games/lobby/) без параметър и отбележи, че версията не е потвърдена.

## The links

Every reply that changed something ends with four live links, **all with the same cache-buster `v=<short sha>`** of the commit that is deployed (Martin: „always give me the link to the edit view too“, „…and to the documentation“, „always give me the link to the latest lobby“). The lobby link is in **every** reply, also when nothing was committed: then with the sha of the latest green deploy of `main`.

| link | URL | which one |
|---|---|---|
| game | `https://martinbrankov.github.io/Card-games/play.html?game=<id>&v=<sha>` | the game you changed; ids: `belot`, `santase`, `358`, `chess`, `tabla`, `blackjack` (catalog `app/src/core/game/catalog.ts`). Change outside one game (component, element, tool) → the game where it shows best |
| edit view | `https://martinbrankov.github.io/Card-games/design/?v=<sha>&page=games/<id>` | same game's page in the design tool; for a part on its own: `&page=elements` / `&page=components`, or `&frame=<frame id>` to open one frame (`list_frames` gives ids) |
| documentation | `https://martinbrankov.github.io/Card-games/?v=<sha>#/guide/<chapter>` | the guide chapter of the area: `games`, `elements-and-components`, `assets-and-skins`, `architecture`, `app`, `lobby`, `development` (files `app/docs/<chapter>.md`); other pages: `#/assets`, `#/games` |
| lobby | `https://martinbrankov.github.io/Card-games/lobby/?v=<sha>` | always the same page, the newest deploy (every reply) |

Follow [Publication](#publication) and the [release checklist](docs/agents/recipes.md#release) to identify the deployed SHA.

## Definition of done

1. The change follows the architecture rules below.
2. `./check.sh` is green (app: boundaries, typecheck, logic simulations, unit tests, bundle, browser smoke test of every game; design: typecheck, build, smoke; lobby: tests, account tests, typecheck, build, smoke; backoffice; servers). CI runs the same script on every push (`.github/workflows/checks.yml`, beside the deploy) and plays every game in a browser (`play.yml`); a red run after your push is yours to fix. New behaviour comes with its test and a fixed bug with the test that shows it (which kind goes where: `app/tools/check/README.md`); after a change in a game also run `python3 app/tools/check/play.py <id>`.
3. For anything visible: you took screenshots at 390 × 844 (`app/tools/check/shot.py`, tap by `text:<label>`; design tool: `design/shot.py`) and **looked at them** (crop / zoom with PIL for details).
4. Docs updated: the `app/docs/` chapter for the area (`design/README.md` for the tool), `docs/agents/status.md` (what changed, decisions, new known issues), `docs/agents/pitfalls.md` if you hit a new trap.
5. All changes for the task are on `main`. The `build` and `deploy` jobs for the published SHA succeeded as described in [Publication](#publication).
6. Follow the [reply format](#reply-format) for every agent and include the [live links](#the-links).

## Architecture rules of the app (enforced by `node app/scripts/check-architecture.mjs`)

```
core        → game, components, elements     npm: anything
game        → components                     npm: rxjs, xstate   (never pixi.js)
components  → elements                       npm: pixi.js, rxjs, three   (three only for 3D parts, loaded lazily)
elements    → (nothing)                      npm: pixi.js, rxjs
docs        → core data modules only         npm: virtual:docs-model, virtual:docs-guide
pages       → core (+ page helpers, shared)  npm: none   (src/*.ts: play.ts, showcase.ts …; STANDALONE prototypes listed in the script)
```

The script checks static and dynamic (`import('…')`) imports. A page that builds its own scene (`sprint.ts`, `wolf.ts`, `samurai-stage.ts`) is a known exception in `STANDALONE`; don't add another one – make it a catalog game.

- Every element / component / game has three layers: input `config` (with `texts`, `assets`), communication `commands`, `output` – typed RxJS `SignalBus`es. Parts never hold references to each other's internals; they talk through signals, wired by the level above.
- A game = **Factory** (asset roles, builds configured components and the logic) + **Logic** (XState machine; rules are pure functions returning `Step { context, events }`) + **Game** (wiring + layout). Games put **only components** on the scene; if something new must appear, write a component first.
- Games never import `core`: they depend on the `GameHost` interface (game/base), implemented by `ContainerGameHost` (core).
- **One continuous scene per game** (Martin, 13.12.2026, „без бекграунд в бекграунда“). Use a single full-screen background. Keep the playfield transparent over it. Never repeat the scenery inside a smaller rectangle. Functional surfaces (paper, boards, water below the horizon) must fit the scene. Check a running round on phone and desktop, including motion, collisions, and the result.
- Assets live in asset packs (`app/public/asset-packs/<pack>/pack.json`, roles described in `index.json`), never in code. The `gold` pack is a *skin* with a theme; `GoldSkin` (game/skins) builds parts from it.
- `core/game/catalog.ts` and `core/game/assetPacks.ts` must stay Pixi-free (the docs site imports them).
- Games are loaded on demand: `GAME_ENTRIES` maps each id to `() => import('<folder>/entry')`, so a page only downloads the game it shows. Core must not import a game folder statically or the `game` barrel's values (only `game/base/*`), or every game lands in the first download again.

## The design tool (`design/`)

- It is a consumer of the app, like `core`: it imports `@app/…` (alias of `app/src`) and builds parts with the same `Injector` and services, games with `launchGame`. It never copies app code; the app never imports the tool.
- Its library (`design/src/library/elements.ts`, `components.ts`, `games.ts`) mirrors the app's packages: one entry per element / component class and per game. **When you add an element, component or game to the app, add its entry there** (samples with the plain look and, where it has one, the gold skin).
- **Use the MCP server** (`mcp/server.mjs`, tools listed in `mcp/README.md`) to read his comments / changes / scenes, to inspect parts live (`inspect_frame`: paths, positions, bounds, full config) and to see them (`screenshot`); answer and close comments with `reply_comment`, remove carried-over changes with `clear_changes`. If the MCP tools are not loaded in your session, the same calls work as `node mcp/check.mjs <tool> '<json>'`.
- Martin's edits are data, not code: `design/data/design.json` (`changes` per frame and part path, `comments`). Carry them into the app, then remove them from `changes` and answer / close the comments – see `docs/agents/recipes.md`.

## The lobby (`lobby/`)

- A consumer of the app like the design tool, but Pixi-free: it imports only `@app/core/game/catalog`. A new game appears by itself (in the kind marked `rest`); to place it, add `{ "id", "shape", "mark" }` to a kind in `lobby/data/lobby.json`.
- **The live lobby and flags are in the database** (Martin, 19.12.2026: „Всичко трябва да минава през базата и през сървъра ни“): the backoffice saves them through our server (`server/platform/site-store.mjs`), the published lobby and `play.html` read `https://api.gamuko.com/site/<lobby|flags>.json`. Once the database is connected, `lobby/data/lobby.json` and `shared/flags.json` are only the first value and the fallback: a change there does not reach the live site – except for a game the saved lobby does not list yet: it goes to the kind, shape and badge `lobby.json` gives it (`withNewGames`), so place every new game there. Placements and flags change in the backoffice on admin.gamuko.com (tell Martin what to set); never write to GitHub from the backoffice again.
- Banner shapes (`hero`, `landscape`, `wide`, `tower`, `tall`, `slim`, `square`, `small` or `"WxH"` cells) are packed without holes by the pure `lobby/src/model/packer.ts` (tested in `lobby/tests`); pictures `lobby/banners/<id>-wide|tall|square.webp` are found by name at build time. Human guide: `app/docs/lobby.md`.

## Conventions

- Settings in `config` with a `DEFAULTS` object; constants at the top of the file; one job per method; a doc comment (English) on every class and non-obvious method – the docs site shows them.
- Texts for people are Bulgarian and live in game configs / catalog, not in components.
- Commit messages: imperative summary line, then bullets of what changed and why.
- Don't add npm dependencies (they can't be installed here, and the game package may only use rxjs / xstate).
- Library versions are pinned exactly in `app/package.json` and `app/package-lock.json` (committed); CI runs `npm ci`, and `app/tools/check/setup.sh` clones the same versions. Change a version only on purpose, in both files, with `./check.sh`.
- Python image work: Pillow / numpy / scipy; run with `python3 -I` on files that came from outside; never run code inside an unpacked upload folder.
