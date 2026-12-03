# Project status (for agents)

Keep this file current: at the end of every session add a line to the **Log**, and move items between **Known issues** and **Done** as they change. Newest entries go first.

## Where things stand (2026-12-01, end of session 2)

| area | state |
|---|---|
| Repo | **two projects**: `app/` (the game, everything below) and `design/` (the design tool); agent docs at the root |
| Design tool | `design/`: Figma-like canvas with every element (19), component (27) and game (6), one page per package / game, undo / redo, pause + scenes, rendered by the real `app/src` classes; select (drill-down), move parts and frames, edit any `config` value, comment pins with replies; saves `design/data/design.json` to `main` through the GitHub API (token in ⚙); live at `/Card-games/design/` |
| Elements | 19 elements (button, label, input, slider, toggle, dropdown, tabs, avatar, playing card, chip, turn timer…), all with showcase stories |
| Components | 27 components (hand, card pile, trick area, talon, player seat, portrait, team score, banner, backdrop, action bar, modal, chat, lobby, chess board, text plate, captured tray, backgammon board, dice…) |
| MCP server | `mcp/` (`.mcp.json`): comments, changes, scenes, live `inspect_frame`, `screenshot`, assets; CLI `node mcp/check.mjs <tool> '<json>'` |
| Games | **Табла** (vs Георги, match to 5), **Шах** (vs bot Георги, 5 min), **3-5-8** (you vs 2 bots, quotas 8/5/3, 9 deals), **Belot** (4 players, you + bot partner vs 2 bots, full bidding / declarations / scoring to 151), **Santase** (66 vs bot, match to 11), **Blackjack** (vs dealer, 3:2, double), **Покер** (five-card draw vs 2 bots), **Тексас холдем** (you + 3 bots, no limit), **Черен Петър** (you vs 3 bots), **Маджонг** (solitaire, 118 tiles), Дама, Шашки, Не се сърди – all playable at `play.html?game=<id>` |
| Skin | `gold` pack = gold skin (GPT design): Belot, Santase, Blackjack, 3-5-8; chess and tabla have their own packs (Martin's pictures) and borrow the gold portraits, plates and buttons; Santase and Blackjack also keep a plain look with the other packs |
| Cards | 52 gold card faces (2–A) as files; games load only their deck (`full`, `7-A`, `9-A`) |
| Docs site | `index.html`: architecture diagrams, package → class → code explorer (generated from `src/`), games, every asset file, guide (`docs/*.md`) |
| Network | `NetworkClient` + mock server (chat, lobby, rooms) used only in the showcase; no real backend yet |
| Checks | `./check.sh` = `app/tools/check/all.sh` (boundaries, typecheck, logic simulations, bundle, browser smoke test) + design typecheck, build, smoke screenshot |
| Deploy | GitHub Actions → GitHub Pages on every push to `main`: app at the root, design tool under `/design/` |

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
- **Reply format** (Martin, end of session 2): Заявка / Какво направих (Claude) / Какво трябва да направиш ти (Martin) + three links – see `AGENTS.md`.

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

- Open comment **#10** (tabla, `BackgammonBoard[0]`) has no text; asked Martin to write it or delete it.

## Ideas Martin may ask for next

- Design tool: editable game settings (texts, rules), states of a part (hover / pressed / disabled side by side), undo, frames for whole screens (menus, dialogs of a game), a „ready for the agent“ flag per comment.

- Move Santase's top row inside the board; more distinct court figures; pictures for bubbles / dealer mark.
- More skins (another full design) using the same `skin` + `theme` mechanism.
- Multiplayer over the WebSocket protocol (rooms / lobby already exist as components).

## Log

- **2026-12-03 · AT-27**: new game **Черен Петър** (`black-peter`, `app/src/game/black-peter/`): human vs 3 bots, 25 cards (9–A + `2♠` as Black Peter, face swapped from pack `black-peter` role `blackPeterFace`, PNG from GPT PR #33), pairs = same rank + same colour, draw one hidden card from the next non-empty seat. New component `DrawRow` (face-down row → `pick` index, locks at once, ≥ 44 px zones). The game loads two packs (`gold` for the table, `black-peter` for the face; `BlackPeterGame.start()` loads the second first). Sim `black-peter.sim.ts`, smoke entry, design samples (`games/black-peter`, `components/drawrow`). Bot choice is random, injectable `random`. Not checked: wide frame by eye beyond one screenshot; no sounds assets of its own (reuses deal / flip / chip / win / lose).

- **2026-12-03 · AT-26 (Claude)**: new game **Покер** (`poker`, five-card draw vs Георги and Елена, 200 chips, ante 10, step 10, one raise, one draw of up to 3 cards). `app/src/game/poker/`: pure rules (`rules.ts` evaluation / pot split, `moves.ts` → `Step`, `bot.ts`), XState `PokerLogic` (dealing → advancing → botTurn | playerBets | playerDraws → settling → gameOver), `PokerFactory` (GoldSkin, components only: Backdrop, PlayerSeat ×3, Hand ×3, ChipStack, TextPlate ×2, ActionBar, Banner), `PokerGame` (tall 400 × 680 and wide 1200 × 675 layouts). Registered in catalog, `launch.ts` (sounds), design library (`CLASSES`), `asset-packs/index.json` (deck `full`), docs `games.md`, smoke test; sim `tools/check/logic/poker.sim.ts` (nine categories, wheel, kickers, ties, odd pot, fold, small balance, drop-out, 25 whole games with the money invariant). Decisions: bots act in table order after the dealer, the player deals the first hand; the draw is marked by tapping cards (max 3, the others dim at the limit); a player who is out of chips while two bots remain does not end the game (spec: only when one seat is left). **Not done:** the mock's frame + check mark on selected cards (only the hand's lift), dealing animation from a deck, chips flying to the pot (amounts jump), `inspect_frame` MCP check needs Node-Playwright (not in this session).

- **2026-12-03 · issue #24 (branch `claude/issue-24-…`, PR to Martin)**: new game **Тексас холдем** (`game/holdem`, id `holdem`): you + 3 bots (Martin's answer), virtual chips (1000), no limit, blinds 10 / 20, play until the bots are broke. Pure rules (`rules.ts` best-of-7 evaluator, side pots, split pots; `moves.ts` blinds / betting / streets / settle), `bot.ts` (strength vs pot odds, bluffs), XState machine `dealing → acting → playerTurn | botTurn | street → handOver → gameOver`; screen on the gold skin with existing components only (`Hand` for hole cards and the board, `PlayerSeat`, `ChipStack`, `Stepper`, `ActionBar`, `Banner`, `CardPile`) + tall and wide layouts. `Hand` got `spread` (card distance, default 0.62 = as before). Gotcha: `enqueue.assign(obj)` in xstate **calls function properties** of `obj` (`random`) – assign with `() => obj`. Sim `holdem.sim.ts` (ranking, pots, betting, whole games with chips conserved), smoke page, catalog, sounds, design tool class. **Not done:** GPT design task for holdem-specific pictures (table, chips, dealer button) – the game uses the gold pack as is; status plates cover the avatars a little; the wide layout was not looked at in a screenshot.

- **2026-12-03 · session 4c**: desktop for all games. Shared `game/base/FrameLayout.ts` (`isWide` at 1.15, `fitFrame`, `WIDE_FRAME` 1200 × 675, `Placeable`); each game's `layout()` calls its own `layoutWide()` on wide scenes. Card games (Santase, 3-5-8, Blackjack) get the wide gold table like Belot (Santase / Blackjack only when the pack has `GoldSkin.wideRoles`, optional roles); board games: board left + a column on the right (frame = board size + panel, so it follows the board); Ludo: board in the middle, two players per side; Battleship: the two boards side by side. **Next:** the docs site, the design tool and the AI panel on desktop.

- **2026-12-03 · session 4b**: desktop („широк layout“, Martin's choice: same site, wide screens get a landscape layout; start with Belot, then the other games and the tools in the same way). Belot: two layouts `TALL` (the phone design) and `WIDE` (1200 × 675, the table turned on its side) in `BelotGame.ts`, switched at width ≥ 1.15 × height (also a phone held sideways). New files `gold/board-wide@2x.webp`, `gold/surround-wide.webp` (roles `boardWide`, `surroundWide`; `app/scripts/build-gold-wide.py` turns the originals). `Backdrop` takes `boardWide` / `backgroundWide` and switches at `wideRatio`; `GoldSkin.backdrop({ wide: true })` + `GoldSkin.wideRoles` – opt-in, so the other gold games keep the tall table until they get a wide layout. **Next:** Santase, Blackjack, 3-5-8, chess, tabla, Dama, Шашки, Маджонг, Не се сърди; then the docs site, the design tool and the AI panel on desktop. Pushing to `main` was blocked for this session (permission), so work goes through PRs.

- **2026-12-03 · session 4a**: AI Team task page – card „Последни линкове“ under the title: the newest game / edit view / documentation links found in the task's comments, its PR's comments and PR bodies (pure `latestLinks` / `siteBase` in `model.js`, unit-tested), as buttons that open a new tab (`target=_blank`). Hidden when no link exists yet. The implement / revise prompts and `ai-team/agents/CLAUDE.md` now ask Claude to end its result with the three links.

- **2026-12-02 · session 3k**: task page redesigned (Martin: „unclear“): on top a card „Последно действие“ (who – GPT / Claude / you / system –, when, what kind, one-line summary, from the task's and its open PR's comments) and „Следва“ (who acts next, one button that does it, the prompt for the next agent with Copy); details and extra actions folded below. Logic is pure `taskProgress` / `classify` / `summarize` in `model.js` (unit-tested).

- **2026-12-02 · session 3j**: chat „🧹 Нов чат“ – closes the chat PR (kept on GitHub for reference) and opens a new draft PR on the same branch.

- **2026-12-03 · AT-16** (branch `claude/issue-16-…`, PR to Martin): new game **Морска битка** vs Георги (`game/battleship`, id `battleship`, pack `battleship` with GPT's PNGs from `ai-team/data/assets/AT-16/`; background / portraits / plates / buttons copied from the `morris` pack). Martin's answers: against the computer; fleet 5-4-3-3-2, manual + random placing, turn changes after every shot, no touching ships even diagonally. Pure rules / `Step` functions, XState `placing → playerTurn → botTurn → over`, `NEW_GAME` is a root event (leaving a state cancels the bot's delayed shot); `random` is injected via the machine input. New component **`BattleshipBoard`** (design tool components page + `design/src/main.ts` loads the pack for its samples). Gotcha: a component field named `interactive` clashes with Pixi's `Container.interactive` (typecheck error) → `tapsOn`. Enemy chart gets only shots + fully sunk ships; the player's lost-game does not reveal the remaining enemy ships (not asked). Checks: `battleship.sim.ts`, smoke page added; screenshots at 390 × 844 for placing / battle looked at. Not done: showcase story, sounds are reused ones (`flip` / `chip` / `notify` / `error`), no title picture (title is a `TextPlate`).

- **2026-12-02 · session 3i**: panel Files tab has two roots – task assets (`ai-team/data/assets`) and the games' packs (`app/public/asset-packs`); pictures show as thumbnails straight from raw.githubusercontent.com (no API request each).

- **2026-12-02 · session 3h**: GPT publishes assets itself: the GPT spec prompt tells Codex to commit pictures to `ai-team/data/assets/AT-<n>/` on `codex/AT-<n>-assets` with a PR („Refs #n“); new workflow job `assets` merges a codex/* PR that only touches `ai-team/data/assets/` and comments the file list on the task; `sync` ignores `*-assets` branches; PR events now include synchronize / ready_for_review. Protocol in `ai-team/AGENTS.md`.

- **2026-12-02 · session 3g**: Codex in GitHub answers only `@codex review` (free-form `@codex` needs the retired Legacy environments). Martin: drop the old option, keep code review → the chat and task comment boxes offer „Codex: преглед на PR #N“ (posts `@codex review` on that PR, a note in the chat without `@codex`); the „@codex comment“ button and GPT auto-start of new tasks are gone (GPT works through copy-prompt / reviews); the Claude card counts Claude's replies as proof of connection.

- **2026-12-02 · session 3f**: Claude answers through GitHub Actions now (token set by Martin). Codex answers `@codex` in pull requests but not in issues (it replies „create an environment“ even with a published environment), so the team chat moved from issue #4 to a never-merged **draft PR** on branch `ai-team/chat` (label `ai-chat`, file `ai-team/data/chat.md`); the panel finds / creates it (`createChat` in `views/more.js`) and hides it from the home PR list.

- **2026-12-02 · session 3f**: Martin asked for a new game **Маджонг**, made like the existing ones → mahjong **solitaire** (one player; the four-player game would need bots for a very long ruleset – not asked). `game/mahjong` (id `mahjong`): rules / layouts / moves / XState machine (`playing` → `stuck` / `won`), hint, shuffle (keeps the rest solvable), undo, clock; every deal can be cleared (backwards deal on empty spots, checked on 40 seeds + 5 whole games in `mahjong.sim.ts`). New component **`TileBoard`** (also in the design tool's components page). Pack `mahjong` drawn by `scripts/mahjong/build.py` (ivory tile with jade back, 42 faces, title МАДЖОНГ; chess background / buttons). GPT design task: AI Team **#11** (created after Martin asked why it was missing – now step 6 of recipe „Add a game“).
- **2026-12-02 · AT-11** (branch `claude/AT-11-mahjong-design`, PR to Martin): the mahjong design task, done by Claude with `scripts/mahjong/build.py` (no GPT pictures came): 8 of bamboo as M / W leaning sticks, 9 of bamboo in three coloured columns (so 7 / 8 / 9 differ at 45 pt), bolder coins (6 petals, thicker ring), flower / season numbers ≈ 11 pt, a gold seam between the ivory face and the jade back. New `scripts/mahjong/reference.py`: plays N pairs with the game's own hints (reads `TileBoard.hinted` through `__PIXI_APP__`, taps with the touchscreen – mouse clicks do not select tiles) and saves `extras/screen-reference@2x.png` (780 × 1688).

- **2026-12-03 · AT-6**: „Не се сърди, човече“ got the GPT design (PNG board 1200², pawns 200², title, `extras.reference`); old WebP board/pawns/title removed; `build.py` marked legacy. Geometry unchanged (BOARD_MARGIN 0.045).
- **2026-12-02 · session 3e**: comment #14 – „Не се сърди, човече“ got its own background (felt with faint dice, pawns and yards, drawn in `scripts/ludo/build.py`, placed where the board does not cover it); #14 answered and closed. GPT has not delivered designs yet (#5–#7 untouched; Codex is not connected).

- **2026-12-02 · AT-5 (branch `claude/at-5-shashki-design-qwdzxz`)**: design of Шашки. Found a bug: the interim board had a **light a1** and the men stood on the light squares – `build.py` swapped columns believing the chess board's a1 was light, but it is dark. Now the chess board is used as it is. New `app/scripts/dama/pieces.py` draws the four pieces (200 px PNG, ivory / ebony with a gold rim line; kings with a big gold crown + gold ring, readable at 41 px); title saved as PNG; `extras/reference.webp` (real screenshot mid-game) and `extras/board-with-pieces.webp`. GPT's images never arrived (its spec got a 403), so Claude made them; GPT can still replace them in the pack.
- **2026-12-02 · session 3d**: Martin's „Дама“ is nine men's morris → new game **Дама** (`game/morris`, id `morris`): placing / moving / flying, mills take a piece (not from a mill unless all are), loss under 3 pieces or blocked, draws; alpha-beta bot depth 4; reuses `PathBoard` (new command `remove`; hand places outside the picture). The draughts game keeps id `dama` but is now called **Шашки** (catalog, menu, title ШАШКИ). `scripts/dama/build.py → title()` keeps words between the laurels. Pack `morris` interim (`scripts/morris/build.py`). GPT: design task #7 (also asked to review the rules); #5 renamed to Шашки.

- **2026-12-02 · session 3c**: new game **Не се сърди, човече** (`game/ludo`, id `ludo`): you (red, bottom-left) vs Георги / Иван / Елена (gold portraits); rules: 6 to come out and roll again, 3 tries when only a 6 helps, exact count into the home row without jumping own pieces, knocking back to the yard; bots score each move. New component **`PathBoard`** (board picture + field points, walking pieces, pulsing rings for movable pieces, destination dots); dice = `Dice`. Pack `ludo` is interim, drawn by `app/scripts/ludo/build.py` (board and pawns drawn, title plate from chess via `scripts/dama/build.py → title()`, which now takes one or two lines). Sim `ludo.sim.ts`, smoke page, design tool class. GPT asked for the design: AI Team task #6.

- **2026-12-02 · session 3b**: new game **Дама** (`game/dama`, id `dama`, Russian draughts: men capture backward, flying kings, compulsory chain captures with the Turkish-strike rule, crowning mid-capture, draw by repetition / 15 king moves each / agreement) on the chess screen and components (`ChessBoard` got `BoardMove.via` + `captured` for jump chains); bot = alpha-beta depth 6 + capture extension; sim `dama.sim.ts` (perft 1–4, capture rules, bot, games); smoke page; design tool class. Pack `dama` is an interim look built by `app/scripts/dama/build.py` from chess (board with swapped squares so a1 is dark – the chess picture has a light a1) and tabla (checkers; kings = checker + gold crown; title ДАМА). GPT asked for the real design: AI Team task #5 (`agent:gpt`).

- **2026-12-01 · session 3a**: new project **AI Team Manager** (`ai-team/`, Martin's spec): tasks = issues `ai-task` with `agent:` / `prio:` / `status:` labels (no TASKS.json – one source); protocol + memory (`AGENTS.md`, `RULES.md`, `PROJECT_CONTEXT.md`, `agents/`, `config.json` with roles, maxRevisions 3, stop flag, Codex bot logins); workflow `.github/workflows/ai-team.yml` (`@claude` → claude-code-action on the Claude **subscription** token `CLAUDE_CODE_OAUTH_TOKEN`; Codex review with findings on an `ai-team` PR → Claude revises, ≤ 3; PR opened / merged → task status; global concurrency = one Claude run at a time); static PWA panel `ai-team/web` (vanilla ES modules, no build, deployed to `/team/` by deploy.yml): agent cards with real checks, Kanban, new task + uploads, task detail (start Claude, copy prompt → Codex / Claude Code, paste spec back), PR diff / checks / approve-merge / reject / revise, chat issue, files, settings (roles, labels, workflow on/off, projects), STOP, bg/en; checks `node ai-team/check.mjs` (node tests + browser flow vs a fake GitHub API) added to `check.sh`. Not tested live: no Claude token / Codex link in the session; the Codex bot login `chatgpt-codex-connector[bot]` is from memory – verify on the first review. Shipped as a PR (Martin's spec: approve before main).

- **2026-12-01 · session 2 – summary for the next agent**: the repo became two projects (`app/` + `design/` tool) plus the `mcp/` server. Design tool: pages per package / game, select vs move tool, undo / redo, pause + scenes, comments with pins anchored to parts, copy-for-agent, GitHub save with Martin's token (auto-save after the token; drafts merged against their own base). Martin's comments #1–#13 carried into the app (Belot layout and score plate, chess trays) – all closed except #10 (empty). Games added: **3-5-8** (with staging rows and the kitty), **Шах**, **Табла**; Belot rules to 151 with capot. Chess and tabla run on Martin's pictures (pieces sheet, board, background) with Belot's portraits and buttons. New reply format and the three-links instructions written into `AGENTS.md` / `CLAUDE.md` / recipes („Release“).

- **2026-12-01 · session 2z**: chess background = Martin's picture (`chess/background@2x.webp`, role `background`; old `felt.webp` removed). `Backdrop` got `boardFit: 'cover'` (the picture fills the frame, keeps its shape, edges cut, masked to the frame).

- **2026-12-01 · session 2y**: comment #13: chess captured trays are pictures only (`CapturedTray` `show: 'pieces'` + owner portrait `assets.icon`, no text). Design tool bug fixed: an unsaved draft was laid over the newest repo doc as a whole, so Martin's next save undid the agent's replies (#10–#12) – the draft now keeps the version it started from and only its own edits are merged (`readDraft` / `writeDraft`). Replies re-posted.

- **2026-12-01 · session 2x**: comments #11, #12: chess captured-pieces titles readable – 14 px, wrapped within 80 % of the plate (two lines), pieces under them, trays 76 px high (layout moved down, FRAME 822). #10 (tabla) is empty – answered, left open.

- **2026-12-01 · session 2w**: chess board replaced by Martin's board (1254 px, squares at 74 / 71, 1108 px); the old composed board, its originals and `scripts/chess/board.py` removed.

- **2026-12-01 · session 2v**: tabla uses Belot's (gold) portraits too (player + Георги = gold `avatarLeft`), like chess; the tabla zip's avatars removed.

- **2026-12-01 · session 2u**: chess uses Belot's (gold) portraits and menu button – the chess zip's avatars, menu and settings buttons removed; no settings button any more (the menu has everything).

- **2026-12-01 · session 2t**: chess pieces replaced by Martin's sheet (12 pieces, speckles removed, same scale, `scripts/chess/sheet.py`); old pieces and their clean-up scripts removed.

- **2026-12-01 · session 2s**: replies end with three links now: game, edit view and documentation (Martin's request); AGENTS.md / CLAUDE.md updated.

- **2026-12-01 · session 2r**: new game **Табла** (`game/tabla`, id `tabla`, pack `tabla` from Martin's zip): standard backgammon (opening roll, max-dice rule, bar, bearing off, doubling cube, gammon / backgammon ×2 / ×3, match to 5), 1-ply bot with cube decisions, undo + „ХОД“ confirm; components `BackgammonBoard`, `Dice`; board = clean board without trays stretched to portrait; sim `tabla.sim.ts`; smoke page; design samples.

- **2026-12-01 · session 2q**: new game **Шах** (`game/chess`, id `chess`, pack `chess` from Martin's zip): rules with perft-verified move generation, alpha-beta bot (depth 3 + captures), 5-minute clocks, draw offer / resign, end rules; new components `ChessBoard`, `TextPlate`, `CapturedTray`; asset clean-up scripts `app/scripts/chess/`; catalog `deck` may be null; design tool samples load the chess pack; sim `chess.sim.ts`; smoke page.

- **2026-12-01 · session 2p**: 3-5-8 staging (Martin): cards you get wait in a row above the hand (`stage` Hand) until „Потвърди“; the kitty is 4 face-down cards on the table (`kitty` Hand), opens only for you as dealer: tap a card above + a card in the hand to swap, confirm lays down the 4 above; exchanges with you wait for CONFIRM in the logic (`playerConfirms`, `awaitingConfirm`), the card you must give back (highest of the suit – the rule stays forced) is lit.

- **2026-12-01 · session 2o**: comments #8, #9: Belot – no name plate under your own portrait; the partner is „Иван“ (a player name, not „Партньор“).

- **2026-12-01 · session 2n**: new game **3-5-8** (`game/threefiveeight`, id `358`): rules agreed with Martin (3 players, 52 cards, 16 each + 4 kitty, quotas 8/5/3 rotating, dealer picks trump or no trumps and swaps the kitty, follow suit, score = tricks − quota, exchanges over → under with the highest card of the suit back, 9 deals). Logic sim `threefiveeight.sim.ts` (12 full games), catalog, launch + sounds, smoke page, design tool page (automatic from the catalog). `Hand` got `setSelectMode`.

- **2026-12-01 · session 2m**: comment #7: closed score plate shows the points of the hand being played under the games won (`TeamScore.setCurrent`, `texts.current`; Belot: game points of the tricks taken so far, then the hand's result); open plate unchanged (hands + game points).

- **2026-12-01 · session 2l**: Martin confirmed the game goes to **151** (standard rules: first to reach 151 ahead wins; equal → one more hand; never ends on a capot hand; other target by agreement = `rules.target`). Added the capot rule to `matchWinner` + sim checks; rules texts updated.

- **2026-12-01 · session 2k**: comment #6: the Belot plate shows **whole games won** (counted in `BelotGame.gamesWon`, per page visit); the line under it the current game's points (`setRoundsTotal` = matchPoints, template `{left} : {right}`); the column the hands („врътки“) of the current game. Martin wrote „a game = hands up to 250“; the rules say 151 – asked him, not changed.

- **2026-12-01 · session 2j**: Martin wants every reply to end with the game link **and** the design tool (edit view) link; written into AGENTS.md / CLAUDE.md.

- **2026-12-03 · AI Team panel**: Табло → секция „Игри“: „Едит вю“ (design/) и „Документация“, после за всяка игра „🎮 Играй“ и „✏️ Едит“ (`page=games/<id>`). Списъкът се чете на живо от `app/src/core/game/catalog.ts` през GitHub API (`gamesFromCatalog` в `ai-team/web/src/model.js`, кеш 5 мин), така че нова игра в каталога се появява сама – панелът не се пипа.

- **2026-12-01 · session 2i**: comments #4, #5 (via MCP): Belot score plate stacked (НИЕ / ТЕ on top, scores under), `{n} игри ▾` under it, tap opens a column with every hand's points of the match (`TeamScore` `layout`, `expandable`, `addRound`, `clearRounds`, `setExpanded`, output `expanded`; Belot adds a round on `handEnded`, clears on 0 : 0); plate 100 × 44 so it no longer touches the title. `check-architecture.mjs` now works from any folder.

- **2026-12-01 · session 2h**: first real save from Martin (3 comments + an accidental card move). Done: Belot title centered and bigger (width 170), score plate smaller in the top-right corner (112 × 30; `TeamScore` text now scales with the plate height and the score shrinks to fit; `Label` got `setSize`), south portrait / hand moved up and suit / call bars down so the name plate no longer touches the suits. Comment #3 (pins move when adding a new one) not reproduced; pins are now anchored to their part (follow it as the game moves) and the comment is answered and left open. New **MCP server** `mcp/` (+ `.mcp.json`): comments / changes / scenes, live `inspect_frame` and `screenshot`, `list_assets`; `node mcp/check.mjs` in `./check.sh`.

- **2026-12-01 · session 2g**: Martin said he saved, but no save reached the repo (no commit, design.json empty). The tool now saves by itself right after a token is entered, asks to save leftover unsaved edits on start, and shows save / token errors in an alert instead of a short toast.

- **2026-12-01 · session 2f**: Martin asked to fix his comments, but none reached the repo (no save; likely no token). Added „📋 Копирай всичко за агента“ in the Comments tab: copies the comments + changes as text / JSON to paste in the chat. If he pastes it, put the JSON into `design/data/design.json` (keep `version`), then follow „Apply design changes“.

- **2026-11-30 · session 2e**: design tool – undo / redo (↶ ↷, ctrl+z); ⏸ pause of the game (timers + animations); edits or comments while paused branch into a **scene** (picture + state of that moment, `games/<id>@<scene>`, for later implementation); ⏵ resumes and puts the live parts back.

- **2026-11-30 · session 2d**: design tool pages (Martin: „every game in a separate project, separate pages for all packages“): Елементи, Компоненти, one page per game; only the open page is built and running; `?page=` / `?frame=` in the URL; camera per page.

- **2026-11-30 · session 2c**: everything back in its original place, as Martin asked: `design.json` was already empty (nothing had been saved); his browser's draft is dropped on the next load (`DRAFT_KEY` → `design.draft.2`, the old key is removed); ⚙ „↺ Върни всичко (незаписаното)“ for later.

- **2026-11-30 · session 2b**: design tool – moving only with the move tool (✥) and only the selected part / a frame by its title; the select tool (➤, default) never moves anything (Martin: parts moved too easily).

- **2026-11-30 · session 2**: repo split into `app/` (game, moved unchanged) and `design/` (new design tool: canvas with all elements / components / games from the real code, select / move / edit config / comments, GitHub save of `design/data/design.json`); deploy builds both; `check.sh`; agent docs updated (two projects, recipe „Apply design changes“, design-tool pitfalls).

- **2026-11-30 · session 1** (commits `c9e4b73` … `1024608`, then the agent docs): scaffold, elements and components, architecture refactor into packages, game package with XState Blackjack, Santase, docs site + play page + asset packs, Belot in the GPT design, all asset files visible in docs, 52-card gold deck and three decks, correct 9-slice for buttons and plates, gold skin for all games, human docs + guide tab + CLAUDE.md + `tools/check`, agent docs (`AGENTS.md`, `docs/agents/`), tap-by-text in `shot.py`.

### Martin's requests in session 1, in order (to understand his priorities)
1. Pixi framework with WebSocket, components showcase; then buttons with states, sliders, toggles, inputs with an in-app keyboard, dropdowns; then many general and card-game components, chat, lobby, effects, sounds.
2. Strict architecture: elements / components / core; then a `game` package between core and components (factory + XState logic, games use only components).
3. Blackjack, then Santase against a bot.
4. A documentation site: levels package → item → class → code, diagrams, links to play the games, asset packs stored separately and chosen per game.
5. Belot from his GPT design (zip of pictures): whole game, cards drawn in the same style.
6. See **all** assets in the docs; then the whole deck as asset files and no diagonal line on court cards; then decks of all cards / 9–A / 7–A.
7. Fix the 9-slice of the buttons, then of the name badges and the НИЕ / ТЕ plate.
8. The gold skin for all games.
9. Skills / docs so work can continue in other sessions; then **documentation for subsequent agents** (this).
