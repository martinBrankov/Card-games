# Codebase map (for agents)

Where everything is and the APIs you will call. The live, complete version (every class, member and its code) is the docs site explorer: `#/packages` (generated from `src/` by `scripts/docs-model.mjs`).

## Top level

```
app/                                    THE GAME (its own project; paths in the rest of this file are relative to app/)
  index.html, play.html, showcase.html  the three Vite pages (entries: src/docs/main.ts, src/play.ts, src/showcase.ts)
  vite.config.ts, package.json          pages, version.json, virtual:docs-model / virtual:docs-guide
  src/                                  the code (packages below)
  public/asset-packs/                   asset packs (index.json + one folder per pack)
  scripts/                              check-architecture.mjs, docs-model.mjs, build-gold-deck.py, flatten-plate.py
  tools/check/                          offline checks (no npm): setup, typecheck, logic sims, bundle, smoke, shot
  docs/                                 human docs (Bulgarian; shown on the site under #/guide)
design/                                 THE DESIGN TOOL (own project, see the last section)
lobby/                                  THE LOBBY (own project: every game as banners by kind; see its section)
mcp/                                    MCP server for agents (server.mjs, check.mjs = smoke test + CLI), registered in .mcp.json
docs/agents/                            agent docs (this folder)
AGENTS.md, CLAUDE.md, README.md         entry points
check.sh                                every check of both projects
.github/workflows/deploy.yml            on push to main: build app (npm) + design tool → one GitHub Pages site (design under /design/)
```

## elements (`src/elements`) – knows nothing

- `base/Element.ts` – `Element<Config, Commands, Output>` extends Pixi `Container`. `id`, `label = "<Kind>:<id>"`, `config` (merged `DEFAULTS` + settings), `context` (theme, assets, overlay, screen), `commands` / `output` (`SignalBus`), `configure(partial)` (merge + `render()`), `connect(bus, id)`, protected `onCommand(type, fn)`, `notify(type, payload)`, `addSubscription()`.
- `base/Control.ts` – interactive base: states normal / hover / pressed / disabled, `setDisabled`, `PressTracker`.
- `base/SignalBus.ts` – `emit`, `on(type)`, `send({type,payload,target,source})`, `to(id)`, `from(id)`, `signals$`.
- `base/skin.ts` – `SkinAsset` (drawn `{fill,…}` | image `{texture, slice, scale, tint}` | alias string), `StateLook {background, content, offsetY, alpha}`, `SkinView` (draws one; 9-slice with `NineSliceSprite`), `pictureScale()`.
- `base/theme.ts` – `Theme` (fonts `font`/`mono`/`serif`, colors), `DEFAULT_THEME`, `FontKind`, `fontFamily()`.
- `base/config.ts` – `Settings<C>` (deep partial + `id`), `DeepPartial`, `mergeConfig`.
- `base/context.ts` – `ElementContext`, `AssetResolver.texture(alias)`.
- `base/tween.ts`, `motion.ts` (`moveTo` re-parents and flies a card), `effects.ts` (confetti, shake, flash), `layout.ts` (`layoutWidth/Height`), `icons.ts`, `focus.ts`, `charset.ts`, `color.ts`.
- `Button.ts` (`variant` primary/secondary/danger, `assets.active|inactive.<state>`, `font`, `setWidth`, label auto-shrink), `Label.ts`, `Icon.ts`, `Panel.ts` (`setBackground`, `setSize`), `PlayingCard.ts` (`CardData {rank, suit}`, `cardCode()` → "10H", `RANKS`, `SUITS` = ['S','H','D','C'], `PlayingCardAssets {back, faces, style 'simple'|'classic', …}`; picture faces get a drop shadow), `Avatar.ts`, `Badge.ts`, `Chip.ts`, `TurnTimer.ts`, `TextInput.ts`, `Slider.ts`, `Toggle.ts`, `Checkbox.ts`, `RadioButton.ts`, `Dropdown.ts`, `Tabs.ts`, `Progress.ts`, `Tooltip.ts`, `ScrollView.ts`.

## components (`src/components`) – knows elements

- `base/Component.ts` – `Component` extends `Element`; protected `make(Type, settings)` (child with same context), `tell(target, command, payload)`, `listen(observable, fn)` (auto-unsubscribed). Context adds `create()`.
- `base/boardPicture.ts` – board pictures: `PictureInset` (the picture's frame as fractions of its width / height), `NO_INSET`, `evenInset()`, `aroundPlayArea(w, h, inset)` (picture size around a play area + where it starts), `pieceSprite(texture, w, h?)`, `fitInside()`, `framePicture(texture, w, h, edge, border)` (nine-slice tray with a thinner frame). `Component.loadedTexture(alias)` = the texture or null (then the component draws).
- `base/decks.ts` – `DeckKind` `'full' | '7-A' | '9-A'`, `DECK_RANKS`, `deckCards(kind)`, `shuffle(cards, random?)`.
- Table parts: `Backdrop` (background + optional `board` picture fit to size + texts), `Hand` (fan; `selectMode`, `setPlayable`, tap / drag to play, dim tints), `CardPile` (deck / discard, `shuffledDeck(kind)`), `CardTable`, `TrickArea` (slots per seat), `Talon`, `PlayerSeat` (avatar, timer ring, name with optional `assets.namePlate`, `assets.glow`, score, status), `Portrait` (framed picture, plate, glow, `say` bubbles, `setMark`), `TeamScore` (stacked / expandable rounds), `ChipStack`, `Stepper`, `ScoreBoard`, `Picture`.
- Tabla: `BackgammonBoard` (spots 1–24 / bar / off, geometry of the picture, `move` animates one checker), `Dice`.
- Mahjong: `TileBoard` (tiles `{id, x, y, z, face}` on a half-tile grid, layers shifted up-left by `lift`; `setTiles`, `remove`, `add`, `setFaces`, `setSelected`, `setHint`, `setFree`, `shake`; output `tap` = top tile).
- Tower defense: `DefenseField` (map picture, `BuildPad`s, towers with level / garrison / building / taken sign, enemies – still pictures that sway or walk cycles from one-row sheets chosen by direction –, the player's people (`setUnits`), reach circle, shots, spears, blows, falls; `standing`, `marks`; taps → `tapPad` / `tapGround`), `DefenseHud`, `DefenseShop` (tower cards → `pick`), `TowerMenu` (one tower's state + order cards → `pick` / `close`). Logic in `game/tower-defense` (data-driven `TowerDefenseRules`: tower levels, enemy `attack` / `breaker`, `crew` for builders and squads, `refund`; events `BUILD`, `SELL`, `ORDER`); `laurel-pass` is the first game on it.
- Chess: `ChessBoard` (squares a1 = 0 … h8 = 63, `inner` = squares inside the picture, `setPosition`, `move` with rook / en passant, `setSelected`, `setTargets`, `setLastMove`, `setCheck`, output `tap`), `TextPlate`, `CapturedTray`.
- Puzzles: `CellGrid` (cells: flat / raised, text, pencil marks, flag / mine / cross icons, block lines, selected, lit, flash, `tap` / `hold`, `setSize`), `SlidingBoard` (numbered tiles slide by number, `setSize`), `GemBoard` (gems by id; `setGems`, `play(GemStage[])` → `played`, swipe / two taps → `swap`, hint pulse), `LetterPicker` (letter keys idle / hit / miss → `pick`), `Gallows` (drawn, `setStage`, `setOutcome`).
- Puzzle / board-game components take optional GPT pictures in `assets.*Image(s)` (+ `inset` / `frame` / `art` = where the play area is in the picture); without them they draw as before.
- Casino: `SlotReels` (reels in a cabinet window; `spin { grid }`, `hurry`, `showWins`), `SpinWheel` (sectors drawn over a wheel picture; pointer + `tick`, or a roulette ball), `BetTable` (spots laid out by the game, chips, winners, dolly), `NumberBoard` (numbered tiles by state, daub, win frame, waiting pulse, 9-sliced frame), `BallTray` (drawn balls), `ScratchCard` (scratch foil off with an inverse mask), `FlightSky` (crash-game sky: planes in formation on the multiplier curve, cash-out peel, crash), `RosterPanel` (framed table of a room).
- Board games: `StoneBoard` (stones on crossings / discs in squares, drop / flip animations, hints, last, winning line), `MancalaBoard` (pits + stores, seeds as pebbles, `play(frames)` → `played`), `LadderBoard` (squares 1–100, ladders / snakes drawn, pawns walk then ride, `move` → `moved`), `DotsBoard` (dots, lines by owner, boxes with letters, `tap` = nearest free line).
- UI: `ActionBar` (equal-width buttons; `showOnly`, `setEnabled`, `setLabel`; per-action `assets`, `font`, `fontSize`, `buttonHeight`), `Banner` (`show {title, subtitle?, tone?}`, `hide`; per-tone `assets`, `font`, `textColor`), `Modal`, `Toaster`, `ChatPanel`, `Lobby`, `ConnectionStatus`, `RadioGroup`, `VirtualKeyboard`.
- `index.ts` re-exports the element types games need (`CardData`, `cardCode`, `SUITS`, `RANKS`, `ButtonAssets`, `StateLook`, `SkinAsset`, `DeepPartial`, `PlayingCardAssets`, `FontKind`…), so `game` never imports `elements`.

## game (`src/game`) – knows components, rxjs, xstate

- `base/Game.ts` – `Game<Config, Commands, Output>`: `start()` (load pack → `build()` → `layout()` on every size → `run()`), `connect(bus)`, `destroy()`; subclasses implement `assetPack`, `build`, `layout(size)`, `run`, `teardown`; helpers `onCommand`, `notify`, `listen`.
- `base/GameFactory.ts` – `assetRoles` (required), `optionalAssetRoles`, `assetPack` request, `createComponents()`, `createLogic()`, `asset(role)` → `"<pack>/<role>"`, `cardFaces(deck)`, `pack` (`LoadedPack`), `hasSkin(skin, roles)`, `create(Type, settings)` via host.
- `base/GameLogic.ts` – wraps an XState actor: `start(input)` (also restarts), `stop()`, `send(event)`, `state$`, `on$(emittedType)` (subscribe before `start`), `can(event)`, `snapshot`.
- `base/GameHost.ts` – the contract core implements: `create`, `loadPack(request) → LoadedPack {pack, skin, roles}`, `loadedPack(pack)`, `scene {add, remove, size$}`; `AssetPackRequest {pack, roles, optional}`, `packAsset()`, `cardFaceRole(card)` → `card10H`; optional `network({url, localServer})` → `GameNetwork` (`base/GameNetwork.ts`: `state$`, `request`, `messages(type)`, `drop`; `LocalServer` = a game server run in the page for the demo).
- `skins/GoldSkin.ts` – `GOLD`, `GoldSkin.roles`, `backdrop()`, `button('dark'|'gold')`, `pictureButton(role, slice?, content?)`, `plate()`, `namePlate()`, `scorePlate()`, `banner()`, `dialog()`, `avatar('player'|'partner'|'left'|'right')`, colors `cream`, `darkBrown`, `glow`.
- Each game folder: `types.ts` (context, events, emitted, phases), `rules.ts` (pure card math), `moves.ts` (pure steps → `Step {context, events}`), `bot.ts`, `<Game>Logic.ts` (machine: `setup({types, delays, guards, actions})`, actions `enqueueActions(… commit(enqueue, step))`), `config.ts` (texts, rules, `assetPack`), `<Game>Factory.ts`, `<Game>Game.ts` (wiring; `FRAME` + `place()` in `layout`), `index.ts`.
  - `belot/` also `declarations.ts`, `scoring.ts`; seats `south/east/north/west`, counter-clockwise; exports renamed (`BelotSeat`, `BelotTeam`) to avoid clashes.
  - `tabla/` – `rules.ts` (points 1–24 from the player's side, + white / − black, `legalPlays` / `nextSteps` for the max-dice rule), `bot.ts`, doubling in `moves.ts`; pack `tabla`.
  - `chess/` – `rules.ts` (0x88-free 64-square board, perft-tested), `bot.ts` (alpha-beta), clocks in context (`clocks`, `turnStartedAt`, delay `clock`); pack `chess`.
  - `morris/` – „Дама“ = nine men's morris (24 points, `MILLS`, `ADJACENT`; stages place / move / fly; a player's mill waits for `REMOVE`), alpha-beta bot; `PathBoard` with 24 points + 18 hand places; pack `morris` from `app/scripts/morris/build.py` (interim). The draughts game (`dama/`) is shown as „Шашки“.
  - `mahjong/` – „Маджонг“ (mahjong solitaire, no bot): `rules.ts` (half-tile grid x / y + layer z, `isFree`, `freePairs`, faces → 36 groups – flowers / seasons match within their group, `solvableDeal` plays backwards on empty spots so every deal can be cleared, `reshuffle`), `layouts.ts` (layers as text; `PYRAMID` 118 tiles, 8 wide), the chosen tile lives in the Game; new component `TileBoard` (stacked tiles, lift per layer, shadows, select / hint / dim / shake / remove / add / flip); pack `mahjong` drawn by `app/scripts/mahjong/build.py` (tile + 42 faces, CJK via WenQuanYi).
  - `ludo/` – „Не се сърди, човече“ for 4 (you + 3 bots): `rules.ts` (progress per piece −1 / 0–39 / 40–43), `geometry.ts` (11 × 11 cells → `PathBoard` field points; fields 0–39 track, 40–55 yards, 56–71 home rows), `bot.ts` (move scoring); new component `PathBoard`; dice = `Dice`; pack `ludo` built by `app/scripts/ludo/build.py` (interim).
  - `dama/` – Russian draughts on the same 64-square numbering (`rules.ts`: men / flying kings, capture chains with the Turkish-strike rule, crowning mid-capture), `bot.ts` (alpha-beta + capture extension); machine and screen copied from chess (same components, `ChessBoard` with `via` / `captured`); pack `dama` built by `app/scripts/dama/build.py` (chess board as is – a1 dark –, chess HUD, title ШАШКИ) + `pieces.py` (the four drawn pieces, AT-5).
  - `puzzle-kit/` – shared by the five puzzles: `PuzzleGame` (abstract Game: `screen()` / `wire()` / `startLogic()` / `newGame()` / `tick()`; menu with `texts.levels`, rules, banner, tall column layout + wide layout) and `PuzzleKit` (gold backdrop, title plate, menu button, plates, bars, banner, dialog; `PUZZLE_ROLES`).
  - `reversi/`, `gomoku/`, `go/`, `mancala/`, `ladders/`, `dots/` – board games vs Георги on `puzzle-kit` (rules / bot / moves pure; machine `turn → player → bot (after botThinks) → … → over`, mancala / ladders wait for `DONE` after the animation).
  - `sudoku/`, `minesweeper/`, `fifteen/`, `jewels/`, `hangman/` – puzzles on `puzzle-kit` (rules / moves pure, XState logic, factory, game; texts and word lists in `config.ts`).
  - `physics/` – the shared 2D physics (pure, no library): `World` (dynamic / static / kinematic bodies; circle, box, capsule; fixed steps; sequential impulses with warm starting, restitution, friction, damping, drag; `step()` → contacts that began + sensors; `beforeStep` drives kinematic bodies, `forces` adds slopes), `collide.ts`, `vec.ts`; `PhysicsGame.ts` (not in the index: it imports components) = `PuzzleGame` + an animation-frame loop + `show` / `forget` / `restyle` of bodies on a `PhysicsField`. Tests `tools/check/logic/physics.sim.ts`.
  - `slingshot/` – side view: `levels.ts` (towers built bottom-up), `range.ts` (boxes that topple, `breakage` by approach speed per material / tipped amphorae / out of range, `arc` for the aiming dots); 12 solver iterations so towers stand.
  - `pinball/` – `table.ts` (round top of capsules, launch lane, bumpers / kickers with `kick`, targets, `driveFlipper` turns a kinematic capsule about its pivot each step with that speed); left / right half of the field = the flippers.
  - `mini-golf/` – 9 holes as data (`holes.ts`: green polygon = borders, sand, water, slopes, bumpers, blocks, windmill); `course.ts` builds a hole (sand / slopes via `world.forces`), `BallWatch` → cup / water / stopped; pull-back putting.
  - `air-hockey/` – vs Георги to 7: `rink.ts` (capsule walls with cut corners, goal pockets, kinematic mallets driven in `world.beforeStep` → their speed hits the puck, `crossingX` unfolds side-wall bounces, `botTarget` defend / attack / home, `BOT_LEVELS` speed / reaction / reach).
  - `billiards/` – eight-ball vs Георги: `table.ts` (cushion capsules + jaws, 6 pocket sensors, a frame round the table; `ShotTracker` = first hit, potted (over a pocket or past the cushion line), rest; `simulate` / `copyTable` for the bot; `aimLine` for the guides), `bot.ts` (ghost-ball candidates → simulated on a copy → best score + aim error per level), `moves.settle` = the eight-ball rules.
  - `merge/` – drop & merge treasures: `jar.ts` (walls far above the field, `findMerges` from the world's contacts, `merge` = two out, the next level in), seeded deals in the logic, overflow = a settled treasure above the line for 2 s.
  - `truss/` – the structure simulation of the building games (pure, XPBD, no library): `Truss` (nodes with mass, links: rigid / soft with a damper / rope; round nodes touch the ground and `solid` links with friction, `rolls` = a wheel, `motor` = its tread speed, gripping only on ground; `force` / `stress` per link, `detach` = a beam torn off one end; `beforeSubstep` moves anchors (quake), `forces` = wind), `vehicle.ts` (`addRigid`, `addVehicle`, `drive`, `steer` = the driver steadying a car in the air, `tilt`, `framePose`). Tests `tools/check/logic/truss.sim.ts`.
  - `build-kit/` – what Мостостроител, Земетресение and Рампа share: `materials.ts` (road / wood / steel / cable: cost, max length, strength, crush, density), `blueprint.ts` (joints on a 20 px grid + beams; `beamEnd` snaps a drag; pure), `structure.ts` (blueprint → truss), `moves.ts` + `BuildLogic` (budget, test refused when empty / over budget, stars ≤ 85 % / ≤ 70 %; also used by Начертай пътя: ink = budget), `BuildFactory` (the screen, `BUILD_ART` = shared pictures `build*`), `BuildGame` (drawing beams, the test loop, stress tints, designs saved per level). The sims' designs are written with `tools/check/logic/build-designs.ts` (`design`, `chain`, `warren`, `tower`).
  - building games (gold pack, art in `gold/games/<id>/` – Claude's placeholders from `scripts/game-packs/placeholders.py` until GPT's, codes in `docs/gpt-assets/build.md`, import table `BUILD` in `scripts/game-packs/import.py`): `bridge-builder/` (`levels.ts`, `crossing.ts`), `quake/` (`shake.ts`: tank on the top joint, sway, wind), `ramp/` (`jump.ts`), `cargo-truck/` (`tracks.ts` = roads from shapes, `drive.ts` = truck with a solid bed + crates, the engine pushes along the ground; camera `setView`), `crane/` (`site.ts` on the physics `World`: swing, drop, landed blocks become static), `draw-path/` (`course.ts`: lines = static capsules), `contraption/` (`machine.ts`: planks, springs, fans' streams as `world.forces`; `fits`), `rails/` (`rules.ts`: tiles, `trace`, puzzles from a seed with their hidden `track`). Each has its sim in `tools/check/logic/`.
  - `plinko/` – the first physics game: `board.ts` builds the pegs / rails / dividers (pure, used by the sim), `nudgeBalls` = a random sideways push at each peg hit; rules / moves / XState logic keep the bank, bets, risk; the multipliers are tuned to the spread the sim measures (8000 balls).
  - casino games (on `puzzle-kit`, bank in `localStorage` `<id>.bank`, shared helpers `casino-kit/bank.ts`: `START_BALANCE`, `CASINO_BETS`, `stepBet`, `startBalance`, `loadBank` / `saveBank`, `times`, `chips`). Randomness is the game's; the logic gets the outcome as data (`SPIN { roll | stops }`, `PLAY { drawn | balls }`, `BUY { ticket }`) so the sims check rules and return rates:
    - `roulette/` – European; `rules.ts` (`WHEEL_ORDER`, `covers`, `odds`, `settleBets`), `table.ts` (spot boxes for `BetTable`, exported as `rouletteSpots` / `ROULETTE_TABLE`); wheel = `SpinWheel` with `ball`.
    - `slots/` – 5 × 3, 10 lines; `rules.ts` (fixed strips of 36, `LINES`, `PAYS`, `gridOf(stops)`, `lineWins`, exact `lineReturn()` 95,7 %); lines 10 / 5 / 1 = menu levels; `SlotReels`.
    - `wheel-of-fortune/` – 20 sectors per risk (`SECTORS`), `SpinWheel` with pointer; risk = menu level.
    - `keno/` – `PAYS[picks][hits]` (exact return 92–95 %), `drawNumbers`; `NumberBoard` (10 × 8, keno frame 9-sliced) + `BallTray`; balls shown one by one, then `DONE` pays.
    - `bingo/` – 75 balls, 2 / 4 cards (menu level; two cards per `NumberBoard` with `splitEvery: 5`), `firstBingo` decides the winner on `PLAY`, `PRIZES[cards]` fall per ball, none after 36.
    - `scratch/` – 6 cells, `printTicket` (chances 16 / 6 / 2 / 0,4 % → 96 %, at most one triple), `ScratchCard` (inverse stencil mask; no masks inside it – a nested mask flips it).
    - `flight/` – crash game for several players: `rules.ts` (`RATE`, `crashPoint`, `multiplierAt`, `timeOf`), `server/FlightServer.ts` (`LocalServer`: rooms of ≤ 6 people + 4 bots, betting 6 s → flying → crashed 3,5 s; crash rolled at take-off, cash-outs and auto targets judged by the server clock; pushes `flight:view`), the client's `FlightLogic` keeps the bank / stake / cash-out; `FlightSky` + `RosterPanel`; real WebSocket server `server/flight/` (reuses `server/associations/ws.ts`).
  - `threefiveeight/` – 3 players, quotas, exchanges (`playerConfirms`), kitty / stage rows.
  - `santase/` – double-tap to play, talon / trump / close / exchange.
  - `blackjack/` – `rules.ts` hand values and payouts; `newShoe(decks)`.
- `index.ts` – exports base, skin and the three games.

## core (`src/core`) – knows everything

- `App.ts` – `App.start(options)` (showcase), `App.play({stageHost, game, pack})` (one game); builds `Stage`, `Injector`, services.
- `Stage.ts` – Pixi `Application` sized to its host element; sets `globalThis.__PIXI_APP__` (used by `tools/check` to find objects).
- `di/Injector.ts` – `value`, `singleton`, `transient`, `get`, `has`, `child()`, `create(Type, settings)` (injects context, connects `id` to `APP_BUS`), `dispose()`, `onCreate(hook)`; `di/tokens.ts` – `THEME`, `ASSETS`, `OVERLAY`, `SCREEN`, `APP_BUS`, `STAGE`, `NETWORK`, `SOUND`, `KEYBOARD`, `TOASTS`, `MODALS`.
- `game/catalog.ts` – `GAMES` (`id`, `name`, `tagline`, `description`, `rules`, `defaultPack`, `deck`, `folder`, `file`), `gameInfo(id)`. Pixi-free. **No hand-written list:** data comes from `games.generated.ts`, generated by `app/scripts/games.mjs` from every `src/game/<folder>/game.json` (git-ignored; written by npm build / dev, the Vite plugin, `tools/check` via `requireSources()`, `design/build.mjs`). The build also writes `dist/games.json` (read by the AI Team panel).
- `game/assetPacks.ts` – `ASSET_PACKS_URL`, `loadPackIndex()`, `loadPackManifest(id)` (cached; applies `RENAMED_PACKS`), types `AssetPackIndex {roles, packs, decks}`, `AssetPackManifest {id, name, description, skin, theme, assets, urls, extras}`, `packTheme()`, `describeRole()`, `faceOfRole()`, `deckFaces()`, `faceOrder()`. Pixi-free.
- `game/ContainerGameHost.ts` – `GameHost` implementation: own child injector (pack theme goes there), `loadPack` (Pixi `Assets.load`, SVG at resolution 2), `view` container, `resize(w, h)`, `dispose()`.
- `game/launch.ts` – `launchGame(id, injector, {pack})` → `{host, game, pack}`; the game comes from `GAME_ENTRIES[id]` (`entries.generated.ts` → each folder's `entry.ts`: `defineGame({ create, sounds })`, type `GameEntry` in `game/base/GameEntry.ts`).
- `Sound.ts` (Web Audio synth: click, deal, flip, chip, win, lose, error, tick, notify), `UpdateChecker.ts` (polls `version.json`), `services/` (Keyboard, Toast, Modal), `net/` (`NetworkClient` (+ `drop()`), `WebSocketTransport` (`ws://` → `wss://` on HTTPS pages), `MockTransport` (option `server: LocalServer` routes every frame to a game's own server), `GameNetworkClient` (what `ContainerGameHost.network()` returns), `protocol.ts`, `mockGame.ts`), `showcase/` (`Showcase.ts`, `types.ts`, `stories/*.story.ts` + `stories/index.ts`).

## docs (`src/docs`) – the docs site, no Pixi

- `main.ts` (router → views; lazy `virtual:docs-model`), `router.ts` (`#/`, `#/packages/<pkg>/<item>[/<Symbol>|/file/<name>]`, `#/games`, `#/assets[/<pack>]`, `#/guide[/<page>]`), `model.ts` (model types), `dom.ts` (`h()`), `highlight.ts`, `markdown.ts`, `diagram.ts`, `links.ts`, `docs.css`.
- `views/overview.ts` (SVG diagrams), `packages.ts` (explorer), `games.ts`, `assets.ts` (packs, roles, decks with tabs, extras, skin / theme swatches, full-size viewer), `guide.ts` (`docs/*.md`).

## Asset packs (`public/asset-packs`)

- `index.json` – `roles` (role → Bulgarian description; `card<код>` describes faces), `decks` (id, name, ranks, games), `packs` (ids, in menu order).
- `gold/pack.json` – `skin: "gold"`, `theme` (serif font everywhere, cream text, gold accent, dark-green panels), 19 roles + 52 `card…` roles, extras (GPT originals: `reference.webp`, sheets, cards, hud plates with text).
- `green-classic/`, `blue-night/`, `burgundy-gold/` – SVG `table`, `card-back`, `opponent` only.

## Scripts

- `scripts/check-architecture.mjs` – package rules (imports and npm per package).
- `scripts/docs-model.mjs` – `buildDocsModel(ts, root)` (TypeScript compiler API over `src/`), `buildDocsGuide(root)` (`docs/*.md`, ordered by `docs/README.md`).
- `scripts/build-gold-deck.py`, `scripts/flatten-plate.py` – image tools (see `docs/assets-and-skins.md`).

## design (`design/`) – the design tool

Own project; imports the app through the alias `@app/*` → `app/src/*` (esbuild alias in `build.mjs`, `paths` in `tsconfig.json` / `typecheck.mjs`). Built with esbuild, not Vite: `node design/build.mjs [out]` (CI: `app/dist/design`; libraries from `app/node_modules`, else from `app/tools/check/.vendor`; copies `app/public/asset-packs` next to the page).

- `src/main.ts` – DOM shell (top bar, canvas, bottom sheet / side panel on ≥ 900 px), the app's services on an `Injector` (same tokens as `core/App.registerServices`; sound muted), `loadGold()` (gold pack via `ContainerGameHost` → `GoldKit {skin, create, cards}`), wiring. Exposes `workspace`, `store`, `__PIXI_APP__` on `globalThis` for `shot.py`.
- `src/library/` – what is on the canvas, mirroring the app: `types.ts` (`LibraryEntry {id: '<level>/<name>', level, name, file, build(ctx) → Built {view, width, height, ready?, dispose?}}`, `BuildContext {create, gold, injector}`), `samples.ts` (`column`, `row`, `fixed` for animated parts), `elements.ts`, `components.ts` (samples, plain + gold), `games.ts` (`launchGame` at `PHONE` 390 × 796), `index.ts` (`LIBRARY`, `entry(id)`, `PAGES` – elements, components, one per game – and `pageOf(entry)`).
- `src/canvas/` – `parts.ts` (`Part` = any app `Element`; `partChildren` skips plain containers; `pathOf` / `partAt` with `Kind[i]` segments; `partUnder` hit test by bounds), `Frame.ts` (artboard: clip, title, own injector scope, `build(changes)` → applies config with `configure()` and positions), `Workspace.ts` (pages: `showPage(id)` disposes other pages' frames and builds this one's, `pageFrames`; world pan / pinch / wheel zoom, camera per page, default grid per page, modes `select | move | play | comment` (only `move` drags parts / frames), Figma-like drill-down picking, dragging parts and frames, selection outline and comment pins drawn in screen space).
- `src/canvas/clock.ts` – pausable `setTimeout` / `clearTimeout` + `Ticker.shared` (`install`, `pause`, `resume`, `toolTimeout`). Workspace: `setPaused`, `editTarget(frame, part)` (on a paused game → creates / continues a scene, remembers originals, returns `games/<id>@<scene>`), `readKey`, `afterEdit` (re-captures the scene picture), `syncScenes`, `applyHistory` (undo / redo on the canvas).
- `src/library/scenes.ts` – `sceneEntry(scene, game)`: a frame showing the scene picture (data URL, site copy, or GitHub API before the deploy).
- `src/model/` – `types.ts` (`DesignDoc {frames, changes[frame][path] = PartChange {label, config, position}, comments: DesignComment[], scenes: DesignScene[]}`, `sceneFrameId`), undo / redo stacks in `DesignStore` (`undo`, `redo`, `history$`; a snapshot per change), scene pictures uploaded on save (`writeBinary`), `DesignStore.ts` (load from GitHub with token else `data/design.json` of the site, localStorage draft, mutations, `save()` = read → three-way `merge(base, mine, theirs)` → PUT, retries on 409), `github.ts` (contents API, token in localStorage).
- `src/panels/` – `Inspector.ts` (position + generic config tree editor; arrays are replaced whole: `partialFor`), `Layers.ts`, `Comments.ts`, `Settings.ts` (token, author), `dom.ts` (`h`, `toast`).
- `data/design.json` – the document (format in `design/README.md`).

## lobby (`lobby/`) – the lobby

Own project, DOM + CSS grid (no Pixi), built with esbuild (`node lobby/build.mjs [out]`; CI → `app/dist/lobby`, served at `/lobby/` next to `play.html`). Imports only `@app/core/game/catalog`.

- `data/lobby.json` – `LobbyConfig`: `title`, `allLabel`, `defaultShape`, `categories[] {id, name, color, rest?, games[] {id, shape?, mark?, focus?}}` (`focus` = CSS `object-position` of the cropped picture).
- `src/model/shapes.ts` – `Shape {w, h}` in cells, `SHAPES` (hero 4×2, landscape 3×2, wide 2×1, tower 2×4, tall 2×3, slim 1×2, square 2×2, small 1×1), `parseShape('hero' | '3x2')`, `candidates(shape)` (shrink order).
- `src/model/packer.ts` – `pack(items, {columns, lookahead = 2, fill = true}) → {tiles {id,x,y,w,h}, rows, holes}`: first free cell, lookahead / shrink, `justifyLastBand` (a short last band stretches to the full width), `fillGaps` (a neighbour grows over free cells, least change of aspect).
- `src/model/lobby.ts` – `buildLobby(catalog, config, banners) → LobbyCategory[]` (unlisted games → the `rest` kind), `gameUrl(id, v)` → `../play.html?game=<id>&from=lobby&v=`.
- `src/model/banners.ts` – `BannerSet {wide?, tall?, square?}`, `pickBanner(set, aspect)` (closest aspect, ties → wide).
- `src/model/lobby.ts` also `spotlightGames(categories, config.spotlight, tab)` (configured games of the tab, else its first 4); `LobbyGame.badge`, `.kind`.
- `src/fx/` – effects, no logic: `Backdrop.ts` (fixed canvas: gold dust + suit sprites, parallax from `Look`, paused when hidden), `look.ts` (`Look`: gyro (Android, no permission) / mouse → `--look-x/y` on `<html>`), `reveal.ts` (`Reveal`: one IntersectionObserver → `pending` / `revealed` with `--reveal-delay` wave, `in-view` gates endless animations), `tilt.ts` (`attachTilt`: `--rx/--ry/--mx/--my`, class `tilting`), `leave.ts` (`leaveOnClick`: `a[data-leave]` → sparks + `.leave-veil` clip-path wipe → `location.assign` after 450 ms; `pageshow` persisted clears it), `motion.ts` (`reducedMotion`, `clamp`).
- `src/view/Spotlight.ts` (carousel: slides `a.spot-slide[data-leave]`, dots with a fill bar = `--interval`, autoplay, swipe, pause on press / hover / hidden page).
- `src/view/LobbyPage.ts` (title letters, count-up, tabs with `.tab-glider`; **pager**: `main.pager` = one `.page` per tab side by side (CSS scroll snap, `scroll-snap-stop: always`), „Всички“ page = spotlight + every kind, a kind's page = its spotlight + its section (so every tile exists twice); `update()` on scroll moves the glider between tabs by the scroll fraction, sets `--away` on pages, the pager height = the page on screen (max of the two while moving); `settle()` 140 ms after the scroll stops: current page, hash + sessionStorage, only its spotlight runs, other pages `inert`, window back to the page top; `sections` = the „Всички“ page's), `BentoGrid.ts` (one kind: columns 4 / 6 / 8 by width (`COLUMNS`), square cells via `--cell`, repacks when the column count changes; tiles are `<a>` with `<img>` or a placeholder).
- `scripts/compose_banners.py` – stand-in banners (5 kinds) + logo (the GPT title plate) for the 7 casino games, put together from their own GPT pictures; replaced by real GPT banners of the same name.
- `scripts/cut_sheet.py` – cuts a GPT sheet of several banners into `banners/<id>-<kind>.webp` (separator lines, PROMPT.md order).
- `build.mjs` (`__BANNERS__` from `banners/<id>-<wide|tall|square>.<webp|png|jpg|avif>`, copied to `<out>/banners/`), `check.mjs` (tests in `tests/*.test.ts` bundled and run in Node, tsc, build), `shot.py` (`--wide`, `--tab <kind>`; fails on page errors, missing tiles, holes); `globalThis.lobby.packed()` for checks.
- `app/src/play.ts`: with `from=lobby` the „‹ Игри“ link goes to `./lobby/?v=`.

## mcp (`mcp/`) – MCP server

- `server.mjs` – stdio JSON-RPC 2.0, no dependencies; tools in the `TOOLS` object (`description`, `input` = JSON-schema properties, `required`, `run(args)` → `{content}`). File tools read / write `design/data/design.json`; live tools build `design/.site` if missing, serve it on a local port (`/data/` straight from the repo), open it in headless Chrome with Node Playwright and call `globalThis.design` (`design/src/automation.ts`: `frames()`, `inspect(id)`, `capture(id, path?)`).
- `check.mjs` – smoke test (in `./check.sh`) and CLI: `node mcp/check.mjs <tool> '<json>'`.
- Comments keep `anchor {dx, dy}` (pin relative to the target part's top-left) so pins follow parts that the live game moves.
