# Recipes (for agents)

Step-by-step for the tasks that come up. App paths (`src/…`, `public/…`, `tools/check/…`, `scripts/…`, `docs/*.md`) are inside **`app/`** – run those commands from `app/` or prefix them. Every recipe ends with **Release** (bottom).

## Apply design changes (from the design tool)

Martin works in the design tool (`design/`, live at `…/Card-games/design/`) and saves `design/data/design.json`. Each `changes[frame][path]` and each open comment is a request to change the app.

1. MCP `design_overview {pull: true}`, then `list_comments`, `list_changes`, `get_scene` (or `node mcp/check.mjs <tool> '<json>'`); the raw data is `design/data/design.json`. Frames `games/<id>@<scene>` are **scenes**: a paused moment of the game (picture `design/data/scenes/<scene>.webp` – look at it; `scenes[].state` = the machine state / phase). Their changes and comments apply only in that state (e.g. buttons during bidding): implement them for that phase (in the game's wiring / layout per phase), not for the whole game. List the open comments and the changes (frame, path, `label`, config / position). For a comment, `target` is the part it is about and `x, y` the pin in frame px.
2. See what he sees: MCP `screenshot {frame, path?}` and `inspect_frame {frame, path?}` (live parts with his changes applied: positions, bounds in frame px, config), and the current app (`app/tools/check/shot.py`).
3. Carry each change into the code where it belongs, not as a one-off: a component's look / size → its `DEFAULTS` or the skin (`app/src/game/skins/GoldSkin.ts`); a part inside a game → the game's factory (settings) or `layout()` (`place(part, x, y)` in `FRAME` units: `frameX = (x - left) / scale`, with `scale = min(390 / FRAME.width, 796 / FRAME.height)`, `left = (390 - FRAME.width · scale) / 2`, same for y with `top`); texts → the game config / catalog. Ask Martin one short question when a comment is ambiguous.
4. MCP `clear_changes {frame, path?}` for each carried-over change; `reply_comment {id: "#n", text: "<what was done, in Bulgarian>"}` closes a handled comment (`close: false` to leave it open with a question). These write `design/data/design.json` – commit it with the code.
5. After code changes, MCP `reload_design` (rebuild) before inspecting / screenshotting again.
6. Take the same screenshots of the tool (now without changes it must look like Martin's edit) and of the game; look at them. `./check.sh`.
7. Release; link the game and the tool frame: `…/Card-games/design/?v=<sha>&frame=<frame>` (opens its page).

## Fix a visual bug from a phone screenshot

1. Find the screen: which game / page, which state (bidding, after a deal, menu open…). Martin's screenshots are ~1080 × 2340 (DPR ≈ 2.77); the page is 390 CSS px wide; the game sits under the 48 px top bar of `play.html`.
2. Reproduce:
   ```bash
   node tools/check/build.mjs
   python3 tools/check/shot.py "play.html?game=belot" --name before                 # after loading
   python3 tools/check/shot.py "play.html?game=blackjack" --tap "text:Раздай" --name bj   # tap a button by its label
   python3 tools/check/shot.py "play.html?game=belot" --tap 31,108 --wait 1500 --name menu  # tap by CSS px
   ```
   Then `Read` the PNG. For detail, crop and enlarge with PIL (`Image.crop(...).resize(..., Image.NEAREST)`), and compare with Martin's crop side by side.
3. Find the cause before changing anything. Look at the source picture too (`public/asset-packs/<pack>/…`): many problems are in the picture or its slices, not in code (see `pitfalls.md`).
4. Fix, rebuild, take the same screenshots, look again. Check the other games that use the same part.
5. Write the trap into `docs/agents/pitfalls.md` if it was not obvious.

## Change how a part looks in the gold skin

- Buttons, plates, banner, dialogs, avatars come from `src/game/skins/GoldSkin.ts`. Change it there, not in a factory, so all three games follow.
- A framed picture (button / plate): `{ texture, slice, scale: 'fit' }`; slices in points must hold the whole rounded corner. If the picture's inside is uneven or has text: `python3 scripts/flatten-plate.py <file> <inset px> <inner radius px> [out]`.
- Colors and fonts of everything else: `theme` in `public/asset-packs/gold/pack.json` (`"#rrggbb"`).

## Add or replace a picture in a pack

1. Uploaded files arrive in `/mnt/user-data/uploads/`. Unpack archives into a **new empty folder** (not the repo), read them with `python3 -I`, never execute anything from there.
2. Convert to WebP. If the picture is meant to be shown at half its pixel size, name it `<name>@2x.webp` (Pixi then treats it as resolution 2). GPT pictures often have a fake checkerboard background and an uneven inside: cut by alpha, flatten (see `build-gold-deck.py` / `flatten-plate.py` for the techniques).
3. Put it in `public/asset-packs/<pack>/`; register the role in `pack.json` → `assets` (or `extras` with a `note` if no game uses it yet); describe a new role in `index.json` → `roles`.
4. Use it from a factory with `this.asset('<role>')` and add the role to `assetRoles` (required) or `optionalAssetRoles`.
5. Check `#/assets/<pack>` on the docs site (every file must show there) and the game.

## GPT pictures for a game (from `docs/gpt-assets/`)

1. Files come as `<game>-<name>.png` from Martin (ChatGPT) or in `ai-team/data/assets/gpt/<game>/` from Codex; the code (`go/board`) is in the game's table in `docs/gpt-assets/<group>.md`. Look at each one first (right subject, real alpha, no text, no fake checkerboard).
2. Cut to the visible part / the asked shape, convert to WebP (`@2x` when shown at half size), put it in the game's pack and register the role (recipe above). Sets (stones, pieces, chips) get the same size and centre. For the gold puzzles / board games this is `app/scripts/gold-games/import.py` (a table code → cut / size; add new codes there), for Морска битка `app/scripts/battleship/import.py`, for Не се сърди / Руни / Съзвучия / Маджонг / Шашки and every game's themed background `app/scripts/game-packs/import.py` (an optional code prefix re-imports one game). A new gold-pack game gets its background as role `GameFactory.backgroundRole('<id>')` → `gold.backdrop({ cover })` (cards keep the table) or `new PuzzleKit(…, cover)` (puzzles drop it) (also narrows the 2 : 3 background to a phone by cutting strips of plain felt – a cover-fit 2 : 3 picture loses its side decoration on a phone); describe every role by its exact name in `index.json`.
3. Make the component use the picture instead of drawing, as an **optional** asset (null / missing → drawn as before; roles in `optionalAssetRoles`). Done for `StoneBoard`, `CellGrid`, `GemBoard`, `SlidingBoard`, `MancalaBoard`, `DotsBoard`, `LadderBoard`, `Gallows`, `LetterPicker`; still drawn: `Chip`, `Badge`, `CardPile` slots, `DefenseHud` / `DefenseShop` / `TowerMenu`. Use `components/base/boardPicture.ts`: measure the picture's frame (a colour profile across the edge) and pass it as `inset` (fractions) – the play area keeps its cell size and the picture grows around it; trays of any shape → `framePicture` (nine-slice). A picture with its own grid (ludo, mancala, ladders) is measured too, and its links / places must match the rules (overlay the numbers on it and check each).
4. Screenshot the game at 390 × 844, then change ❌ / 🟡 to ✅ in `docs/gpt-assets/` (and the summary table in its README).
5. Move the imported originals out of `main`: `ai-team/scripts/archive-gpt-originals.sh` copies every picture under `ai-team/data/assets/gpt/` (lobby banners included) to the branch `gpt-originals` (same paths, README.md files too), pushes it and stages their removal from `main` – commit that with the import. `main` keeps only the README.md lists. To re-import an old picture: `ai-team/scripts/archive-gpt-originals.sh --restore <folder>` (untracked copy), run the importer, delete the copy. Never commit originals back to `main`: ~2 GB of them made every checkout slow.

## Add or regenerate card faces

- Gold deck: `python3 scripts/build-gold-deck.py public/asset-packs/gold/extras/cards public/asset-packs/gold/cards`; roles `card<rank><suit>` (`card10H`) in `pack.json` (all 52 exist).
- A game uses its deck: `const DECK = deckCards('7-A')`, `optionalAssetRoles = DECK.map(cardFaceRole)`, card assets `{ back: this.asset('cardBack'), faces: this.cardFaces(DECK) }`.

## Add an element or a component

1. File in `src/elements/` or `src/components/` following an existing one of the same kind (config interface, commands, output, `DEFAULTS`, constructor: `super(kind, DEFAULTS, settings, context)`, `onCommand`s, `render()`).
2. Export from the package `index.ts` (components also re-export element types games need).
3. Showcase story `src/core/showcase/stories/<name>.story.ts` + add to `stories/index.ts`.
4. `docs/elements-and-components.md`: one line in the table.

## Add a game

Follow `docs/games.md` → „Нова игра“. In short:
1. `src/game/<id>/`: `types.ts`, `rules.ts`, `moves.ts` (pure → `Step`), `bot.ts`, `<Game>Logic.ts`, `config.ts` (`assetPack: 'gold'`), `<Game>Factory.ts` (gold skin when `hasSkin(GOLD, GoldSkin.roles)`), `<Game>Game.ts` (FRAME layout), `index.ts` (rename type names that would clash with other games – every folder is re-exported from the package).
2. **Register it in its own folder only** – never in a shared list (there is none any more; parallel agents used to conflict there): `game.json` (catalog data: `id`, `order`, texts in Bulgarian, `defaultPack`, `deck`; `packFiles` when the game takes files of another pack or another game's folder, or reads 3D models by name: `["gold/games/sudoku/"]`, else its single build for operators and mobile lacks them – the unit test names what is missing) and `entry.ts` (`export const entry = defineGame({ create, sounds })`). `app/scripts/games.mjs` generates the registry; catalog, `launchGame`, `src/game/index.ts`, the design tool, the smoke test and the AI Team panel pick the game up by themselves.
3. Simulation `tools/check/logic/<id>.sim.ts` (scripted scenarios + many bot games; print `✓`/`✗`, exit 1 on failure; extend `components-stub.ts` if the logic imports more from components).
4. Nothing to add for the smoke test, the unit tests of all games, `play.py`, the design tool or the lobby (all read the game folders / catalog; run `node tools/check/unit.mjs games` and `python3 tools/check/play.py <id>`; the lobby shows a new game under „Други“ until you give it a kind and a shape in `lobby/data/lobby.json`). Look at your own screenshots: `python3 tools/check/shot.py "play.html?game=<id>" --name <id>`.
5. Docs: `docs/games.md` (rules + files), `docs/agents/status.md`. Its page for search engines appears by itself; give it `slug`, `about`, `tip` and `history` in `site/data/games.json` (`site/README.md`).
6. **List its pictures for GPT**: a section in `docs/gpt-assets/<group>.md` (what it takes from a pack ✅, what the code draws ❌ with codes and prompts) + a row in the README summary.
7. **AI Team task for GPT's design** (Martin expects it for every new game, like #6 / #7 / #11): an issue with labels `ai-task`, `prio:normal`, `agent:gpt`, `status:assigned`, body in the `<!-- ai-team:task v1 -->` format (Описание with the live link and the exact pictures / sizes needed, Критерии за приемане, Засегнати файлове = the pack folder). Copy the shape of issue #11.

## Put a game at the common tables (online)

1. `<folder>/online.ts` exports `online = machineTable({...})` (turns, shots) or `arcadeTable({...})` (real time). Copy the nearest: `reversi` (board), `santase` (hidden cards), `ludo` (2–4 seats), `billiards` (a shot with physics), `air-hockey` (real time).
2. `"online": <seats>` in `game.json`, then `node app/scripts/games.mjs`. A game that fewer can play at a private table also gets `"onlineMin"` there and `minSeats` in `online.ts`: its machine takes `empty: boolean[]` as input, keeps it in its data (key `empty` in the turner's `arrays`), deals and turns past those seats, and its Game hides them (`game/base/emptySeats.ts`; copy `runes`).
3. The id in `TABLES` of `server/platform/games.mjs` (`id:folder` if they differ); a game with physics goes to `arcade` and also into the `platform-table` list of `server/deploy/Caddyfile`.
4. Add it to `app/tools/check/logic/online-games.ts` and run `node app/tools/check/logic.mjs online` (people, bots, lost connections and restarts to the end of a game; it also checks that hidden data never leaves the server).
5. Rules must be pure and take their randomness from the machine's input or `Math.random` (the server replaces it with the system's source). At a table physics runs in fixed frames of 1/60 s, the same on the server and in the page.

## Add a skin

1. New pack folder with `"skin": "<name>"`, `"theme"`, and the same roles as `GoldSkin.roles` (or a new set).
2. `src/game/skins/<Name>Skin.ts` with the same methods as `GoldSkin`; factories choose it with `hasSkin('<name>', <Name>Skin.roles)` (keep the skin roles optional in games that also have a plain look).
3. `index.json` → `packs`; docs `docs/assets-and-skins.md`.

## Add lobby banners (pictures from GPT)

1. Martin generates them with the prompt in `lobby/banners/PROMPT.md` (codes `<id>-wide` 1536 × 1024, `<id>-tall` 1024 × 1536). Treat them as uploads (new folder, `python3 -I`); if the names are not the codes, match them by looking at each picture. A **sheet** of several banners in one picture (GPT did that the first time): `python3 -I lobby/scripts/cut_sheet.py <sheet> --kind wide|tall` cuts it at the light separator lines, in the order of the PROMPT.md list (or `--ids`, `--grid RxC`).
2. `python3 -I lobby/scripts/import_art.py banner <file> <game id> wide|tall` (WebP, full size, warns on a wrong shape) and `… logo <file> <game id>` (a transparent crest → `<id>-logo.webp`, cut to its visible part, ≤ 960 px wide; shown instead of the written name). Look at every picture first and match it to its game – GPT's file names say nothing (`ChatGPT Image … -3.png`). No text and no frame in them – the lobby draws the name and the gold border; cut off a fake checkerboard / white margin if GPT added one.
3. `python3 -I lobby/scripts/small.py` – the blurred previews (`lobby/data/blur.json`, required by `lobby/check.mjs`) and half-size copies in `lobby/banners/small/` (the tiles use them on phones; without one the full picture is used, slower). Commit them with the pictures.
4. `node lobby/check.mjs` (the build lists the pictures), `python3 lobby/shot.py` and `--wide`, look at the crops of every shape (hero 2:1, slim 1:2, square). If a crop cuts the subject, set the game's `focus` (CSS `object-position`, e.g. `"10% 50%"`) or its `shape` in `lobby/data/lobby.json`, or ask for a new picture.

## Add a feature flag

1. Add the id to `FEATURES` in `shared/flags.ts` (`name` and `description` in Bulgarian for the backoffice, `default` = the value while flags.json has no entry) and an entry `{ "all": <default>, "groups": {}, "categories": {}, "games": {} }` to `shared/flags.json` (the test „published file has every flag“ asks for it).
2. Read it where the feature starts, with the game when there is one (per category / game values): a page → `loadFeatures(player, fetchFlags(), gameId)` (`app/src/featureFlags.ts`, see `play.ts`) and `features.<id>`; a Node server → `readFlags().isOn('<id>', player, game)` (`server/flags.mjs`). Off must mean the feature does nothing at all (no requests, no UI), not just hidden.
3. A test that the feature is really off (unit test in `lobby/tests/flags.test.ts` for new rules; a browser check like `lobby/test_flags.py` for a page). The backoffice lists the flag by itself; document it in the guide chapter of the feature and in `app/docs/lobby.md` → Флагове.

## Change the docs site

- Views in `src/docs/views/`, routes in `src/docs/router.ts`, tabs in `index.html`. Only Pixi-free imports (`core/game/catalog.ts`, `core/game/assetPacks.ts`, the two virtual modules).
- The guide renders `docs/*.md` (top level only; `docs/agents/` is not on the site). Order comes from the links in `docs/README.md`. Markdown subset: headings, paragraphs, lists, tables (`\|` for a pipe in a cell), fenced code (`ts` is highlighted), `code`, **bold**, links.
- New route → add it to `tools/check/smoke.py`.

## Add an element, component or game to the design tool

After adding it to the app: an entry in `design/src/library/elements.ts`, `components.ts` (samples: plain look, and the gold skin with `gold.create` / `gold.skin` / `gold.cards` when it has one; animated or centered parts in `fixed(part, w, h, originX, originY)`) or `games.ts` (games come from the catalog automatically). `design/tests/library.test.ts` builds, taps, configures and destroys every sample, and fails for a class without an entry: `node app/tools/check/unit.mjs library`. Check with `design/shot.py --js "workspace.focusFrame(workspace.frame('<level>/<name>'))"`.

## Release

Follow [Publication](../../AGENTS.md#publication) for every agent and every task, including docs and assets. Start from an up-to-date `main`. Run the relevant checks and stage all changes for the task. Review the staged diff for unrelated files before committing.

```bash
git diff --cached --check
git diff --cached --stat
git commit -m "<summary>"
git push origin HEAD:main
```

If Git rejects a push because another change arrived, integrate the new commits from `origin/main`, repeat the affected checks and push again. Never force-push. After a successful push, find the run for this exact commit.

```bash
sha=$(git rev-parse HEAD)
gh run list --workflow deploy.yml --branch main --event push --commit "$sha" \
  --json databaseId,headSha,status,conclusion
```

Wait for the run to appear. Use its numeric `databaseId` for `run_id` below.

```bash
gh run watch "$run_id" --exit-status
gh run view "$run_id" --json headSha,conclusion,jobs \
  --jq '{sha: .headSha, result: .conclusion, jobs: [.jobs[] | {name, conclusion}]}'
```

Confirm both `build` and `deploy` succeeded for that SHA. If superseded, verify the newer published commit includes the change. Use the first seven characters of the successfully deployed SHA as `v` in the links. A failed, cancelled or skipped deployment leaves the change unconfirmed. Follow the recovery steps in [Publication](../../AGENTS.md#publication).

Follow the [reply format for every agent](../../AGENTS.md#reply-format) and finish with the [live links](../../AGENTS.md#the-links), always including the lobby. Add a line to the Log in `docs/agents/status.md` (in the same commit when possible).
