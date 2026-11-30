# Codebase map (for agents)

Where everything is and the APIs you will call. The live, complete version (every class, member and its code) is the docs site explorer: `#/packages` (generated from `src/` by `scripts/docs-model.mjs`).

## Top level

```
index.html, play.html, showcase.html   the three Vite pages (entries: src/docs/main.ts, src/play.ts, src/showcase.ts)
vite.config.ts                          pages, version.json, virtual:docs-model / virtual:docs-guide
src/                                    the code (packages below)
public/asset-packs/                     asset packs (index.json + one folder per pack)
scripts/                                check-architecture.mjs, docs-model.mjs, build-gold-deck.py, flatten-plate.py
tools/check/                            offline checks (no npm): setup, typecheck, logic sims, bundle, smoke, shot
docs/                                   human docs (Bulgarian; shown on the site under #/guide)
docs/agents/                            agent docs (this folder)
AGENTS.md, CLAUDE.md                    agent entry points
.github/workflows/deploy.yml            build + deploy to GitHub Pages on push to main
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
- `base/decks.ts` – `DeckKind` `'full' | '7-A' | '9-A'`, `DECK_RANKS`, `deckCards(kind)`, `shuffle(cards, random?)`.
- Table parts: `Backdrop` (background + optional `board` picture fit to size + texts), `Hand` (fan; `selectMode`, `setPlayable`, tap / drag to play, dim tints), `CardPile` (deck / discard, `shuffledDeck(kind)`), `CardTable`, `TrickArea` (slots per seat), `Talon`, `PlayerSeat` (avatar, timer ring, name with optional `assets.namePlate`, `assets.glow`, score, status), `Portrait` (framed picture, plate, glow, `say` bubbles, `setMark`), `TeamScore`, `ChipStack`, `Stepper`, `ScoreBoard`, `Picture`.
- UI: `ActionBar` (equal-width buttons; `showOnly`, `setEnabled`, `setLabel`; per-action `assets`, `font`, `fontSize`, `buttonHeight`), `Banner` (`show {title, subtitle?, tone?}`, `hide`; per-tone `assets`, `font`, `textColor`), `Modal`, `Toaster`, `ChatPanel`, `Lobby`, `ConnectionStatus`, `RadioGroup`, `VirtualKeyboard`.
- `index.ts` re-exports the element types games need (`CardData`, `cardCode`, `SUITS`, `RANKS`, `ButtonAssets`, `StateLook`, `SkinAsset`, `DeepPartial`, `PlayingCardAssets`, `FontKind`…), so `game` never imports `elements`.

## game (`src/game`) – knows components, rxjs, xstate

- `base/Game.ts` – `Game<Config, Commands, Output>`: `start()` (load pack → `build()` → `layout()` on every size → `run()`), `connect(bus)`, `destroy()`; subclasses implement `assetPack`, `build`, `layout(size)`, `run`, `teardown`; helpers `onCommand`, `notify`, `listen`.
- `base/GameFactory.ts` – `assetRoles` (required), `optionalAssetRoles`, `assetPack` request, `createComponents()`, `createLogic()`, `asset(role)` → `"<pack>/<role>"`, `cardFaces(deck)`, `pack` (`LoadedPack`), `hasSkin(skin, roles)`, `create(Type, settings)` via host.
- `base/GameLogic.ts` – wraps an XState actor: `start(input)` (also restarts), `stop()`, `send(event)`, `state$`, `on$(emittedType)` (subscribe before `start`), `can(event)`, `snapshot`.
- `base/GameHost.ts` – the contract core implements: `create`, `loadPack(request) → LoadedPack {pack, skin, roles}`, `loadedPack(pack)`, `scene {add, remove, size$}`; `AssetPackRequest {pack, roles, optional}`, `packAsset()`, `cardFaceRole(card)` → `card10H`.
- `skins/GoldSkin.ts` – `GOLD`, `GoldSkin.roles`, `backdrop()`, `button('dark'|'gold')`, `pictureButton(role, slice?, content?)`, `plate()`, `namePlate()`, `scorePlate()`, `banner()`, `dialog()`, `avatar('player'|'partner'|'left'|'right')`, colors `cream`, `darkBrown`, `glow`.
- Each game folder: `types.ts` (context, events, emitted, phases), `rules.ts` (pure card math), `moves.ts` (pure steps → `Step {context, events}`), `bot.ts`, `<Game>Logic.ts` (machine: `setup({types, delays, guards, actions})`, actions `enqueueActions(… commit(enqueue, step))`), `config.ts` (texts, rules, `assetPack`), `<Game>Factory.ts`, `<Game>Game.ts` (wiring; `FRAME` + `place()` in `layout`), `index.ts`.
  - `belot/` also `declarations.ts`, `scoring.ts`; seats `south/east/north/west`, counter-clockwise; exports renamed (`BelotSeat`, `BelotTeam`) to avoid clashes.
  - `santase/` – double-tap to play, talon / trump / close / exchange.
  - `blackjack/` – `rules.ts` hand values and payouts; `newShoe(decks)`.
- `index.ts` – exports base, skin and the three games.

## core (`src/core`) – knows everything

- `App.ts` – `App.start(options)` (showcase), `App.play({stageHost, game, pack})` (one game); builds `Stage`, `Injector`, services.
- `Stage.ts` – Pixi `Application` sized to its host element; sets `globalThis.__PIXI_APP__` (used by `tools/check` to find objects).
- `di/Injector.ts` – `value`, `singleton`, `transient`, `get`, `has`, `child()`, `create(Type, settings)` (injects context, connects `id` to `APP_BUS`), `dispose()`, `onCreate(hook)`; `di/tokens.ts` – `THEME`, `ASSETS`, `OVERLAY`, `SCREEN`, `APP_BUS`, `STAGE`, `NETWORK`, `SOUND`, `KEYBOARD`, `TOASTS`, `MODALS`.
- `game/catalog.ts` – `GAMES` (`id`, `name`, `tagline`, `description`, `rules`, `defaultPack`, `deck`, `folder`), `gameInfo(id)`. Pixi-free.
- `game/assetPacks.ts` – `ASSET_PACKS_URL`, `loadPackIndex()`, `loadPackManifest(id)` (cached; applies `RENAMED_PACKS`), types `AssetPackIndex {roles, packs, decks}`, `AssetPackManifest {id, name, description, skin, theme, assets, urls, extras}`, `packTheme()`, `describeRole()`, `faceOfRole()`, `deckFaces()`, `faceOrder()`. Pixi-free.
- `game/ContainerGameHost.ts` – `GameHost` implementation: own child injector (pack theme goes there), `loadPack` (Pixi `Assets.load`, SVG at resolution 2), `view` container, `resize(w, h)`, `dispose()`.
- `game/launch.ts` – `launchGame(id, injector, {pack})` → `{host, game, pack}`; `createGame()` switch; sounds per game output.
- `Sound.ts` (Web Audio synth: click, deal, flip, chip, win, lose, error, tick, notify), `UpdateChecker.ts` (polls `version.json`), `services/` (Keyboard, Toast, Modal), `net/` (`NetworkClient`, `WebSocketTransport`, `MockTransport`, `protocol.ts`, `mockGame.ts`), `showcase/` (`Showcase.ts`, `types.ts`, `stories/*.story.ts` + `stories/index.ts`).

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
