# Project status (for agents)

Keep this file current: at the end of every session add a line to the **Log**, and move items between **Known issues** and **Done** as they change. Newest entries go first. Keep it short (≈ 30 KB): move Log entries older than a few days to `docs/agents/log/` (archives: `log/until-2026-12-13.md`, `log/until-2026-12-23.md`).

## Where things stand (rows updated 2026-12-16; the rest of the table is from 2026-12-01)

| area | state |
|---|---|
| Repo | `app/` (the game), `design/` (design tool), `lobby/`, `server/` (game, platform and lobby-auth servers), `backoffice/`, `ai-team/`, `mcp/`; agent docs at the root. GPT's original pictures live in the branch `gpt-originals`, not in `main` (`ai-team/scripts/archive-gpt-originals.sh`) |
| Games | 142 catalog games (`app/src/game/*/game.json`), each loaded on demand as its own chunk (`GAME_ENTRIES` → `import()`); 3D parts (Three.js, shared WebGL2 context through `SharedThreePass`) in Laurel Pass, Samurai, Forest Sprint, Дивият зов, the 3D adventures; standalone pages `sprint.html`, `wolf.html`, `samurai-stage.html` (`STANDALONE` in `check-architecture.mjs`) |
| Libraries | exact versions in `app/package.json` + committed `package-lock.json` (pixi.js 8.23.0, three 0.180.0, xstate 5.33.5, rxjs 7.8.2); CI `npm ci`; `tools/check/setup.sh` clones the same tags |
| Design tool | `design/`: Figma-like canvas with every element (19), component (27) and game (6), one page per package / game, undo / redo, pause + scenes, rendered by the real `app/src` classes; select (drill-down), move parts and frames, edit any `config` value, comment pins with replies; saves `design/data/design.json` to `main` through the GitHub API (token in ⚙); live at `/Card-games/design/` |
| Elements | 19 elements (button, label, input, slider, toggle, dropdown, tabs, avatar, playing card, chip, turn timer…), all with showcase stories |
| Components | 27 components (hand, card pile, trick area, talon, player seat, portrait, team score, banner, backdrop, action bar, modal, chat, lobby, chess board, text plate, captured tray, backgammon board, dice…) |
| Lobby | `lobby/`: every game as banners by kind (Карти 7, Казино 5, Пъзели 6, Настолни 12, Други 2 + tab „Всички“), mixed horizontal / vertical banners in 8 shapes packed without holes on 4 / 6 / 8 columns; live at `/Card-games/lobby/`; GPT pictures in all five kinds (`wide`, `panorama`, `square`, `tall`, `tower`) and a logo (crest) for all 32 games, the lobby's own logo as the title, every kind's picture as the screen's background while it is looked at |
| MCP server | `mcp/` (`.mcp.json`): comments, changes, scenes, live `inspect_frame`, `screenshot`, assets; CLI `node mcp/check.mjs <tool> '<json>'` |
| Games | **Табла** (vs Георги, match to 5), **Шах** (vs bot Георги, 1 min per move), **3-5-8** (you vs 2 bots, quotas 8/5/3, 9 deals), **Belot** (4 players, you + bot partner vs 2 bots, full bidding / declarations / scoring to 151), **Santase** (66 vs bot, match to 11), **Blackjack** (vs dealer, 3:2, double), **Бридж** (you + bot partner vs 2 bots, bidding / dummy / duplicate score of one board), **Покер** (five-card draw vs 2 bots), **Тексас холдем** (you + 3 bots, no limit), **Черен Петър** (you vs 3 bots), **Маджонг** (solitaire, 118 tiles), Дама, Шашки, Не се сърди, **puzzles: Судоку, Миночистач, Пъзел 15, Скъпоценности, Бесеница, Бисерна змия**, **patience: Клондайк, Паяк, Свободна клетка, Пирамида**, **board vs Георги: Реверси, Пет в редица, Го, Манкала, Змии и стълби, Точки и квадратчета** – all playable at `play.html?game=<id>` |
| Skin | `gold` pack = gold skin (GPT design): Belot, Santase, Blackjack, 3-5-8; chess and tabla have their own packs (Martin's pictures) and borrow the gold portraits, plates and buttons; Santase and Blackjack also keep a plain look with the other packs |
| Cards | 52 gold card faces (2–A) as files; games load only their deck (`full`, `7-A`, `9-A`) |
| Docs site | `index.html`: architecture diagrams, package → class → code explorer (generated from `src/`), games, every asset file, guide (`docs/*.md`) |
| Network | `NetworkClient` + mock server (chat, lobby, rooms) used in the showcase; 45 games have a real server (`server/platform/games.mjs`: chess, Belot, Associations, Flight, 41 at the common tables) |
| Checks | `./check.sh` = `app/tools/check/all.sh` (boundaries incl. pages and dynamic imports, typecheck, logic simulations in parallel, **unit tests** of core / elements / components / packs / design tool and every game on a stand-in page, bundle, smoke of every game) + design, lobby (with the account tests), backoffice, MCP, AI Team, servers; runs on Linux and Windows. CI runs it too (`.github/workflows/checks.yml`, separate from the deploy); `play.yml` plays every game in a browser with taps (`app/tools/check/play.py`) on six machines |
| Backoffice | one page (`backoffice/`) for the site (lobby, flags – GitHub publish, also on GitHub Pages) and the operators (platform API, only where `server/platform/policy.mjs` serves it, locally 127.0.0.1:9120); locked like the docs for Supabase admins (`shared/adminGate.ts`) |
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
- **Controls only while needed, the board takes the rest** (Martin, 2026-12-18: „да детектнеш къде можем да крием излишния уи … да се появява с анимации и винаги да се стремим да показваме максимално много от игровата площ“). `PuzzleGame` maximizes its first body item by default (`fitBoardColumn`; opt out with `maximizeBoard: false` where the first item is not the playing surface: bingo; hi-lo was opted out until its card's hand learned to narrow through `fitBoard`); rows come and go through `setShown` / `showReplay` as an animated relayout (`LayoutMotion.morph`, 320 ms: parts glide, the new row rises and fades in, the old one fades out); help-only hint lines give their row away once faded. Fixed layouts (cards, board games) fade phase bars in place with `fadeShown`. A row is not hidden when it would come back every few seconds (billiards' power gauge stays during the bot's shot: the table would breathe every turn). A board that reaches the screen's width before its height (a low felt, a row of cards) changes its shape instead of leaving a band: `PuzzleScreen.fitBoard(aspect)` gets the free room's height ÷ width before the phone column is laid out (`boardRoomAspect`) and the factory resizes it within limits (`fillHeight` / `fillWidth`; `null` = own shape, wide screens); `board` names the surface when it is not the first row (caribbean: the player's hand). Martin, 2026-12-18: „разшири полето и в тези седем игри“.
- **Bot-players pass for people** (Martin, 2026-12-21). They are real Supabase accounts (made by our server like the lobby makes one), so their names are taken like anyone's and their ids are account ids; the mark is `platform.players.bot` + `app_metadata.bot`, shown only in the main admins' „Играчи и ботове“. Never in games with stakes. The plain „Бот …“ with the player's consent stays as the fallback when no persona is free. Background games among personas are simulated results, not moves (no CPU), and are not logged in `platform.matches` (only games with a person are).
- **Reply format** (2026-12-15). Every agent follows [AGENTS.md](../../AGENTS.md#reply-format) in Bulgarian. **Заявка** → **Какво направих** → **Какво остава** → **Какво трябва да направиш ти**. End with the live lobby link, including when there was no commit.

## Known issues and limits

- Belot works only with the `gold` pack (it requires the skin's roles); the docs games page still offers other packs for it, which fail to load.
- Santase in the gold skin: the bot's hand and the tricks piles sit on the table's wooden rim (layout frame is 400 × 680, the board picture is fit separately). Offered to Martin to move them inwards; not decided.
- Gold court cards: J of all four suits are the same figure recoloured; Q and K of the missing suits reuse Q♣ / Q♦ / K♣ / K♥ recoloured. Real distinct figures need new GPT pictures.
- Plain packs (`green-classic`, `blue-night`, `burgundy-gold`) have no card faces (cards are drawn) and no skin.
- Drawn, not pictures: Belot speech bubbles, the dealer mark „Р“, the turn glow, empty-pile placeholders.
- Blackjack: one deck, no split / insurance / surrender.
- Online play: every catalog game with `"online"` in its `game.json` is offered on gamuko.com to players signed in with Supabase, against people (automatic search, private table with friends) or a bot. Elsewhere (GitHub Pages) the games start against bots.
- Design tool: game-level settings (texts / rules in a game's config) are not editable yet, only its parts; edits to a part inside a game can be undone by the game itself (e.g. labels it sets on each phase); the tool's GitHub save was tested with a mocked API only (no token in the session) – Martin's first real save is the real test.
- Tabla: no Crawford rule; the bot is 1-ply (no lookahead on the opponent's dice); borne-off checkers show as a count by the name, not on the board.
- Chess: promotion is always to a queen; the bot never runs out of time; HUD cutouts from the design are not used (baked text) – gold plates instead.
- Belot: games won are not remembered after a reload (no storage yet).
- Design tool: a scene can't be played on or edited part by part later (it is a picture); edits are only possible during the pause that made it. Undo of a config change on a live game rebuilds the game (new deal).
- Design tool: the default grid is computed after every frame is built, so on a slow phone the frames jump once at the end of loading.
- Tests use only what Node and Python bring (`node:test`, esbuild, Playwright with the installed Chrome): no test package. Which kind goes where: `app/tools/check/README.md`. A known bug that waits for a decision is a test marked `todo` (shown, not red); there is none now. The platform's database and wallet are tested on a real PostgreSQL (CI, and here when `PG_BIN` / PostgreSQL 17 and `server/platform/node_modules` are there). How a game looks is still checked by eye, on screenshots.

- Lobby: for the 16 games after the first five, GPT's `-square` / `-tall` / `-tower` are its panorama extended up and down: the subject is small in vertical tiles (baccarat's slim tile shows mostly felt). The 27 newer logos are crests with a scene inside (the old five: name + cards): on small tiles (dots slim, 80 px wide on a phone) the name on the ribbon is tiny.
- Bot-players sit at the public tables of chess, Belot and 37 of the 41 common-table games (not poker, holdem, omaha, svara: stakes). Everywhere they have a rating and a record; only in chess and Belot do they move by their own skill, elsewhere the game's own bot plays under their name. After the first deploy the 500 Supabase accounts are made one per 12 s (~100 min): the floor of 40 online is reached gradually. Presence is not shown to players anywhere (no online list yet).
- Open comment **#10** (tabla, `BackgammonBoard[0]`) has no text; asked Martin to write it or delete it.
- **The offline check site (`tools/check/.site`, esbuild) shows Belot and chess without their table** (backdrop and title only, DOM controls unstyled) – also on `origin/main` before 2026-12-16; the smoke test passes because nothing throws. The real Vite build is fine (checked with `CHECK_SITE=<vite dist built with NODE_ENV=development>`). Not investigated yet; until then look at games through a Vite build, not `.site`.
- **Code review 2026-12-28** ([review-2026-12-28.md](review-2026-12-28.md)): all six problems of the online play are fixed.
- **Code review 2026-12-23** ([review-2026-12-23.md](review-2026-12-23.md), status at its top): every error is fixed since 24.12. E1 (tabla move marking) is published too. Open, because they are not errors: D (copied code), E2 / E3 (Belot, tabla and Santase online), E6, E7, B6, C1, C2, C4.
- **Code review 2026-12-22** ([review-2026-12-22.md](review-2026-12-22.md), status table at its top): all architecture items fixed on 22.–23.12; open: B2 (copied code within the game families: Holdem / Omaha, Poker / Svara, Hearts / Spades, Chess / Dama, Billiards / Snooker, the sudoku family, board games vs Георги – a kit per family) and B3 (splitting the classes over 600 lines).

## Ideas Martin may ask for next

- Design tool: editable game settings (texts, rules), states of a part (hover / pressed / disabled side by side), undo, frames for whole screens (menus, dialogs of a game), a „ready for the agent“ flag per comment.

- Move Santase's top row inside the board; more distinct court figures; pictures for bubbles / dealer mark.
- More skins (another full design) using the same `skin` + `theme` mechanism.
- Multiplayer over the WebSocket protocol (rooms / lobby already exist as components).

## Log

- 2026-12-31 · **Blur-up for every banner of the lobby** (Martin). `lobby/scripts/blur.py` (run by `small.py`) writes a 16 px WebP of each game banner to `lobby/data/blur.json` with the picture's hash; the build inlines them as `__BLURS__` (only in the lobby's script), tiles and the spotlight show them as background until the picture fades in. A new banner without a preview fails `node lobby/check.mjs`. Test: `lobby/test_blur.py`.
- Solitaire now uses its own navy felt panorama in the lobby and header (original archived in gpt-originals c507ae65). The gold three-card heart emblem was verified at 390 × 844 in all four games.
- Live viewers across all 43 games get dedicated badge, title and timer rows. Card hands follow other seats, including public Bridge dummy cards. Private domino and letter racks are hidden. Checked watch.py (43/43), additional Runes, Black Peter and Bridge runs, 320 × 568 and 1440 × 900 layout checks, unit.mjs and npm run build.
- Belot spectators see four compact portrait fans. Emerald reserves a row for the live badge and separates the clock from the title. Verified with watch.py belot and --share belot.

- 2026-12-31 · **More time by consent** (Martin: „дали може да ми даде още 30 секунди … одобрение от всички играчи … 15 секунди“). When a move's time runs out the table stands and everybody else who plays is asked: `game/online/moreTime.ts` (`MoreTime`, messages `match:late` / `match:more`), used by all three engines; the cores got `resume()`. One no or no answer in `CHOICE_MS` = the loss as before; no limit on repeats. Bot-players answer yes or no at random (50 %, after 2–9 s): at the common tables in `MoreTime`, in chess and Belot in `bots/seats.mjs`. Plain bots („Бот …“) are not asked; with only them at the table the time is simply over. Tests: `more-time.test.ts` (every game of the common tables), `match.test.ts`, `belot-online.test.ts`, `lobby/test_social.py`.
- 2026-12-31 · **The time for a move is on the portrait of whoever plays, in every online game** (Martin: „секундите … върху аватара“, „горния таймер отпада“, ring green → bright red). `core/net/TurnClock.ts` finds the visible `Avatar` of the seat in `TurnClock.scene` (own: picture `avatarPlayer` or „Ти“; others by name; four without names: by picture) and sends it `setClock`; a seat without a portrait gets a round one beside the title (`.turn-seats`, also the way to ask for friendship, so `.table-contacts` is gone). Belot's Emerald table draws its own (`data-end`). Colour: `elements/base/turnColour.ts`. Tests: `turn-clock.test.ts`, `watch.py --share belot`.
- 2026-12-31 · **Waiting for players = the list of players from the first moment** (Martin). Server: `match:waiting` (`Matchmaking.tellWaiting`) in all three engines; page: `MatchPanel.wait`, the same dialog becomes „Намерени играчи“. „Приемам“ is off until everybody is there. The question about bots is a button on that list (`:botOffer` does not reach the game while `searching`). Private tables keep their own wait.
- 2026-12-31 · „Изход“ in „Край на масата“ leads to the lobby, not to the start window (Martin): `TablePage.lobby`. „Отказ“ while searching still goes back to the start window. Test: `lobby/test_social.py` `check_exit`.
- 2026-12-31 · **„Към лобито“** (Martin) in the start window and on the list of players, also after „Намерен съперник“: `match:leave` before the game has begun counts nothing (no loss, leave or drop). Test: `match.test.ts`.
- 2026-12-31 · **Waiting is a minute** (Martin): the delay before bots are offered is 60 s (`WAIT_S` in `bots/main.mjs`; rows with the old first values 5 and 10 s change once, `user_version` 1) and so is the time to accept (`MEET_MS`). Bot-players still come after 3–9 s.
- 2026-12-31 · **No advice and no look at the tricks taken against people** (Martin: history stays only where the rules allow it). Belot online: no hint, no „Взятки“ (button, score, results). Spades online: no suggested bid. Santase keeps its own tricks (allowed). A new online game must not offer advice.
- 2026-12-31 · **„Сподели за гледане“ shares at once** (Martin: „този попъп е излишен“). `TableShare.open()` sends `watch:share` itself and shows the QR code and link; the step „Започни споделяне“ is gone and its explanation stands under the QR code (`roomShare.ts`). Tests: `lobby/test_social.py`, `watch.py --share`.
- 2026-12-31 · **Category „Пасианси“** (`solitaire`, after „Карти“; Martin): Свободна клетка, Пирамида, Паяк, Клондайк. Супер Заек and Лавровият проход → „Други“, Релси → „Пъзели“; Then Плъзни и слей (`slide-merge`) and Сливане (`merge`) → „Други“. Saved lobbies follow by themselves: `currentCategories` (`shared/siteRules.ts`) now has one step per `categoryRevision` (now 3) – add the next step there for a later change of the defaults.
- Belot spectators see four compact portrait fans. Emerald reserves a row for the live badge and separates the clock from the title. Verified with watch.py belot and --share belot.

- Multiplayer confirmation and table questions use the shared gear dialog. Browser coverage in lobby/test_social.py checks the four-player roster, stable actions and closing on start.
- 2026-12-30 · **A slow session check no longer throws players out** (Martin: „виж защо се случи срива и го оправи“; seen in a load test on his PC, 100 and 500 players at once). `server/platform/game.mjs` asks `auth.mjs` (and it `policy.mjs`) about every player every 3 s and with moves, with a 2 s timeout, and took any error for a refusal: one pause over 2 s closed every socket. Now only a refusal (4xx) ends the session; without an answer the player stays up to 120 s after the last good check and never past the session's end, and the log says it once in 10 s. **The check is every 30 s now, not 3 s, and no longer with every move** (Martin: „да, направи проверката на 30 секунди“; `SESSION_CHECK_MS`): the price is that a stopped game or operator goes on up to 30 s for those who play already; new players are refused at once. Flight with a wallet stays strict (3 s and before every message). What paused the services in the first runs is not known (it did not come back, nothing like it in the server's log). Test: `tables.test.mjs`, „a slow or broken check“.
- 2026-12-30 · No empty table before an online game (Martin, screenshot): `play.ts` called `revealGame()` for every `?server=` page before the game was loaded. The loader now stays until the first scene is ready; `TablePanel` dialogs lie over it, „Гледаш на живо“ is hidden until then. `watch.py` (also `--share`) fails when a page is seen without its loader before the game runs.
- 2026-12-30 · **One start window** (Martin): `chooseMode` (`app/src/onlinePlay.ts`) shows „Намери играч“, „Създай маса“ and „Игра с бот(ове)“ together, for every online game; the step „Мултиплеър“ with „Назад“ is gone. A guest sees „Влез, за да играеш с приятели“ in place of „Създай маса“ (a table needs an account). Test: `lobby/test_social.py`.
- Lobby house ads follow the game column. The mobile close glyph sits inside the banner with a 44px touch target. Google sizes are unchanged. Width checks in `lobby/test_ads.py house`.

- Category header symbols — `app/src/core/belotEmerald/categoryMark.ts` uses the existing gold gradient. Lobby defaults in `lobby/data/lobby.json`, older Gamuko placements upgraded by `currentCategories` in `shared/siteRules.ts` (categoryRevision 1). Keep palette and pause behavior independent of categorisation.

- 2026-12-30 · **Every player at a table has their own colour** (Martin: „и двамата са с белите … в не се сърди човече всички са с червените“; „може да се върти масата“). The server shows everybody the game as „the player“ (seat 0), so everybody also got the player's colour. Now `TableView.side` says whose colours they have, `GameLogic.side$` → `Game.takeSide(side)` repaints the parts (`base/sides.ts` `fromSide`), the places on the screen stay: tabla, ludo (the board turns, `PathBoard.turns`), go, reversi, gomoku, connect four, tic-tac-toe, halma, xiangqi, dots, ladders, estates, curling, air hockey, table tennis, cannons. Draughts and morris had right colours but the black player sat at the top: the board (hand) is turned now. Decided: whoever moves first has the first colour, a new game swaps them (connect four, tic-tac-toe and halma keep them). The check screenshots of „Четири в редица“ showed no discs (stand-in `earcut` without holes; the live game was right): the checks take the real one now. Check: `sides.test.ts`, `watch.py --sides`.
- 2026-12-30 · **Private tables start with fewer players** (Martin: „за такива игри старт бутона трябва да се активира когато минималния брой хора е достигнат“). `onlineMin: 2` for holdem, omaha, poker, svara, ludo, macao, runes, black-peter: „Старт“ is on from two, and the seats left over are really empty (no silent bots): `TableHost.empty`, `empty` in the machines' data, two at a table for four sit opposite each other. Belot, bridge, spades, hearts and 3-5-8 keep their full tables (their rules need them). Automatic search still fills the table. Also fixed: a svara game won by the third seat was counted as a draw (`winners.ts`).
- 2026-12-30 · **Watching a game = a client of the game server without a seat** (Martin: the stream of pictures was „грешен подход“; the viewer's own client gets the real data over the WebSocket and shows only the players' moves, without their controls). `game/online/watching.ts` (links, 24 viewers each) in all three engines; `wss://…/games/<game>?watch` in `game.mjs`; client `core/net/{WatchNetwork,WatchTable,WatchPanel,TableShare,ViewQueue}.ts`, `core/spectate.ts` hides the controls. Decided: viewers never see anybody's hand (a player could otherwise read an opponent's hand through that opponent's link), only online tables can be shared, not games against the computer, Associations or Flight. The picture relay (`spectators.mjs`, `/v1/watch`, npm `ws`) is gone. Checks: `online.sim.ts` has a viewer at every table, `watching.test.ts`, `tables.test.mjs`, `watch.py` (also in `play.yml`; `--share` goes the whole way from a player's menu to the viewer). **Found on the way: online Battleship never swapped the fleets**, so the second player saw the first one's ships as their own and both shot at the same board; fixed in `battleship/online.ts` with a test.
- 2026-12-30 · **The time for a move is always on the screen in every online game** (Martin: „искам 30те секунди за ход … да се показва и играча да знае колко му остава“). `core/net/TurnClock.ts`: a DOM plate under the title with seconds and an emptying bar, own turn golden (red and pulsing in the last 10 s), another player's grey, none for a plain „Бот …“. `OnlineTable` shows it at the common tables (time counted from a change's arrival, so an animation does not add any), `MatchPanel` in chess and Belot. Server: bot turns carry a clock too, so a bot-player looks like a person; air hockey and table tennis send `idle` + `clock` after half the time without a touch; `table:clock` after `resume`. The old line of the last 15 s is gone.
- 2026-12-29 · **Time for a move, leaving, records and matching in every online game** (Martin's request; guide: `app/docs/games.md` „Време, напускане и рейтинг“). 30 s for every move, else the game is lost; leaving is a loss, the opponent has won and gets 15 s to go on with a bot; a closed page or the lobby keeps the seat until the time for the move is over (card „още върви“ in the lobby). Rating, wins, losses, leaves and drops per game. Found players see each other's record: 10 s for „Приемам“ / „Потърси нов играч“. Decided here, tell Martin when he asks: every accepted step of a turn starts a new 30 s, at most 180 s a turn; no answer in 10 s accepts; ships 90 s, then a ready fleet; real-time games: 30 s without a touch loses; a game with a guest counts but moves no rating; whoever was refused is not offered again for 60 s. Associations and Flight keep their own rules. All 41 common-table games come back after a reload (`resumed$`).
- 2026-12-29 · **Bot-players at the common tables** (Martin: „Да, добави ги към 37-те игри и публикувай“; before, those games only asked „Още няма играчи“). `personas` in `server/platform/games.mjs` says where; `tablePersonas` (`bots/seats.mjs`) asks `/seat` for as many free ones as there are empty seats after 3–9 s, `TableServer.seatPlayers` seats them (`bot: false`, `contact` = their id), `/release` when the table is gone. Not at private tables. (Since then with ratings and the meeting before the game, see above.) On by default; the switch „Ботове-играчи“ is per game in the backoffice. Tests: `tables.test.mjs`, `personas.test.mjs`.
- Private tables, guest QR invites, host-selected bots and live spectators — implementation `f8273bce`, [Codex's notes](private-tables-review.md).

- 2026-12-29 · **Review of the private tables and the live spectators** ([review-2026-12-29.md](review-2026-12-29.md)): eight problems, all fixed with tests. The main ones: a host who left the page for 30 s to send the link lost the table; a lost connection killed the spectator link for good; Belot (Emerald) had no „Сподели за гледане“.

- Redrew the eight small backgrounds listed in docs/gpt-assets/README.md. The new 1024 × 1536 PNG sources live in ai-team/data/assets/gpt/<game>/background.png. The game packs use full-resolution WebP exports.
- Desktop brass trim and panel offsets share a 4–6px width outside the game. Shared titles have a feathered shadow behind sharp lettering.

- House banners adapt to the desktop side column independently of fixed Google unit dimensions.

- Classic pinball artwork is aligned to the physics field. Desktop guide starts expanded and header menu/audio paths use medium strokes (2.1 for adventure, 1.75 otherwise).

- Desktop guide and ad share caption styling. The lobby reopen tab matches the game edge tabs horizontally. Tile info uses a centered vector glyph.

- Desktop guide uses top tabs for game information and rules, inline action icons and the same close mark as the ad.

- Desktop guide offers game menu actions and inline rules. Local restart uses the shared menu command, online and custom games keep their own menu.

- Desktop side tabs are slimmer and taller with 44px hit areas. The unframed ad close icon shares the caption centerline.

- Lobby house anchor slides down to a reopen tab. Google takeover and kids exclusions still apply.

- Shared desktop panels now include both software fallback pages (forest-sprint and wild), with side-only sponsor changes on restart.

- Desktop player: collapsible left sponsor slot, rotating house creatives at round breaks, and a separate right game guide.

- All six dice games use the beveled ivory dice from Табла without loading legacy face textures.
- 2026-12-29 · **Sharp texts and pictures on every screen** (Martin: „има елементи който се размазват включително и текстове“): `Stage` draws at up to 3× (was 2×, stretched by the browser on 3× phones) and goes down to 2× by itself when the frames stay slow (`FrameWatch`); `core/sharpness.ts` gives every visible text one picture pixel per screen pixel, on whole pixels (Martin's second report: menu rows at y = 372.5 were smeared on 1× desktops). Still soft on purpose: the layer behind an open dialog. Backgrounds (Martin: „оправи и размазаните фонове“): 16 scenes and tables that `import.py` had shrunk are imported again at the full size of GPT's originals (snooker, air hockey, plinko, roulette, balloons, colour square, runner, seven building games). Eight are only ≈ 510 × 766 and have no bigger original (block-puzzle, bubbles, liquid-sort, tabla, alphabet, counting, maze, animal-sounds): ordered from GPT in `docs/gpt-assets/README.md`; the bigger originals under the first four codes show an OLDER design, don't import them. The other backgrounds are already as big as their 1536 px originals.

- Online table dialogs now keep their borders within phone safe areas and scroll on short screens.

- Ladders now waits for a single validated landing-square tap after human rolls, including online. Bots keep their automatic walk.

- 2026-12-29 · **A lobby name on two lines has the shorter line on top** (Martin). `lobby/src/model/nameLines.ts` picks the cut; a name with a long first word („Праисторическата долина“) cannot have it.
- 2026-12-29 · **Written names instead of the games' logos in the lobby** (Martin: „вместо логата на игрите искам такива надписи навсякъде“, pointing at „Дивият зов“): tiles, „Препоръчани“ and the turning banner. `--letters` (longest word) shrinks the name to one line per word. The logo files stay in `lobby/banners/`, unused; the lobby's own logo stays. Do not order logos for new games.
- 2026-12-29 · **The lobby in the black interface of the games** (Martin: „искам лобито на гамуко да е със черния интерфейс от игрите“). `lobby/src/styles.css`, `profile.css`, `privacy.html`: the greys and golds of `ONYX` / Belot's table instead of the green, Lora for titles and buttons, Manrope for texts (`build.mjs` copies `emerald/fonts` to `lobby/fonts`). The kinds' background pictures stay, blended to grey (`background-blend-mode: luminosity`); banners, the header's scenes and the logo keep their colours. `site/site.css` (the pages under `/igri/`, „the lobby's colours“) follows. The backoffice has its own look and is untouched.
- 2026-12-29 · **Profile page** `lobby/profile.html` instead of the profile window (Martin: „искам цялостна страница която ще бъде надграждана не попъп“): settings that exist today (sound, invitations during a game, ads), friends, password, sign-out. A new section = one entry in `lobby/src/view/profile/sections.ts`. `Account.ts` is only sign-in / registration now; the sound choice is in `shared/playerSettings.ts`. The Glass Lab preset is not there: it is a showcase tool and the skins are chosen in the backoffice. Ideas offered to Martin, not decided: avatar, recent / favourite games, statistics. Test: `lobby/test_profile.py`.

- Brami uses four rotating product scenes with direct catalog links and responsive typography, shared by the lobby and operator preview.

- 2026-12-29 · **Contact page** `/kontakti/` with `info@gamuko.com` (`email`, `contact` in `site/data/site.json`; also in `lobby/privacy.html`), linked from every static page and the lobby's foot. The address only forwards to Martin's private mail (ImprovMX, free plan: MX + SPF records of gamuko.com at GoDaddy; no sending from it). All providers (GoDaddy, Vercel, Hetzner, Supabase, ImprovMX) and the mail records are listed for Martin in `app/docs/development.md`. Never publish the private address.
- 2026-12-29 · **The banners turn over** (Martin: „инфо бутон … банера се завърта и на гърба му има дескрипшън … с правила и история“, „трябва да присъства в хтмл-а“): `lobbyAbout` (`site/build.mjs`) writes the texts of all games into the lobby's index.html (56 KB gzipped), `InfoCards.ts` moves each behind its banner (`hidden="until-found"`) and turns it, growing to a readable card. `history` of 121 games in `site/data/games.json`: written from general knowledge, own games say so. The title and ✕ stay in a row of their own and only the text under them scrolls (Martin: „оправи X-a“ – it sat on the scrollbar). The banner and its „i“ tilt together (`.tile-turn` inside the still `.tile-box`, which feels the pointer, so the tilt also holds at the edges). Its scrollbar keeps a gap from the frame and the round corners (`::-webkit-scrollbar`; Chrome ignores that when `scrollbar-width` is set too). The text under the banners is a panel of its own, as wide as they are.
- 2026-12-29 · **A page with description and rules for every game, SEO** (Martin: „направи страниците с описание и правила за игрите“, „SEO … ключови думи“): `site/` writes static pages without scripts (`/igri/`, `/igri/<kind>/`, `/igri/<game>/`, `/za-nas/`, `robots.txt`, `sitemap.xml`) in both deploys; texts in `site/data/`, keywords in `site/README.md`. The lobby has a title, description, preview and a text at the end of „Всички“; `play.html` is `noindex` (only a canvas). No pages for the casino kind (hidden live). Still missing: a contact page, until Martin gives a public address. Search volumes were not measured.
- 2026-12-29 · **Ads between levels in all games** (Martin: „при приключване на ниво да се показва реклама“): `core/ads/roundBreaks.ts` recognises the buttons for the next level / hand / game by their shared ids, so games do not know about ads (before: only values of dialogs, i.e. between levels only in Laurel Pass). The game stands still under an ad (`ContainerGameHost.covered`). No ads at a table with people. Levels that go on by themselves (mini golf, maze) call `GameHost.levelBreak`; the maze is a children's game, so the flag keeps its ads off. Real ads wait for Google's approval of H5 Games Ads.

- Lobby inline placements default to 90% Google and 10% Brami, with house fallback on no fill. Operator campaigns live in the versioned lobby document (houseAds). Preview with ?ads=house.

- Desktop backgrounds resolve relative to the page even when CSS lives in assets and are packaged by loaderIcons for all catalog games and individual distributions. The fallback pages for Forest Sprint and Wild use the same framed scenery.

- 2026-12-29 · **`lobby/test_house_break.py` follows the ad on the left**: `c05b2e5d` moved the side ad to the left and let a sponsor fill the column, but the test still looked for the old sizes on the right, so „Checks“ was red (and the game servers wait for green). Now: our own ad stands inside the window and never over the game; Google's keeps its 150 px.
- 2026-12-29 · **An ad to the right of the game on a computer** (Martin, on Snakes and Ladders: „искам реклама от дясно, но я направи така че да се вписва в дизайна на страницата“): `core/ads/SideAd.ts` + `desktop.css`, all games of `play.html` that may have ads. Google's unit `side` of `core/ads/ads.json` (the lobby's unit for now), else our own; a brass frame like the game's. At least 150 px from the game: Google's advice for game pages, so on narrower windows a smaller one or none. Only on the right, as he asked. `lobby/test_house_break.py`.
- 2026-12-29 · **Our own ads wherever Google has a place** (Martin: „нашите ленти са огледални на гугъл рекламите – където ги има, трябва да има и нашите“). (1) Bar at the bottom of the lobby, phone and computer: `lobby/src/view/HouseAnchor.ts`, when Google shows no anchor within 8 s (or is blocked / at 0%). Google's wins, also when it comes later; it is recognised as a visible `body > ins.adsbygoogle`, because Google documents no mark for it – check on the real one once the site is approved. (2) Full screen in the games, before a game and between rounds: `core/ads/HouseBreak.ts`, when `adBreakDone` reports no ad or the script is blocked; at most one per 120 s in a tab (`sessionStorage`), closes by itself after 15 s. Same sponsors and Google's share as in the lobby; products and links in `shared/houseAds.ts`. None for children, none between rounds at a table with people. `?ads=house` shows only ours. `lobby/test_ads.py`, `lobby/test_house_break.py`.
- 2026-12-29 · Lobby foot: **„Настройки за реклами“** (Martin: „да, добави връзка“) opens Google's consent message again (`googlefc.showRevocationMessage`), else leads to `privacy.html#ads`. Chosen instead of a message on every visit. Works for real once Martin publishes the European message in AdSense; our own (house) ads need no consent, they store nothing.
- 2026-12-29 · **Priority loading in every game** (Martin: „искам да имаме приоритетно зареждане на ресурсите … промяната да важи за всички игри“): the loader's picture, then the first screen, then the rest behind the game; a level that is not there yet shows the loader over the blurred, darkened last scene. One mechanism for all games (`PictureQueue`, `SceneGate`, `elements/base/pending.ts`; `app/docs/architecture.md` „Приоритетно зареждане“). The portraits (`emerald/players.webp`, was a 2.7 MB PNG in every game) load only where they are seen. Measured in Chrome at 10 Mbps, all 142 games: before the first screen 1.5 MB on average instead of 4.9, Super Rabbit 3 MB instead of 36. Laurel Pass's soldiers and the pirates' other ships load behind the first screen; until then the drawn ones stand in. The missions now wait for the models of their first view instead of showing the drawn shapes.
- Desktop play uses two slim brass borders outside the stage. Removed the blur, edge masks and periodic canvas sampling.

- Shared play page keeps the portrait stage centered with soft sampled edges blending into each game’s lobby panorama. The side placement on the right shows real ads since 2026-12-29 (`core/ads/SideAd.ts`); `&adPreview=1` is gone.

- 2026-12-29 · **Everybody plays without an account** (Martin: „искам игрите които не са мултиплайерни да могат да се играят и без логин, мултиплеарните игри да могат да се играят и като гост“; also because AdSense is reviewing gamuko.com and saw only a sign-in). Game pages use `currentPlayer()` (null = guest), the lobby no longer stops a banner tap; only the showcase asks for a sign-in. Online, a guest gets a ticket through `POST /v1/guest` (`server/platform/guests.mjs`) for public tables, as „Гост_1234“; decisions: friends and private tables stay with accounts, guests are unrated. Hidden games (now the whole „Казино“) do not open by a direct address either (Martin: „да, блокирай казино игрите и с директен линк“): `app/src/hiddenGames.ts` reads the live lobby; showing them again in the backoffice opens them.

- 2026-12-29 · **Google ads in the lobby** (Martin: „сложи и 4-те реклами“): under the spotlight, between the kinds (at most two), at the foot, and Google's own anchor at the bottom of the screen (`data-overlays`; AdSense does not allow our own sticky unit on a phone). `lobby/data/ads.json` holds the ad unit ids; Martin sent one unit (4080446156), used in all three places for now; units of their own for the places give separate reports. Same flag `ads` as the games; none beside the children's games. `lobby/test_ads.py`.

- 2026-12-29 · Lobby: the signed-in button now says „Профил“ (initial + name) and opens „Моят профил“ (friends on gamuko.com, password, sign-out as a quiet button). Martin asked for a way to reach his profile: before, only the name was shown and the window looked like a sign-out prompt.

- Tank Guard: shared Three.js corridor camera, live minimap and relative controls. Switch back to 2D above pause or with V.

- 2026-12-28 · Design tool: samples of `TankArena` (Tank Guard). Its missing entry made „Checks“ red, and the game server only takes commits with green checks.

- Tank Guard: overhead tank sprites pivot at the hull. Shots start at the visible muzzle in all four directions.

- Tank Guard (tank-guard): new solo arcade game with five maps, GPT tank atlas and lobby banners, mobile and keyboard controls.

- 2026-12-28 · **Fixed the six problems of the review of 28.12** (Martin: „Да, оправи и шестте проблема. За 5 бота може да приеме на рандом или да откаже приятелството, ако бота няма приятели вероятността да приеме да е по-висока“): details in [review-2026-12-28.md](review-2026-12-28.md). Bot-players can be friends: chance in `friendChance` (`server/platform/social.mjs`), presence from their day plan; they refuse private tables after a moment (no bots there). New browser test `lobby/test_social.py`.

- Pearl Snake: curve the head and tail along the track, overlapping and matching their neighbouring scales.

- Morris: clip the frame and counters before scaling, sharing the resulting textures across the reserves and moving pieces.

- Morris: fit a wider board and both reserves, sharing the player row with prompts on shorter screens.

- Morris: centered player rows, removed captured-piece trays, placement prompt and resign/draw buttons. Kept the reserve rows and end-of-game restart.

- Pearl Snake: close every pop gap with a visible impact. Only matching seams trigger chain checks.
- Pearl Snake: GPT stone slab and six scale textures, translucent relief from each track and flexible strips for the moving body.

- Mahjong: crop the side rails of the background via an opt-in cover zoom. Other games keep their existing cover fit.

- Runner: replaced the framed scoreboard with a maple branch under the counters. Checked narrow screens and animated coin collection.

- Rails: brushed steel and four brass bolts for fixed track tiles. The train departs between two station buildings.

- Tabla: show a red X for blocked continuations after a legal first step. Tested 2+5 in both orders.

- 2026-12-28 · Code review of `db6384f4..272878ad` (84 commits) – [review-2026-12-28.md](review-2026-12-28.md): six open problems, all in the new online play (friends, private tables, `multiplayer` flag). Guide and map brought up to date with the new modules; Log entries until 23.12 moved to `log/until-2026-12-23.md`.

- **Tabla** — Classic, Tapa (pinned checkers) and Dilbara (same direction and ascending doubles), with per-variant online rotation. Loader stays until the game starts.

- **Runner** — kilometre captures pause until CONTINUE. Autumn scoreboard with centred coin counter, baked with runner-hud.mjs.

- **Runner** — independent little white bunny with 8 running frames, 5 jumping frames and a forward-facing catch. Rebuild with `node app/scripts/runner-bunny.mjs` (sharp).

- **Tangram** — procedural stained wood, rounded bevels, engraved solution pattern and side layers below assembled faces.

- **Rails** — the lower roof covers arriving cars. The route continues until the last carriage clears the station entrance before scoring.

- **Online play** — Supabase-authenticated social API, private seat pools, friendship and deferred invitations in the profile, multiplayer flag, and three tabla opening layouts. Policy stores the graph in a SQLite sidecar beside POLICY_DB. See server/platform/README.md.

- **Runner** — Kilometre chases and automatic captures, faster stages, coins and independent HUD pulses. The 14 hare frames are rendered from the existing Super Rabbit hero.glb and coat.webp (Running, jump, idle).

- **Maze** — Pulsing destinations on each straight corridor, including backtracking. The star celebration waits for the animal to arrive.

- **Alphabet** — Ю now uses ЮТИЯ and a dedicated transparent clothes iron illustration in all three modes.

- **Kids** — Removed the remaining eight instruction strips and inline feedback text. All nine games retain their task visuals, audio, stars and menu rules.

- **Kids Jigsaw** — One permanent New Game button below the tray, including during the win banner.

- **Kids Jigsaw** — Removed the hint strip and its reserved space between the tray and the next picture button.

- **Rails** — Top and bottom stations on a wider board. Transparent sod overlays reveal the meadow above exposed soil. Two coaches follow the locomotive by distance along the golden route. Tested 120 seeded puzzles and all three board sizes.

- **Game headers** — Aligned menu and sound or pause with the lettering under the crest. Measured 140 shared headers and Belot’s separate layout at four viewport sizes. Added alignment checks to the browser play suite.

- **Tabla** — White resin dice with beveled edges, inset pips and opaque gray used dice. Other games keep their existing dice.

- **Rails** — Raised turf tiles, transparent golden tracks and sunlit meadow match the loading banner. The train and gold follow the same circular bends. Verified on mobile through arrival.

- **Runner** — Both icons bounce when a pickup reaches its counter. The receiving icon gets the stronger bounce, including after 50 acorns.

- **Runner** — One heart and a life multiplier. Collected hearts fly to the life counter independently of acorns.

- **Runner** — Single row for lives, acorns and distance. Pickups fly to the counter, which reaches full size at 50 acorns. Smaller replay button. Verified mobile pickups, game over and restart.

- **Spider** — fixed suit position and size across overlaps, with more room between face-up cards.

- **Spider** — one upper-left rank and one centred suit per face, fitted to the visible area in long columns.

- **3-5-8** — select a card then a pending recipient, with remaining counts and named incoming swaps. Tested both directions on mobile and the exchange rules.

- **Spider** — dedicated large indices, double face-up spacing and compact indices for long columns. Checked all three suit modes, deal, undo and a 23-card column.

- **Falling Blocks** — rotation above right and hard drop between movement arrows.

- **Falling Blocks** — aligned the drop button just above the right arrow with a 10-unit gap.

- **Falling Blocks** — removed the speed and record strip during play. End scores and saved records remain.

- **Falling Blocks** — three round movement and rotation controls below the board, separate drop arrow below the next piece.

- **Runner** — pine and maple layers render at full opacity at all scroll positions.

- **Lights Out** — night terrace, amber and smoky glass lamps, sapphire frame from the loading banner style. Checked touch input at all three sizes, logic simulation and typecheck.

- **Runner** — round rabbit-style controls and autumn sky behind the top controls. The viewport includes the top inset while keeping the ground fixed.

- **Runner** — immediate duck and jump controls, second press for air jump, quiet HUD and heart pickups with safe landing space. Checked 60 landing cases and mobile touch input.

- **Rails** — transparent tiles and animated gold route before departure. Verified all 12 entry/exit combinations, puzzle simulations and a full mobile run.

- **Tabla** — repaired all four outer mitres on the 1440 × 1092 board and aligned the checker geometry. Tested corner clearance at three widths, gameplay and mobile layouts.

- **Pinball** — neon dragon artwork, floating scores and open kicker lanes. Six blocked positions reproduced before and cleared after the change. Mobile Chromium verified all four score amounts.

- **Islands** — matched the lobby banner with palm islets, timber spans and turquoise water. Verified mobile layouts on three levels and the 60-puzzle simulation.

- **Crates** — steel walls, pale floor, contoured brass rim, directional walking and pushing. Tested room solver and mobile Chromium.

- **Air hockey** — restored the complete table from gpt-originals, adjusted import bounds and offset the physics view to preserve goal and input coordinates.

- **Space Shooter** — twin cannon sprites with recoil, rotating damage seams and enemy-specific bursts with pooled fireballs and spark trails.

- **Space Shooter** — life, shield and twin pickup medallions above the playfield, timed twin halo and animated shield arcs. No gameplay changes.

- **Central cards** — larger tricks in Hearts, Spades, Bridge and 3-5-8, wider kitty cards in 3-5-8 and larger draw and discard piles in Canasta, Macao and Rummy.

- **Card hands** — shared adaptive overlap for large face-up fans. Use extra phone width in Canasta, Rummy, Hearts, Spades, Macao and Bridge.

- **Black Peter** — the dedicated GPT cat face now matches the mirrored court cards, with ЧП and paw corners. Same pack role and size.

- **3-5-8** — larger player cards use the phone margins and spread out from 16 to 8. The optional Hand.fullFan setting leaves other games unchanged.

- **Santase** — the lower-right pile opens this deal’s won pairs and trick points on either turn. Resets on table clear.

- **Belot** — dismissing the hand summary deals again locally or marks the player ready online. Match results still offer a new game.

- **Belot** — highlight the active portrait with one glowing rim and align the online countdown with that rim.

- **Belot** — keep the table rail, crest and player portraits stable through bidding and trick animations. Mobile regression check in `app/tools/check/belot_table.py`.

- **Черен Петър** — the original cat face takes priority over the themed two of spades in the hand and final reveal.

- **Space Shooter** — ten selectable five-wave sectors, level art, distinct projectile and drop sprites, shield clearance at both edges.

- **Супер Заек** — grounded scenery now follows the terrain vertically during jumps. Replaced the outdoor amber swing support with maple roots and rounded rocks.

- **Супер Заек** — restored original background colours and separated the submerged shaft from the air pocket. Each trail now has dedicated scenery. Added an asset uniqueness check.

- **Супер Заек** — five redrawn crawl passages, matched short and long ledges per region, and shorter floor tiles for the bonus trails. Physics and platform coordinates unchanged.

- **Супер Заек** — replaced four low-resolution supports with rope-free art, refreshed cave walls and pools, removed underwater blur and matched bonus foregrounds to their rooms. Eight painted fish and four rock-rooted kelps share a reusable scene layer. Checked five courses, all 30 bonus rooms and dives in mobile Chromium.

- **Супер Заек** — shaded the first forest backdrop by an additional 8% without blur. Gameplay layers and other rooms are unchanged.

- **Супер Заек** — removed background blur in the first forest, retained the shading and restored the waterfall and mill opacity. Other scenes keep their previous filters.

- **Супер Заек** — stronger cached blur for the first outdoor forest only, plus softer waterfall and mill highlights. Checked forest, mill and cave in mobile Chromium.

- **Супер Заек** — four scrolling planes in the 25 relic trails and five equipment rooms. Added 12 GPT cutouts, capped short-room sky speed, added underwater parallax and softened the first forest backdrop. Tested the camera offsets in all 30 rooms in mobile Chromium.

- **Супер Заек** — eight GPT cutouts restore middle and foreground parallax for the outdoor courses of levels 2–5. Verified the four regions, scroll offsets and lake clearances in mobile Chromium.

- **Супер Заек** — reframed levels 2–5, softened the backgrounds, shaded platform silhouettes and layered the underwater shaft and cave with a fading surface. Checked portrait lake, dive, cave, dry shelf and trail views in Chromium. Level 1 keeps its existing artwork and water.

- **Супер Заек** — prepared lazy GLB loading for the eight regional patrols. The existing guardians remain active until Meshy exports are available. Tested the slots with local bat and ogre fixtures only.

- **Супер Заек** — isolated in-memory test mode via rabbitTest=1. The top bar visits entrances and exits trails. New portrait backgrounds for stages 2–5 and their trails, wider framing and higher resolution landscape trail art.
- **Супер Заек** — the game menu returns to the oak with per-level in-memory resume. Levels 2–5 have 20 regional relic trails, four equipment routes and their own scenery. Eight enemy concepts prepared. Meshy balance 0, current Three.js enemies retained.
- **Супер Заек** — increased contrast behind the map title and menu. Removed the separate pause button. Opening the menu freezes gameplay.
- **Супер Заек** — five playable levels with separate checkpoints, sequential unlocks and five oak branches. Four new environments and eight animated Three.js enemies. Existing first-level victories unlock level two.
- **Супер Заек** — dormant oak map and a victory sequence restoring one golden branch, using the existing win flag. Levels 2–5 remain locked.
- **Супер Заек** — five backpack tabs with a route map and whole-level totals, shield art, floating chests and per-weapon rewards.
- **Супер Заек** — four locked stages on the oak map. Only the original clearing can start or resume.
- **Супер Заек** — underwater passage to a second pool and dry shore, animated reef, Three.js hand equipment, bag, wings and glider frame. Meshy balance was zero.
- **Супер Заек** — raised the left movement button and its touch target by 16 scaled pixels.

- **Супер Заек** — single-level forest map and relic quest, nonlethal shield, ammo caches and saved counts, canyon gliding, rigged scuba gear and bag overlay.
- **Супер Заек** — deep shafts and dry shelves, underwater Sun in the fifth trail, 36 seconds of air, updated terrain and glider, animated windmill and trail backgrounds. Checkpoints migrate from the shallow lakes.
- **Супер Заек** — 3D glider, Meshy crouch adaptation and crawl, one starting heart (two max), timed traversal, bag inventory, gem trails, oak and shore rendering. Old saves convert coins to gems.
- **Супер Заек** — four traversal clips in hero.glb. Meshy Swim Forward retargeted to the rabbit, three adaptations of existing Meshy motions. Ladder height and vine angle drive animation time, hand positions guide the equipment.
- **Супер Заек** — forest lakes with diving, flexible vines, hollow logs, rope ladders, glider crossing and new woodland gear. Crossing tests in super-rabbit.sim.ts.
- **Супер Заек** — six doors, local entry/exit checkpoints, scuba cave, double jump, glider, vines, ladders, tunnels and arsenal. See RabbitKit, traversal.ts, checkpoint.ts and arsenal.ts.
- **Супер Заек** — RabbitRewards flies pickups to the HUD and covers room changes with light. Passage progress in moves.ts stops on pause, with the relic reaching its slot before the return.
- **Супер Заек** — RabbitView animates two electric filaments on cast time. The radial contact shadow fades and spreads on jumps.
- **Супер Заек** — the five trails reuse the original Meshy ogre and bat rigs with separate palettes. Hand magic uses energy-arc.webp.
- 2026-12-26 · **Супер Заек** — five themed trails with Meshy guardians. Casting samples only arm rotations over the current gait.

- 2026-12-26 · **Супер Заек** — generated the round ogre and red bat in Meshy from the original sprites, with custom rigs. The jump pose tracks vertical speed.
- 2026-12-26 · **Супер Заек: the freeze.** Martin: „Заека не трябва да е в т поза когато спре“, „когато заека спре спрат и енемитата“, „вече не може да скача“ = one fault: his browser kept the old `hero.glb` (only the run) beside the new code, which threw on every frame without a clip. Now the models' addresses carry their version (`rabbit-models.json`, checked by `packs.test.ts`) and a missing clip falls back to the run. Enemies: the round ones of the original pictures, made in Meshy (entry below); Martin: „трябваше да използваш съществуващите, които имахме първоначално“. Keep these characters. The design tool's `RabbitView` sample got the fields of the new run (Checks were red).
- 2026-12-26 · **Супер Заек** — four forest stretches, five secret routes per level, relic gate and next level. Meshy clips for the rabbit, rigged ogre and bat. See `super-rabbit.sim.ts`.
- 2026-12-26 · Red checks after the new look of the menus: Стрелки 3D and Samurai have no 2:1 small panorama, so their pages asked for a missing file. `NO_PANORAMA` (`core/belotEmerald/adventure.ts`) lists such games, `packs.test.ts` finds a new one. When GPT draws them, delete them from the list.
- 2026-12-25 · **Супер Заек** — replaced the temporary lobby art with five illustrated banners and their mobile copies.
- 2026-12-25 · **A server for every game with more than one player, with bots on the server** (Martin: „искам всички игри, които се играят повече от 1 човек, да поддържат ботове на бекенд ниво“, „направи сървър за всички игри, които са с повече от 1 играч“). 41 more games play at common tables (`app/src/game/online`: `machineTable` runs the game's own XState machine for people and bots, `arcadeTable` the real-time ones; one `<game>/online.ts` each), beside chess, Belot, Associations and Flight. On the server they are two processes, `tables` (34 games, port +13) and `arcade` (7 games with physics, +14); `networks.mjs` gives new games to the site's operator by itself (`offer`), bots are on by default after 10 s and only with consent. gamuko.com asks „Игра с друг играч“ / „Игра с бот“ for all of them (`"online"` in game.json). Checks: `online.sim.ts`, `arcade.sim.ts`, `server/platform/test/tables.test.mjs`, and every game opened in Chrome by two people or with bots. Known: the plain bots play at „medium“; bot-players (personas) sit only at chess and Belot; a real-time game shows a small correction when the connection is slow. Fixed on the way: the air hockey puck could be squeezed through a corner.
- 2026-12-25 · **The look of the 3D adventures for every game** (Martin: „Всички игри да получат скин като на 3D игрите“). `ADVENTURE_LOOK` in `core/cardTable.ts` sets `palette.adventure` for all: floating title with the golden spade, no bar, round corner buttons, menus and results under the game's panorama, pill buttons, gold rims on plates. `palette.pauses` (the 3D adventures) = pause in the right corner; the others keep the sound there, full screen is in the menu. Belot's HTML table follows at the end of `table.css`. `loader-icons.mjs` now ships every game's panorama. No panorama yet: arrow-cube, samurai (they show the spade).
- 2026-12-25 · **The skin of the games is chosen in the backoffice, not in the lobby** (Martin: „искам в бекофиса да мога да активирам различните скинове на игрите, махни секцията от лобито“). New operator section „Скинове“ (`backoffice/skins.ts`): Изумруд (default) / Стъкло / Класически for all games, a category or a game. Kept as `skins` in the flags document (`shared/flags.ts` `SkinRule`, `skinFor`), so the database, API and publishing are the same; per operator, not in the global settings. `play.ts` reads it (`loadSkin`); `?skin=` previews one (`shared/gameSkin.ts`), and now also over the Emerald table, which used to win over everything. The lobby's picker and the browser's saved choice (`gamuko.gameSkin`) are gone. Known: single-game builds have no flags and stay Emerald; the presets of Glass Lab are still per browser.
- 2026-12-25 · **„Супер Заек“ is a catalog game** (Martin: „добави Супер Заек в 3D приключения“): the prototype `carrot.ts` (14.12, never in the lobby) became `super-rabbit` with the adventures' header, pause and result; same level and feel. `carrot.html` now only opens it; the asset folder `carrot/` was split into `gold/games/super-rabbit/` (roles `rabbit…`) and `super-rabbit/` (model). The live lobby is in the database, so a new game used to land under „Други“ until someone moved it: now `withNewGames` (lobby and backoffice) puts a game the saved lobby does not list where `lobby/data/lobby.json` has it. Banners are placeholders made from the game's own scene; GPT's are ordered (`lobby/banners/PROMPT.md` № 124).
- 2026-12-25 · **„Оникс“: one black-and-gold colour for every game** (Martin: „Направи нов цвят черен … и го аплайни на абсолютно всички игри“). `ONYX` in `core/cardTable.ts` replaces the colours of all the groups (`ALL_GAMES`; null = the groups' own colours again, they are kept); own backgrounds and boards stay (his decision of 21.12). Belot's HTML table reads the same colours as CSS variables (`belotColours()`), its card back through `inColours`. The 3D adventures' menus take `Colours.world` instead of each world's tones; their HUD and joystick (`expeditions/instruments.ts`) are black and gold. Icons on buttons are white in gold rims (his follow-up; dark on gold buttons), the loading screen is black. The skin's id is still `emerald`; its name in the backoffice is „Оникс“ now.
- 2026-12-24 · **Single-game builds have all their pictures, fonts and models again** (Martin: „Оправи и грешката с липсващите картинки и шрифтове“). `app/scripts/standalone.mjs` (operators' clients, `mobile/prepare.mjs`) copied only the game's own pack without the other games' folders. Since the Emerald interface every one of the 140 games lacked the table's fonts and portraits and fell back to the old look; 49 also lacked borrowed pictures (the Sudoku board in Kakuro, dice, kids' stars) or 3D models read by name (Laurel Pass, the missions, Wild, Forest Sprint). Now `app/scripts/pack-files.mjs` decides: what the page uses (`emerald/`, `sfx/`) + the own pack + `packFiles` of `game.json` (new optional field, not published in the catalog), and the fonts' licences go along. Found by recording what all 140 games request in a browser. Guards: `unit/games.ts` starts every game and names each file its single build would lack; `check.sh` builds and opens the clients of the four online games (`test.py --web`) where Vite is installed, so also in CI. The published site was never affected: it serves every pack. Sizes: Belot 6 MB, median 5 MB of assets, a 3D mission 36–43 MB because it takes the whole `adventures` pack.
- 2026-12-24 · **Belot with other players** (Martin: „Да, добави Белот с друг играч“). `belot/game.json` `"online": 4` (the field is now the number of seats at a table, chess 2), so gamuko.com asks „Игра с други играчи“ / „Игра с ботове“. The server that existed only dealt and checked moves; now `BelotServer` (waiting, consent for plain bots, names, ratings) + `Table` (one match): 30 s per turn, then the server passes / plays a card and the player is „away“ until „Продължи играта“; „Напусни масата“ = a bot plays the seat to the end and the one who left never gets the win; nobody of the people left (or none connected for 60 s) = broken off, a loss if they were one team; the next deal when everybody has read the score (≤ 20 s); announcements, „Белот“ and the hand's score reach the players. Plain bots sit only beside those who agreed (`botSeats`), as in chess. Client: `BelotOnline.ts` out of `BelotGame`, `tableLayout.ts`; the Emerald table got the search screen, names with ratings, the turn's ring / bar, the questions. Bot-players needed no new play code; at least 6 stay free for Belot (`spare`). My calls: the times, a leaver's seat goes on instead of ending the match for the other three, partners by the order of sitting down (no „play with a friend“ yet), the portraits belong to the seats, not to the players. Checked: `unit/belot-online.test.ts`, `server/platform/test.py`, a real phone-size page against the local platform (alone with three bot-players, two people + two, plain bots, time running out, reload, leaving, 1280 × 720, `table=original`), whole matches with the new and with the previous server. **Live it needs one switch:** backoffice → operator Gamuko → „Ботове“ → Белот → „Пусни ботовете“ (was off on 24.12); without it four people are needed.
- 2026-12-24 · Tabla: where a picked checker goes, written on 21.12 and published now (Martin, 24.12: „Да, качи промяната в таблата“; the request of 21.12: „когато съм на ход … да ми маркира ходовете и с 2-те зарчета къде мога да отида … следващия пул показва само неизиграния ход“ + „дори да не мога да стъпя някъде пак ми го показва но в червено и хода не може да се играе“). `moves.ts` `reachFrom(ctx, from)` → `Reach[]` (`to`, `dice`, `steps`, `open`): each die left (open, or closed where it points but may not go: `rules.landing`), and the same checker on with more dice (every step through `movesNow`, so legal; doubles up to 4×). `BackgammonBoard` command `setReach` (gold glow + the dice „6“, „6+5“, „3×4“; red ring with a cross over the blocking checkers, red dice number). `TablaGame`: any own checker can be picked (one that may not move shows its red places), a gold place plays its steps (`CHAIN_MS` 320 between steps, input waits), a red place plays „error“ (`blocked` output). Found and fixed on the way: `nextSteps` only offered the first steps of `legalPlays`, which keeps one play per resulting position, so with 3-5 the 5 could not go first (13 → 8) when 3 then 5 ends the same; now every step after which the roll can still be played fully (DFS `depth`; one-die rule kept). Sim: reach checks (3-5 from 13 and 24 with 19 blocked, after one die, a double, steps of 3+5) and 400 random rolls: every offered step finishes the roll, every legal first step is offered. Browser check: 24 with 6-5 → 18 „6“, 19 red „5“, 13 „6+5“, played to 13 in two steps. Fixed before publishing: the steps of a move with both dice went on after „↶“ (and moved another checker) and after the game was closed; now they are `afterDelay` and `stopStepping()` ends them (`unit/tabla.test.ts`). `setTargets` of `BackgammonBoard` is gone, the design sample shows `setReach`.
- 2026-12-24 · **Fixed every error of the review of 23.12** (Martin: „Оправи всички намерени грешки“); item by item in [review-2026-12-23.md](review-2026-12-23.md). Server: the settings come back by themselves after a start without the database, and the last ones stay in force meanwhile; the bots' service never makes a second crowd; the server keeps a login of its own (`card_platform`, only the schema `platform`) instead of the project's password; the operators, their games and the bots' settings are copied into the database daily and restored on an empty server; a late bet gives the money back. Backoffice: „Нов ключ“ and „Спри оператора“, no wallet sections where there is no wallet, security headers on admin.gamuko.com. Games: a banner's time ends with that banner (`PuzzleGame.showBanner(message, ms)`; crane, reversi, pinball, draw-path, kids-jigsaw). Found on the way and fixed: `update.sh` compared the platform's files after it had already changed them, so a change in `policy.mjs` alone never restarted it; people who signed in while Supabase's keys were on their way were refused. Decision: with a database that has never answered, no tickets are given (nobody knows what is switched off). Live since 24.12 09:29 UTC (637711b5): the log says „connected as card_platform“, the lobby and the flags are byte for byte as before. A2 never happened there: the whole log has one „personas: 500 made, 500 in all“ (21.12) and no fallback, so there are no extra bot accounts.
- 2026-12-24 · **Unit and automated tests for the whole platform** (Martin: „направи юнит тестове и автоматични тестове за цялата платформа“). New: `app/tools/check/unit.mjs` (core, network, injector, elements, components, asset packs, `play.html`, the design tool and all 140 games on a stand-in page: started, resized, tapped 80 times, closed, given broken saved data), five test files for the platform's services in `server/platform/test/`, `app/tools/check/play.py` (every game played with taps in Chrome) with its own workflow `play.yml`. The first two run in `./check.sh`. Playing is not in `checks.yml` on purpose: the game servers take only a commit with green „Checks“. Found and fixed: a chain of animations went on after its part was destroyed and threw („Бутни сандъците“; `tween()` in `elements/base/tween.ts`); the last letter of longer notices was cut in every game with the Lora font (measured without the page's language, `core/Stage.ts`). The review's server bugs A1, A2, A4, A5 are now reproduced by `todo` tests and still wait for a decision. Without a sample in the design tool's library: ColourSquareBoard, NavalShot, PathBoard, SamuraiView, SprintView (`NOT_SHOWN` in `design/tests/library.test.ts`).
