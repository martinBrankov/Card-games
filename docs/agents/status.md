# Project status (for agents)

Keep this file current: at the end of every session add a line to the **Log**, and move items between **Known issues** and **Done** as they change. Newest entries go first. Keep it short (≈ 30 KB): move Log entries older than a few days to `docs/agents/log/` (the archive until 2026-12-13 is `log/until-2026-12-13.md`).

## Where things stand (rows updated 2026-12-16; the rest of the table is from 2026-12-01)

| area | state |
|---|---|
| Repo | `app/` (the game), `design/` (design tool), `lobby/`, `server/` (game, platform and lobby-auth servers), `backoffice/`, `ai-team/`, `mcp/`; agent docs at the root. GPT's original pictures live in the branch `gpt-originals`, not in `main` (`ai-team/scripts/archive-gpt-originals.sh`) |
| Games | 138 catalog games (`app/src/game/*/game.json`), each loaded on demand as its own chunk (`GAME_ENTRIES` → `import()`); 3D parts (Three.js, shared WebGL2 context through `SharedThreePass`) in Laurel Pass, Samurai, Forest Sprint, Дивият зов, the 3D adventures; standalone pages `carrot.html`, `sprint.html`, `wolf.html`, `samurai-stage.html` (`STANDALONE` in `check-architecture.mjs`) |
| Libraries | exact versions in `app/package.json` + committed `package-lock.json` (pixi.js 8.23.0, three 0.180.0, xstate 5.33.5, rxjs 7.8.2); CI `npm ci`; `tools/check/setup.sh` clones the same tags |
| Design tool | `design/`: Figma-like canvas with every element (19), component (27) and game (6), one page per package / game, undo / redo, pause + scenes, rendered by the real `app/src` classes; select (drill-down), move parts and frames, edit any `config` value, comment pins with replies; saves `design/data/design.json` to `main` through the GitHub API (token in ⚙); live at `/Card-games/design/` |
| Elements | 19 elements (button, label, input, slider, toggle, dropdown, tabs, avatar, playing card, chip, turn timer…), all with showcase stories |
| Components | 27 components (hand, card pile, trick area, talon, player seat, portrait, team score, banner, backdrop, action bar, modal, chat, lobby, chess board, text plate, captured tray, backgammon board, dice…) |
| Lobby | `lobby/`: every game as banners by kind (Карти 7, Казино 5, Пъзели 6, Настолни 12, Други 2 + tab „Всички“), mixed horizontal / vertical banners in 8 shapes packed without holes on 4 / 6 / 8 columns; live at `/Card-games/lobby/`; GPT pictures in all five kinds (`wide`, `panorama`, `square`, `tall`, `tower`) and a logo (crest) for all 32 games, the lobby's own logo as the title, every kind's picture as the screen's background while it is looked at |
| MCP server | `mcp/` (`.mcp.json`): comments, changes, scenes, live `inspect_frame`, `screenshot`, assets; CLI `node mcp/check.mjs <tool> '<json>'` |
| Games | **Табла** (vs Георги, match to 5), **Шах** (vs bot Георги, 5 min), **3-5-8** (you vs 2 bots, quotas 8/5/3, 9 deals), **Belot** (4 players, you + bot partner vs 2 bots, full bidding / declarations / scoring to 151), **Santase** (66 vs bot, match to 11), **Blackjack** (vs dealer, 3:2, double), **Бридж** (you + bot partner vs 2 bots, bidding / dummy / duplicate score of one board), **Покер** (five-card draw vs 2 bots), **Тексас холдем** (you + 3 bots, no limit), **Черен Петър** (you vs 3 bots), **Маджонг** (solitaire, 118 tiles), Дама, Шашки, Не се сърди, **puzzles: Судоку, Миночистач, Пъзел 15, Скъпоценности, Бесеница, Бисерна змия**, **patience: Клондайк, Паяк, Свободна клетка, Пирамида**, **board vs Георги: Реверси, Пет в редица, Го, Манкала, Змии и стълби, Точки и квадратчета** – all playable at `play.html?game=<id>` |
| Skin | `gold` pack = gold skin (GPT design): Belot, Santase, Blackjack, 3-5-8; chess and tabla have their own packs (Martin's pictures) and borrow the gold portraits, plates and buttons; Santase and Blackjack also keep a plain look with the other packs |
| Cards | 52 gold card faces (2–A) as files; games load only their deck (`full`, `7-A`, `9-A`) |
| Docs site | `index.html`: architecture diagrams, package → class → code explorer (generated from `src/`), games, every asset file, guide (`docs/*.md`) |
| Network | `NetworkClient` + mock server (chat, lobby, rooms) used only in the showcase; no real backend yet |
| Checks | `./check.sh` = `app/tools/check/all.sh` (boundaries incl. pages and dynamic imports, typecheck, 130 logic simulations in parallel, bundle, smoke of every game) + design, lobby (with the account tests), backoffice, MCP, AI Team, servers; runs on Linux and Windows. CI runs it too (`.github/workflows/checks.yml`, separate from the deploy) |
| Backoffice | one page (`backoffice/`) for the site (lobby, flags – GitHub publish, also on GitHub Pages) and the operators (platform API, only where `server/platform/policy.mjs` serves it, locally 127.0.0.1:9120) |
| Feature flags | `shared/flags.ts` + `shared/flags.json`, tab „Флагове“ of the backoffice (`/lobby/backoffice/#Флагове`): a flag on / off for everyone and per group of players (lobby usernames). First flag `ads` (Google ads on `play.html`). Same rules in the browser (`app/src/featureFlags.ts`) and the servers (`server/flags.mjs`, lobby-auth `GET /flags`) |
| Deploy | GitHub Actions `deploy.yml` → GitHub Pages on every push to `main`: app at the root, design tool `/design/`, lobby `/lobby/`, AI Team `/team/`; `checks.yml` runs every check in parallel |

## Decisions and why

- **Four packages with one-way dependencies** (elements → components → game → core; docs → core data). Martin asked for a strict layering; it is enforced by a script in the build so it cannot rot.
- **Three layers on everything** (config / commands / output with `SignalBus`): parts are wired from above, never reference each other. This is why games only talk to components through commands and outputs.
- **`game` package between core and components** (Martin's request): the factory creates dependencies and chooses assets, XState holds behaviour, the game wires. Games may use only components, never elements or Pixi.
- **Rules as pure functions, XState decides when** (`moves.ts` → `Step`): makes the logic testable in Node (`tools/check/logic`) and keeps machines small.
- **Assets in packs, not in code** (Martin: "assets are stored separately and each game can choose a pack"). Everything visible should be a file he can see in `#/assets`, including all 52 card faces.
- **The gold pack is a skin with a theme**: one design for all games (Martin: "implement the gold skin for all game types"). The theme goes into the game's own DI scope so the rest of the app is untouched. Santase / Blackjack treat skin roles as optional so plain packs still work; Belot requires the skin.
- **Pack renamed `belot-gold` → `gold`** when it became the skin for all games; `RENAMED_PACKS` keeps old links working.
- **Framed pictures are 9-sliced with `scale: 'fit'`**: the GPT buttons / plates are drawn ~2–3× bigger than shown; scaling the whole picture keeps their frames' shape (Martin reported pointed ends twice before this).
- **Missing GPT cards were generated** (`scripts/build-gold-deck.py`) from the 12 GPT cards rather than drawn by code: pips from GPT suit shapes, one lettering for all indexes, missing court figures recoloured.
- **Docs: human (Bulgarian, `docs/`) and agent (English, `AGENTS.md` + `docs/agents/`)**. Martin wants agents in later sessions to continue without him re-explaining.
- **Checks without npm** (`tools/check`): cloud sessions can't install packages, but can clone from GitHub; libraries are built from source with esbuild.

- **Two projects, one repo** (Martin, session 2: „use the same repo but separate the 2 projects into 2 folders at the top level“): the game moved to `app/` unchanged; the design tool is `design/`. Agent docs, `check.sh` and the workflow stay at the root.
- **The design tool renders the real app code** (`@app/…` alias), not copies or pictures, so what Martin edits is exactly the game. It sits above the app like `core` (builds parts with the same `Injector` / services, games with `launchGame`); the app never imports it.
- **Design edits are data, carried into code by an agent** (Martin: „after everything is cleaned up it is transferred to the real implementation“): `design/data/design.json` holds `changes` (config partials and positions per part path) and `comments`; an agent applies them in `app/`, then removes them and answers / closes the comments (recipe „Apply design changes“).
- **Saving = a commit through the GitHub contents API** with Martin's fine-grained token (his choice over export files / issues). One file, three-way merge on conflict, so agent replies made meanwhile are kept.
- **Parts are addressed by `Kind[i]` paths**, not ids (ids are global counters).
- **Resetting every browser's unsaved draft** = bump the number in `DRAFT_KEY` (`design/src/model/DesignStore.ts`) and add the old key to `OLD_DRAFT_KEYS`; saved changes are reset by editing `design/data/design.json`.
- **Pages like Figma** (Martin's request): one per app package (elements, components) and one per game (`PAGES`, `pageOf()` in `design/src/library/index.ts`). Leaving a page disposes its frames, so only one game runs at a time.
- **Scenes** (Martin: „when paused, a comment or a move branches into a separate scene to implement later“): the first edit on a paused game creates a scene with a picture and the machine state; that pause's edits are keyed `games/<id>@<scene>`; on resume the live parts go back. A scene is a picture, not a live game (a game's state can't be rebuilt from data yet).
- **Undo** works on the design doc (snapshot per change, 100 steps); the canvas follows: positions in place, other config changes by rebuilding the frame.
- **MCP server instead of reading files by hand** (Martin asked for it): no npm dependency (hand-written JSON-RPC), live data from the real code through the design tool in headless Chrome, writes only design.json.
- **Moving needs the move tool** (Martin: „parts move too easily“): ➤ select (default) only selects and pans; ✥ move drags the selected part or a frame by its title.
- **Design tool built with esbuild** (`design/build.mjs`), the same script locally and in CI, so what is checked here is what deploys.

- **Martin's pictures replace generated ones** (session 2): when he sends an asset (chess pieces sheet, board, background; tabla zip), use it and delete the old files and scripts that made them – he doesn't want two versions. Clean-up scripts live in `app/scripts/<game>/`.
- **One look across games**: chess and tabla use Belot's gold portraits (`avatarPlayer` / `avatarOpponent`), menu button, plates and buttons (Martin: „use the avatars and buttons from Belot“).
- **Belot to 151** with the standard rules (equal → another hand, never ends on a capot hand); games won shown on top of the score plate, current hand under it.
- **Design drafts keep their base** (`{ doc, base }` in localStorage): merging a stale draft against the newest repo doc undid agent replies.
- **Lobby = its own top-level project `lobby/`** (Martin: „лобито е в този проект на базово ниво и в отделна папка“), DOM + CSS grid instead of Pixi: a scrolling page of pictures and links is what the browser does natively (scroll, lazy images, real `<a>` links, text). It reads only the Pixi-free catalog, so a new game shows up by itself (kind `rest`).
- **Banners: one picture per orientation, the lobby crops** (Martin: „да може да се комбинират хоризонтални или вертикални банери в различни размери“): GPT makes 3:2 (`-wide`) and 2:3 (`-tall`), its native sizes; a tile of any shape shows the closer one with `object-fit: cover`. No text in the pictures (GPT spells Cyrillic badly and crops would cut it) – the lobby writes the name; subject in the middle 60 %.
- **Lobby effects stay in `lobby/src/fx/`, CSS-first**: endless animations only transform / opacity (they keep running during a scroll; nothing is paused by a page-wide class), only for what is on screen, entrances only while the page rests; one canvas; everything off with reduced motion; no animation library (no npm deps). See pitfalls „The lobby lags when scrolling on a phone“.
- **Packing is our own code, not CSS `dense`**: deterministic and tested, no holes (lookahead 2 → shrink → justify the last band → grow a neighbour), the order moves by a few places at most.
- **Feature flags** (Martin, 2026-12-18: „фичър флагове на ниво бекофис, които да управляват бекенда и фронтенда … да могат да се прилагат на групи от потребители или на всички“). One data file `shared/flags.json` (published as `/flags.json`) and one rule module `shared/flags.ts` shared by pages, backoffice and Node servers, so frontend and backend cannot disagree. A group override beats the value for everyone; when a player's groups disagree, **off wins** (flags exist to switch things off). Groups are lobby usernames: on GitHub Pages profiles are per browser, so a group is no security boundary there; with `LOBBY_AUTH=server` the backend decides from the real account. A flag that is off means the feature does nothing (the `ads` flag off = no request to Google, not even `?ads=test`).
- **Reply format** (2026-12-15). Every agent follows [AGENTS.md](../../AGENTS.md#reply-format) in Bulgarian. **Заявка** → **Какво направих** → **Какво остава** → **Какво трябва да направиш ти**. End with the live lobby link, including when there was no commit.

## Known issues and limits

- Belot works only with the `gold` pack (it requires the skin's roles); the docs games page still offers other packs for it, which fail to load.
- Santase in the gold skin: the bot's hand and the tricks piles sit on the table's wooden rim (layout frame is 400 × 680, the board picture is fit separately). Offered to Martin to move them inwards; not decided.
- Gold court cards: J of all four suits are the same figure recoloured; Q and K of the missing suits reuse Q♣ / Q♦ / K♣ / K♥ recoloured. Real distinct figures need new GPT pictures.
- Plain packs (`green-classic`, `blue-night`, `burgundy-gold`) have no card faces (cards are drawn) and no skin.
- Drawn, not pictures: Belot speech bubbles, the dealer mark „Р“, the turn glow, empty-pile placeholders.
- Blackjack: one deck, no split / insurance / surrender.
- No real backend: the WebSocket protocol exists (`core/net/protocol.ts`), only the mock server answers; games are single-player against bots.
- Design tool: game-level settings (texts / rules in a game's config) are not editable yet, only its parts; edits to a part inside a game can be undone by the game itself (e.g. labels it sets on each phase); the tool's GitHub save was tested with a mocked API only (no token in the session) – Martin's first real save is the real test.
- Tabla: no Crawford rule; the bot is 1-ply (no lookahead on the opponent's dice); borne-off checkers show as a count by the name, not on the board.
- Chess: promotion is always to a queen; the bot never runs out of time; HUD cutouts from the design are not used (baked text) – gold plates instead.
- Belot: games won are not remembered after a reload (no storage yet).
- Design tool: a scene can't be played on or edited part by part later (it is a picture); edits are only possible during the pause that made it. Undo of a config change on a live game rebuilds the game (new deal).
- Design tool: the default grid is computed after every frame is built, so on a slow phone the frames jump once at the end of loading.
- No unit-test framework; logic is covered by the simulations in `tools/check/logic`, UI by the smoke test and screenshots.

- Lobby: for the 16 games after the first five, GPT's `-square` / `-tall` / `-tower` are its panorama extended up and down: the subject is small in vertical tiles (baccarat's slim tile shows mostly felt). The 27 newer logos are crests with a scene inside (the old five: name + cards): on small tiles (dots slim, 80 px wide on a phone) the name on the ribbon is tiny.
- Open comment **#10** (tabla, `BackgammonBoard[0]`) has no text; asked Martin to write it or delete it.
- **The offline check site (`tools/check/.site`, esbuild) shows Belot and chess without their table** (backdrop and title only, DOM controls unstyled) – also on `origin/main` before 2026-12-16; the smoke test passes because nothing throws. The real Vite build is fine (checked with `CHECK_SITE=<vite dist built with NODE_ENV=development>`). Not investigated yet; until then look at games through a Vite build, not `.site`.

## Ideas Martin may ask for next

- Design tool: editable game settings (texts, rules), states of a part (hover / pressed / disabled side by side), undo, frames for whole screens (menus, dialogs of a game), a „ready for the agent“ flag per comment.

- Move Santase's top row inside the board; more distinct court figures; pictures for bubbles / dealer mark.
- More skins (another full design) using the same `skin` + `theme` mechanism.
- Multiplayer over the WebSocket protocol (rooms / lobby already exist as components).

## Log

- 2026-12-18 · Domain: Martin bought **gamuko.com** (GoDaddy; registered 2026-12-18, expires 2027-12-18; DNS at GoDaddy, `ns59/ns60.domaincontrol.com`). It is the brand of the whole platform: international and not tied to card games (coined, like „game“ + „-uko“). It is the own domain of the Oracle hosting plan (2026-12-16 entry) and the domain root that AdSense approval and `ads.txt` need. Nothing points at it yet. Next: the Oracle VM IP, then A records `@` and `www` in GoDaddy DNS (Martin sets them; never ask for his GoDaddy login), then Caddy. The GitHub Pages build could serve it before the VM exists, but that needs Vite `base` `/` instead of `/Card-games/`, a `CNAME`, and new links in AGENTS.md. Not started; Martin's call.
- 2026-12-18 · Feature flags per game (Martin: „фичър флаговете да могат да се настройват за всички игри наведнъж и експлицитно за някои, например да махна рекламите от детските игри“). `FlagRule` has `categories` (lobby category ids) and `games` besides `all` and `groups`; a game's value replaces its category's; the explicit values for a player in a game (groups + game) beat `all`, off wins. `shared/flags.json` now: ads on, **off in `kids`**. Categories come from `lobby/data/lobby.json` (`withCategories`: published `flags.json` gets `categoryOf`, the page falls back to the bundled lobby, servers read it). Backoffice: flag dialog with „По категории“ / „По игри“ / „По групи играчи“, a flag select in each game's dialog, notes on game and category rows. Checked: rule tests, lobby-auth `/flags?game=`, backoffice smoke (category, game, group, roulette on inside casino off, publish), `lobby/test_flags.py` on the Vite build (balloons no ads even for a group with ads on, roulette on inside casino off, fallback copy).
- 2026-12-18 · One backoffice (Martin: „има два бекофиса … обедини ги и прехвърли функционалностите, които липсват“). The lobby backoffice (`/lobby/backoffice/`) and the platform's `backoffice/networks.html` (removed) are one page in the platform's look: menu „Сайт“ (Игри в лобито, Категории, Препоръчани, Флагове – GitHub publish, work everywhere incl. GitHub Pages on a phone) + „Оператори“ (the ten operator sections, ported to `backoffice/platform.ts` unchanged in behaviour). The platform's policy service serves the same build at `/lobby/backoffice/` (`/` redirects) and unlocks the operator sections through `<meta name="platform">`; on GitHub Pages they say where they work. Phone: top bar with `☰ Меню` and the operator choice. Checked: `backoffice/test.py`, the whole `server/platform/test.py` through the new shell (+ lobby / flags there), CSP without console errors, the preview of the lobby from the platform, screenshots at 390 × 844 and 1366.
- 2026-12-18 · Feature flags in the backoffice (tab „Флагове“): every flag of `FEATURES` (`shared/flags.ts`) with a switch for everyone, a per-group value („както за всички“ / включен / спрян) and groups of lobby usernames; publish writes `shared/flags.json` (and/or `lobby.json`, only what changed, both conflict-checked first). First flag `ads`: `play.html` fetches `flags.json` fresh while it checks the sign-in (`requirePlayer()` now returns the player), falls back to the bundled copy, and passes `features.ads` to `GoogleAds.forPage({ allowed })`. Backend: `server/flags.mjs` (re-reads the file on change) and lobby-auth `GET /flags` (decides by the cookie's account; pages use it with `LOBBY_AUTH=server`). Checked: lobby tests (rules), lobby-auth tests, backoffice smoke (groups, override, publish, delete) with screenshots at 390 × 844, and `lobby/test_flags.py` on the Vite build (group off / all off / group on / unreadable file → Google asked or not), now in CI after `test_access.py`.
- 2026-12-18 · Google ads are on: `ads.json` `client` = Martin's AdSense id `ca-pub-4740403183880194`, so the build writes `ads.txt` (`/Card-games/ads.txt`, which only counts once the site is at a domain root). An automated browser (`navigator.webdriver`: check.sh smoke, shot.py, MCP screenshots) gets no ads unless the address has `?ads=test`, because Google counts automated views as invalid traffic and the smoke test fails on console errors. Never drive the real id from automation (no faking `webdriver`). Checked: automation → 0 Google requests, game at 2.2 s; `?ads=test` with the real id → preroll viewed, game after close, „Нова игра“ frequencyCapped within 120 s. Real ads need AdSense to approve a site on his own domain; until then Google fills nothing and the game starts after its preroll timeout.
- 2026-12-18 — Show replay at the end of play and recalculate layout when its row appears or disappears. Billiards swaps the power gauge for replay. Bridge offers both a new deal and a fresh game after a hand.
- 2026-12-18 — Use the burger menu for in-play New Game actions. Removed permanent replay rows, kept end-state replays and other tools, centred the billiards power gauge and enabled shared menu restart (except multiplayer leave and busy Samurai spins). Moving pieces stay under the menu blur.
- 2026-12-17 — Flappy now uses a continuous sunset panorama to remove the central seam in the arch and sky. The new asset URL bypasses cached copies of the split image.
- 2026-12-17 — Billiards uses a full walnut table with all six pockets and matched physical rails. Portrait layout fits the largest proportional table above a single power/restart row. Tested at 320×568, 390×844, 412×915 and simulated all pockets.
- 2026-12-17 — Routed all 24 card tables through game-specific background roles. War retains the original scene. The other 23 gold pack entries use individual portrait felt artworks with contrasting corner ornaments.
- 2026-12-17 — Shared PuzzleKit message lines and standalone status messages use soft shading without a framed panel. Only help prompts time out, preserving live values and results on the same line.
- 2026-12-17 — Added the single-building laurel-forge Meshy order (15 credits, owner-confirmed) and forge-only import. The three-building village batch stays unchanged.
- 2026-12-17 — Laurel Pass village now has three levels per facility, percentage-based recruitment, casualty recovery and kill income. Added a local 3D forge, required for repairs, soldier counts in the HUD and squad formations. Covered bonuses, sales and repairs in the simulation.
- 2026-12-17 — Applied the gold medallion title to all 138 player headers. Kept original game artwork for scenes without the shared toolbar. Included the title frame and installed SVG parser in the browser check bundle.
- 2026-12-17 — Filled missing game logos in the player toolbar with a shared gold frame, per-game medallion and catalog lettering. Kept Flight branded during rounds. Checked 138 game headers at 320px and both standalone pages.
- 2026-12-17 — Added a rules menu for games without a MENU bar, both standalone players and the Laurel Pass pause screen. Unified Runes back navigation. Opened rules through the burger in all 138 catalog entries.

- 2026-12-17 — Restored the dedicated backgroundPairs asset in the Pairs memory game.

- 2026-12-17 — Added game-specific gilded medallions and laurel ornamentation to dialog frames, including custom pauses, the room form and fallback players.

- 2026-12-17 — Game-specific loading medallions use existing lobby art before game startup. Verified icon decoding across 138 catalog entries and both fallback players.

- 2026-12-17 — Reduced hint shadow opacity across Pixi, Canvas and HTML, keeping the feathered edges.

- 2026-12-17 — Broadened the feathered edges of hint shadows across Pixi, Canvas and HTML players.

- 2026-12-17 — Added a shared loading screen, deferred header reveal until scene readiness and softened timed hints across Pixi and canvas players. Checked startup in Chrome for all 138 catalog entries and both fallback players.

- 2026-12-17 — Blur gameplay and controls behind dialogs in the shared player, inline popups and standalone players. Chrome audit loaded 138 games, checked 112 menu filters, custom pauses, room form, help and resize.

- 2026-12-17 — Extended header dimming and input blocking to inline dialogs in Wild, Expeditions, Forest Sprint, Samurai, Associations and both standalone players. Checked header mounting in 138 catalog entries and the common menu in 112.
- 2026-12-17 — Shared play controls render in the Pixi scene below Modal. Dimming and hit testing include topInset. Browser controls are inert through close. Verified five games, sound, fullscreen, lobby and modal resize in Chrome.
- 2026-12-17 — Enlarged the three Laurel village models with a height cap for short screens and expanded the tap area of occupied sites.
- 2026-12-17 — Reduced the Laurel Pass wave button from 152 × 58 to 128 × 46 design units and anchored it using its measured size.
- 2026-12-17 — Meshy laurel-village run 50013490666 succeeded. Replaced all three local previews with the generated GLBs, compacted embedded JPEGs to 768px and oriented each site toward the road. Reuse this run if needed.
- 2026-12-17 — Replaced the tower emblem on both green Laurel Pass village sites with a sickle and wheat ear, preserving the 248 × 150 pad dimensions.
- 2026-12-17 — Painted the Laurel Pass gate into board.webp, removed its GLB, aligned the final bend and water, matched green village pads to tower pads and preserved portrait art in TowerMenu.
- 2026-12-17 — Laurel Pass wall at (302,872), two sites behind the gate with local textured 3D previews, right-hand resource tooltips. Meshy laurel-village requires owner confirmation before dispatch. No credits spent.
- 2026-12-17 — Added owner-confirmed Meshy laurel-village mode for three building illustrations (45 credits). Push only checks access.
- 2026-12-17 — Laurel Pass open arch over the road, shared stone palette, vertical resource icons, pad-first tower menus and two green village sites with hospital, barracks and farm bonuses on wave start. See app/docs/games.md.
- 2026-12-17 — Laurel Pass now ships a local architectural gate.glb mapped from gate.webp, warms tower stone and slides queued wave warnings down with a new rival portrait. No paid Meshy order submitted. Replace the gate via the standalone laurel-gate workflow only after owner confirmation.
- 2026-12-17 — Added owner-confirmed Meshy laurel-gate mode for just gate.webp (one GLB, 15 credits). Push runs only verify access.
- 2026-12-17 — Unified scenery across ten Physics games, linked new basketball hoop and backboard sprites to the court, added an archery target stand and replaced eight temporary Laurel Pass sprites.

- 2026-12-16 — Chess now omits both capture trays and the resign/draw buttons. Replay shares the turn indicator row.

- 2026-12-16 — All 21 games in the board category use fitBoardColumn in portrait. Independent board and control scales, responsive Tabla geometry, vertical Mancala with local hit testing.

- 2026-12-16 — All catalog games now play in a centered portrait viewport, including fullscreen and the Sprint/Wolf fallback pages. Controls and title scale together on short displays.

- 2026-12-16 — Applied the reference UI to the 10 custom-pack games, including clock and counter headings, full-height backgrounds, player labels, fields, defense controls and wide Mahjong spacing.

- 2026-12-16 — Graphite and gold controls across 138 games via the shared shell and 11 default packs. Belot score and bids, Flight balance and segmented controls, Tabla text actions. See app/docs/assets-and-skins.md.

- 2026-12-16 · FlightSky now eases from the left over 5.2 s, leaving 12 screen pixels at the propeller. A cubic trail shares the aircraft tangent and the same baseline before and after takeoff. Checked on 390×844 and 1366×768. No changes to round timing or payouts.

- 2026-12-16 · Code review of GPT's commits (Claude), all fixes but the `martin` password exception (Martin's choice). Every game is its own chunk: `GAME_ENTRIES` maps ids to `import()`, `launchGame` is async (App, showcase, design tool `Frame.build`), core imports `game/base/*` only; Belot's first download fell from 3 052 KB (883 KB gzip) to 858 KB (278 KB). `Stage` loads Pixi's Mesh / TilingSprite / BitmapText … classes before `Application.init`: Pixi 8.23 registers their render pipes when the class loads, and a game chunk bringing the first Mesh crashed the renderer (pitfall). Laurel Pass draws its troops, towers and gate with `SharedThreePass` into Pixi's framebuffer (`DefenseField.render3d`, a `RenderContainer`) instead of a second WebGL context with `preserveDrawingBuffer` and a canvas upload every frame. Exact library versions + committed lockfile, CI `npm ci`; the offline typecheck uses real `tsc` when node_modules exists (it compiled pixi 8.22 sources while CI built 8.23). `check-architecture.mjs` checks pages (`src/*.ts` → core only, known `STANDALONE` prototypes) and dynamic imports. `check.sh` also runs the lobby account tests, backoffice, lobby-auth and platform tests and works on Windows (python / Chrome detection, junctions, UTF-8); new `checks.yml` runs it on every push. Split: `tower-defense/rules.ts` → `rules.ts` + `battle.ts` (`tick`), `laurel-pass/progress.ts` + `views.ts`, `DefenseFieldTypes.ts`. 1 057 GPT originals (1.9 GB) moved to the branch `gpt-originals`; old Log entries moved to `docs/agents/log/until-2026-12-13.md`.

- 2026-12-16 · Google ads (Martin: „интеграция с гугъл за пускане на гугъл адс“, read as showing ads, not buying campaigns). `core/ads/GoogleAds.ts` uses AdSense H5 Games Ads (Ad Placement API) on `play.html` only: a `preroll` before every game (the game starts on `adBreakDone`, 5 s cap when the script cannot load, 45 s cap after) and `next` when a game dialog closes with `new` / `restart` / `next`. These are generic hooks, because games share no round-end output. While an ad shows, `Sound.hold` keeps the player's mute choice and the Pixi ticker stops. Settings in `core/ads/ads.json`. `client` is still empty, so nothing loads until Martin's `ca-pub-…` id is added. `?ads=test` shows Google's test ads with placeholder `ca-pub-123456789` (checked in Chrome at 390 × 844: preroll viewed, then Belot „Нова игра“ viewed after the 120 s cap). Standalone builds (Capacitor, operators) show no web ads, because AdSense is not allowed in app WebViews and AdMob would be a separate task. Open: an AdSense account with H5 Games Ads approval, the EEA consent message (AdSense → Privacy & messaging), and `ads.txt`, which only counts at a domain root. That needs the own domain of the Oracle plan, not `github.io/Card-games/`. Not done: lobby display ads, rewarded ads.
- 2026-12-16 · Hosting decision (Martin), nothing deployed yet. Host the whole project (static site, lobby, game WebSocket servers, platform services) on one Oracle Cloud Always Free Ampere A1 VM: home region Frankfurt, 2 OCPU / 12 GB, Ubuntu 24.04, Caddy for HTTPS on his own domain. Supabase (paid account) holds the database: lobby profiles move to Supabase Auth, and the platform's SQLite / Postgres data to Supabase Postgres. Vercel was rejected because it supports no WebSockets or always-on processes. Render Free was rejected because it sleeps after 15 min. Browser-only IndexedDB profiles stay on GitHub Pages until the switch. They caused the "no profile in this browser" report. Do not upgrade the Oracle tenancy to PAYG before confirming that it keeps the free A1 allocation. Waiting for Martin's Oracle account, VM IP and domain.
- 2026-12-16 · Card Games mobile pass. Modal rules page, card/chip layers, game layout fixes, split/corner roulette, three cancellable flight stakes, variable mines, puzzle art, ornament matching and tabla. Flight cancellation requires the updated server and wallet adapter for externally hosted games. Canasta currently computes the winner from two scores automatically. No three-way winner picker found. Quarter turns in Colour Square rotate the loose frame. The staggered rows accept only matching orientations.
- 2026-12-16 · Laurel Pass Canvas fallback. Skip the river mesh, displacement filter and 3D stage without WebGL. Canvas has no mesh render pipe, so adding a MeshSimple there broke the entire frame. Keep the animated graphics for foam, spray and reflections.

- 2026-12-16 · Laurel Pass. Gate damage tint now clears, and collapse survives portrait / landscape changes. The optional gate shares the Three.js stage with the towers. The laurel-heroes importer validates both rigs and keeps the existing units. See app/docs/development.md. No paid order dispatched by this change. Check Actions before ordering and reuse any finished GLBs.

- 2026-12-16 · Dice now projects six textured faces per die in Pixi for tabla, ludo, ladders, estates, craps and sic-bo. The game supplies the result, the throw adds two rebounds and a moving shadow. The current roll alone emits landed, asynchronously even with reduced motion. Casino balances persist immediately, the result is revealed on landing. Run node app/tools/check/logic.mjs dice for geometry checks.

- 2026-12-16 · Laurel Pass. Independent wave queues, destructible gate with archer fire, equal advisors with area spells, 3 builders and 6 squads per level, forward rejoin, softer shadows, projected range and platform menu. See app/docs/games.md. New Meshy mode laurel-heroes (55 credits, manual only) uses gate, druid and legatus art. Check Actions before any paid dispatch. Until dedicated models are available, the game uses the gate illustration and existing Meshy rigs with Walk and Run.

- 2026-12-16 · Signed-in local profiles can change their password. Check the active session stamp inside the write transaction, use a fresh salt and invalidate stale verifications. One existing local profile has a shorter minimum on change and login only. Keep 12 characters for registration and the server. Run python3 lobby/test_password.py after node lobby/check.mjs. Never commit a user's password or verifier.

- 2026-12-16 · Remember lobby sign-in until explicit logout. GitHub Pages keeps the active local profile across browser restarts and promotes only valid legacy sessions. Game pages compare a per-login stamp instead of a deadline. The optional server renews a persistent 365-day cookie on use at most daily. Check with python3 lobby/test_remember.py after node lobby/check.mjs and node --test server/lobby-auth/test.mjs.

- 2026-12-16 · Game launch now requires a lobby session on the published site, replacing guest play. Catalog browsing stays public. Banner taps and direct player links resume after sign-in. app/src/playerAccess.ts covers play, sprint, carrot, wolf and playable showcase. shared/playerSession.ts checks the store selected by lobby/version.json. Expiry and logout in another tab return to the lobby. GitHub Pages checks are client-side only. Development tools and the standalone operator build are separate. Run python3 lobby/test_access.py after building app/dist and its lobby.

- 2026-12-16 · Local lobby login offers the exact saved names from this browser. Check the original password first, then retry without accidental outer whitespace. Duplicate local registration switches to login without changing the existing verifier. No server account enumeration. Verified the previous build’s IndexedDB profile survives the update, including a duplicate registration with a different password.

- 2026-12-16 · Both Laurel Pass towers now use the reviewed Meshy GLBs from Actions run 49782539721. Reuse the game files, do not reorder. The importer in app/scripts/laurel-pass/towers.mjs now requires the original extracted pair and ImageMagick. The originals have 2K textures and the mobile versions use 768 px. LaurelTowers aligns each pivot with the pad and shares geometry and maps.

- 2026-12-16 · Owner-confirmed Meshy mode `laurel-towers` uses only the two existing Laurel Pass tower illustrations, 30 credits total. A push only checks authentication. API output is separate from My Assets. Retain the GLBs and use Upload to add them to the workspace.

- 2026-12-16 · Laurel Pass. Both GLB towers share the soldiers’ depth buffer in DefenseActors. This initial procedural version was superseded by Meshy run 49782539721. DefenseField keeps tap targets and sorts fallback sprites by their feet. DefenseRoad uses the GPT roadside.webp atlas and separate measured verges for both paintings.

- 2026-12-16 · Lobby profiles. GitHub Pages uses browser-only IndexedDB profiles with PBKDF2, 12-hour sign-in and guest access. LOBBY_AUTH=server builds for the separate same-origin Node 24 / SQLite service in server/lobby-auth/README.md. No hosted account API yet. Operator sessions stay separate. Check with node lobby/check.mjs, python3 lobby/test_account.py and node --test server/lobby-auth/test.mjs.

- 2026-12-16 · Laurel Pass bridge pools now use inward-spiralling foam over a shaded centre. Both boards distinguish eddies from waterfall spray in game/laurel-pass/water.ts. Landscape controls leave a gap for the bridge.

- 2026-12-16 · Laurel Pass waterfall pools use 50 smaller droplets at 60% of their previous diameter. Bridge pools, foam rings and river glints are unchanged.

- 2026-12-16 · Softer Laurel Pass river reflections. Peak opacity is 46%, easing in and out over 0.69–0.89 seconds total. The short drift, foam and waterfall are unchanged.

- 2026-12-16 · Laurel Pass river glints now fade locally in about half a second with at most 9 picture pixels of downstream drift. Waterfall streaks and foam retain their previous motion.

- 2026-12-16 · Shared game audio. SoundBank lazily decodes the 28 MP3s in app/public/asset-packs/sfx. Keep deal, flip, howl and animal voices synthesized. Runner and Sprint signal grounded steps. Sprint and expeditions own their ambience until pause, finish or disposal. Standalone builds copy sfx too.

- 2026-12-16 · Laurel Pass water. DefenseWater moves the board texture inside riverbanks and adds spray and travelling highlights. The two sets of bank coordinates in game/laurel-pass/water.ts follow board.webp and wide.webp separately. Update those if either painting changes.

- 2026-12-16 · Laurel Pass now plays the actual Meshy Walk and Run clips from run 49740726107 on all six models. Reuse the bundled GLBs. The 24-bone rigs supersede the manual boot offsets. Each visible figure has independent playback, with distance-based phase, speed blending and upper-body actions.

- 2026-12-16 · Owner-confirmed Meshy mode `laurel-motion` rigs the six original GLBs from 0fd4a28, saving the included walk/run clips without separate animation orders. Push only verifies access.

- 2026-12-16 · Laurel Pass gait. DefenseActors compensates for the six exported boot offsets in the bind pose, narrows the stance during motion and bends the knee on the swing leg. LaurelModels weights the new ankle joints and keeps the tunic hem near the pelvis. Recheck bootOffset if any of the six GLBs change. Travel speed and combat timing are unchanged.

- 2026-12-15 · Aligned home, game menu, sound and fullscreen in one row of square buttons on the play page. Kept native menus in previews. Added a bottom-centre new game action to billiards, air hockey, mini golf, pinball, estates, klondike, spider, pyramid, word board, colouring, kids jigsaw, bridge builder, quake, ramp and bridge. Billiards and mini golf cancel pending timers on restart.

- 2026-12-15 · Laurel Pass fills the game viewport. The panorama and the original vertical board share simulation coordinates through viewport.ts. Six compact Meshy GLBs from Actions run 49642447535 are rigged by LaurelModels. Reuse the checked-in assets without dispatching another paid job.

- 2026-12-15 · Reduced Laurel Pass troops and their projectiles and meters to fit the road. Six original, front-facing Roman and Celtic character references are available for the owner-confirmed Meshy laurel workflow. A push only checks connectivity and never orders models.

- 2026-12-15 · Laurel Pass now renders articulated Three.js troop formations over the map with the previous sprites as fallback. Builders and squads follow the road from the village. During a wave a full tower accepts a squad on patrol. Combat includes ranged volleys, melee, casualties and a return to the tower. See crewRoute, crew.combat and the laurel-pass simulation tests.

- 2026-12-15 · All 137 catalog games share floating home, sound and fullscreen controls via `playControls.ts`. Reserve `SceneSize.topInset` for scenery only. Modal uses ScrollView for overflow and reflows on rotation. Audited restart paths, added in-game replay to Macao, Associations, Flight and Samurai. Flight's optional server supports `flight:next` only after a private round ends.

- 2026-12-15 · Flight now requests a private room without bots. The first accepted bet starts the 10 s countdown. The sky spans the screen between the header and five controls, with stake settings hidden during flight. Added clock and room isolation tests.

- 2026-12-15 · Flight now supports five numbered aircraft, per-slot stakes, deadlines, auto or manual cash-out and independent animations. Deploy the matching FlightServer and wallet adapter together for hosted rooms. Offline rooms use the bundled server.

- 2026-12-15 · Belot speech positions follow the layout above the hand. War takes one card per tap, the last winner leads each pair and each hidden card updates the two stacks individually. Updated the ordered-deck simulations.

- 2026-12-15 · Forest Sprint 3D now uses the seven approved Meshy models from run 49622833591 in both play.html and sprint.html. Reuse the optimized pack in app/public/asset-packs/forest-sprint instead of ordering again. ForestModels instances props and falls back per missing model. The seven-bone SprintFox rig is fitted to this specific pose after a 150.64° yaw. Canvas remains the lightweight fallback.

- 2026-12-15 · Added fixed Image to 3D references for Forest Sprint from its lobby art. Meshy modes sprint-fox, sprint-track and sprint are overlapping orders for 1, 5 and 7 assets. Choose exactly one after owner approval. Push is balance-only, never an order. See app/docs/development.md.

- 2026-12-15 · Version the design script and stylesheet in the built HTML so the editor loads the current card layouts on repeat visits.

- 2026-12-15 · Checked the seven reported games on the published site. Gave the upper War deck more clearance on phones, isolated consecutive collections and moved the local portrait away from wide hands in Hearts, Spades and Macao.

- 2026-12-15 · Card tables share War's single background. Card-local glow, separate status rows and a higher Bridge hand. Hand.sync reconciles duplicate cards, TrickArea keeps War columns and collects them into the winner's deck. Seat and bank chips animate wagers using game events. No changes to rules or accounting.

- 2026-12-15 · Lobby art for the twelve 3D adventures and wild now uses illustrated WebP covers in all five ratios and half-size copies. Replaced the section panorama. Added the thirteen games to the automatic spotlight while retaining the existing picks in order. The wolf stays in physics.

- 2026-12-15 · All 36 GLBs in app/public/asset-packs/adventures come from Meshy run 49524265153 (full, owner confirmed). Source ZIP adventures-full has SHA256 a5c6c5b8353cbf3958873ee80a304645249d3fb7e3ba1d329f373ab03c027995 and 14-day retention. Runtime copies use compact indices and smaller embedded textures. All 12 heroes, 24 secondary models and their variants share the same scene adapter. Movement uses shader deformation, without authored skeletons. Do not rerun paid batches to recover existing files. Lobby covers are rendered from the models.

- **2026-12-15 · Публикуване от всички агенти.** Промените по задачата се комитват директно в `main`. Всеки агент изчаква автоматичния билд и публикуването в GitHub Pages за съответния комит и тогава дава [актуалните линкове](../../AGENTS.md#publication).

- 2026-12-15 · AdventureModels lazily loads reviewed GLBs registered by tools/meshy/import.mjs. Static assets share geometry and textures, moving actors get independent shader motion. Empty manifest or failed load keeps the built-in version. Calibrate facing and proportions before publishing any new batch. See app/docs/development.md.

- 2026-12-15 · Meshy supports owner-confirmed manual batches for 3D adventures. heroes orders 12 assets. full orders those same 12 plus 24 more. Never dispatch both for one set. Push still only checks authentication. See app/docs/development.md and tools/meshy/catalog.mjs. Test offline with node --test tools/meshy/test.mjs.

- 2026-12-15 · Added the **3D приключения** lobby tab (#adventures) and twelve standalone catalog entries, each with a short playable mission. Shared simulation and XState adapter in app/src/game/expeditions, touch and keyboard controls and lazy Three.js renderer in app/src/components/expeditions. The geometry is procedural. WebGL 2 required. No Meshy jobs or changes to Wild. Run node tools/check/logic.mjs expeditions from app to exercise all twelve missions at two step sizes. Banners are renders of the actual models, tracked in docs/gpt-assets/adventures.md.

- **2026-12-15 · Животните и гората в Дивият зов.** WildModels.ts replaces SilverWolf.ts. All wolves share a corrected face and rig, with separate animations and pack coats. Stags and hares have their own skinned GLBs. Nearby trees use instanced pine and birch GLBs. Preserve the rigid muzzle when aligning the head, and check the front and both profiles. Canvas still uses the lightweight meshes.

- **2026-12-15 · Сребърният вълк.** The player in wild uses asset-packs/wild/silver-wolf.glb (Meshy run 49483093115, custom 24-joint rig, five clips). SilverWolf.ts samples locomotion by distance and layers Hunt and Howl over it. Canvas, other animals, pending or failed downloads retain the procedural Beast. Ensure the renderer redraws after async loading even before input.

- **2026-12-15 · Meshy за Дивият зов.** .github/workflows/meshy.yml проверява достъпа при промени по интеграцията в main. Една платена поръчка за GLB изисква ръчен избор wolf и потвърждение от собственика. Виж app/docs/development.md и tools/meshy.

- **2026-12-14 · Дивият зов без WebGL 2.** При отваряне на локалния HTML като текст използвай директния адрес wolf.html. В браузъри без WebGL 2 createWorld избира CanvasWorld и проектира същите модели и движения на животните. За проверка добави ?lite=1. При грешка в инициализацията на Pixi играта wild се отваря самостоятелно.

- **2026-12-14 · Дивият зов** (wild). Самостоятелна страница wolf.html и игра в каталога, лобито и редактора. Three.js и WebGL 2, обща симулация за лов, спътник и две автономни глутници. Пет територии и свободна игра след победа. Карта и управление с два пръста или клавиатура. Сесията е локална, без сървър или запис. Симулации в wild.sim.ts. Банерът е кадър от WebGL сцената.
