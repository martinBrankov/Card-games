# Project status (for agents)

Keep this file current: at the end of every session add a line to the **Log**, and move items between **Known issues** and **Done** as they change. Newest entries go first.

## Where things stand (2026-11-30)

| area | state |
|---|---|
| Elements | 19 elements (button, label, input, slider, toggle, dropdown, tabs, avatar, playing card, chip, turn timer…), all with showcase stories |
| Components | 22 components (hand, card pile, trick area, talon, player seat, portrait, team score, banner, backdrop, action bar, modal, chat, lobby…) |
| Games | **Belot** (4 players, you + bot partner vs 2 bots, full bidding / declarations / scoring to 151), **Santase** (66 vs bot, match to 11), **Blackjack** (vs dealer, 3:2, double) – all playable at `play.html?game=<id>` |
| Skin | `gold` pack = gold skin (GPT design): default for all three games; Santase and Blackjack also keep a plain look with the other packs |
| Cards | 52 gold card faces (2–A) as files; games load only their deck (`full`, `7-A`, `9-A`) |
| Docs site | `index.html`: architecture diagrams, package → class → code explorer (generated from `src/`), games, every asset file, guide (`docs/*.md`) |
| Network | `NetworkClient` + mock server (chat, lobby, rooms) used only in the showcase; no real backend yet |
| Checks | `tools/check` (no npm): boundaries, typecheck, logic simulations, bundle, browser smoke test, screenshots |
| Deploy | GitHub Actions → GitHub Pages on every push to `main` |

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

## Known issues and limits

- Belot works only with the `gold` pack (it requires the skin's roles); the docs games page still offers other packs for it, which fail to load.
- Santase in the gold skin: the bot's hand and the tricks piles sit on the table's wooden rim (layout frame is 400 × 680, the board picture is fit separately). Offered to Martin to move them inwards; not decided.
- Gold court cards: J of all four suits are the same figure recoloured; Q and K of the missing suits reuse Q♣ / Q♦ / K♣ / K♥ recoloured. Real distinct figures need new GPT pictures.
- Plain packs (`green-classic`, `blue-night`, `burgundy-gold`) have no card faces (cards are drawn) and no skin.
- Drawn, not pictures: Belot speech bubbles, the dealer mark „Р“, the turn glow, empty-pile placeholders.
- Blackjack: one deck, no split / insurance / surrender.
- No real backend: the WebSocket protocol exists (`core/net/protocol.ts`), only the mock server answers; games are single-player against bots.
- No unit-test framework; logic is covered by the simulations in `tools/check/logic`, UI by the smoke test and screenshots.

## Ideas Martin may ask for next

- Move Santase's top row inside the board; more distinct court figures; pictures for bubbles / dealer mark.
- More skins (another full design) using the same `skin` + `theme` mechanism.
- Multiplayer over the WebSocket protocol (rooms / lobby already exist as components).

## Log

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
