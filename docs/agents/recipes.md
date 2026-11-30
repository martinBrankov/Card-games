# Recipes (for agents)

Step-by-step for the tasks that come up. Paths are relative to the repo root. Every recipe ends with **Release** (bottom).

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
1. `src/game/<id>/`: `types.ts`, `rules.ts`, `moves.ts` (pure → `Step`), `bot.ts`, `<Game>Logic.ts`, `config.ts` (`assetPack: 'gold'`), `<Game>Factory.ts` (gold skin when `hasSkin(GOLD, GoldSkin.roles)`), `<Game>Game.ts` (FRAME layout), `index.ts`; export from `src/game/index.ts` (rename clashing type names).
2. `src/core/game/catalog.ts` entry (texts in Bulgarian, `defaultPack`, `deck`), `createGame()` case and sounds in `src/core/game/launch.ts`.
3. Simulation `tools/check/logic/<id>.sim.ts` (scripted scenarios + many bot games; print `✓`/`✗`, exit 1 on failure; extend `components-stub.ts` if the logic imports more from components).
4. Add `play.html?game=<id>` to `tools/check/smoke.py`.
5. Docs: `docs/games.md` (rules + files), `docs/agents/status.md`.

## Add a skin

1. New pack folder with `"skin": "<name>"`, `"theme"`, and the same roles as `GoldSkin.roles` (or a new set).
2. `src/game/skins/<Name>Skin.ts` with the same methods as `GoldSkin`; factories choose it with `hasSkin('<name>', <Name>Skin.roles)` (keep the skin roles optional in games that also have a plain look).
3. `index.json` → `packs`; docs `docs/assets-and-skins.md`.

## Change the docs site

- Views in `src/docs/views/`, routes in `src/docs/router.ts`, tabs in `index.html`. Only Pixi-free imports (`core/game/catalog.ts`, `core/game/assetPacks.ts`, the two virtual modules).
- The guide renders `docs/*.md` (top level only; `docs/agents/` is not on the site). Order comes from the links in `docs/README.md`. Markdown subset: headings, paragraphs, lists, tables (`\|` for a pipe in a cell), fenced code (`ts` is highlighted), `code`, **bold**, links.
- New route → add it to `tools/check/smoke.py`.

## Release

```bash
tools/check/all.sh                                    # must be green
git add -A && git commit -m "<summary>" -m "<bullets>" # plus the attribution lines the session gives you
git push origin main
sleep 60; gh run list -R martinBrankov/Card-games -L 1  # wait for "completed success"
git log --oneline -1                                   # short sha for the link
```

Reply to Martin (Bulgarian, short): what changed in his words, anything he should decide, then the link, e.g.
`https://martinbrankov.github.io/Card-games/play.html?game=belot&v=<sha>`. Add a line to the Log in `docs/agents/status.md` (in the same commit when possible).
