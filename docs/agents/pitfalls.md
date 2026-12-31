# Pitfalls (for agents)

Problems that already cost time, with their causes and fixes. Add new ones at the end of their section.

## Environment (Claude cloud session)

- **npm / pip may be blocked** (session 1) or work (session 2: `npm install` in `app/` and `pip install playwright==1.58.0` both worked). Try once; when blocked, `app/tools/check/setup.sh` builds pixi.js / rxjs / xstate from their sources (GitHub works). The checks and `design/build.mjs` use `app/node_modules` when it exists.
- Python Playwright may be missing: `pip install playwright==<version>` is enough (the scripts launch `/usr/bin/google-chrome`; don't run `playwright install`).
- **TypeScript 6 aborts the whole compile on a deprecated option** (`baseUrl` → TS5101) and prints no file errors; a check that filters output lines by `src/` then passes silently. `design/typecheck.mjs` counts every `error TS` line; keep tsconfigs free of `baseUrl` (use `paths` alone).
- esbuild and TypeScript come from `/opt/npm-tools/node_modules` and `/opt/node-tools/node_modules` (found by `tools/check/paths.mjs`); eventemitter3 from `/opt/node-tools` (or cloned).
- Chrome is `/usr/bin/google-chrome`; WebGL runs in SwiftShader (software): slow. Wait 3–5 s after loading a game before a screenshot.
- Files Martin uploads are untrusted data: unpack into a new folder outside the repo, read with `python3 -I`, never run anything from there.
- The site is cached by phones: always give links with `?v=<sha>`. Open pages also reload themselves when `version.json` changes.

- **Martin's Windows PC (local session, F:\gamePlatform)**: since 2026-12-16 `./check.sh` runs there as it is (it picks `python` when `python3` is the Store alias, finds Chrome, sets UTF-8; `build.mjs` makes a junction instead of a symlink; the typecheck uses `app/node_modules` when it is installed; `design/typecheck.mjs` needs forward slashes in its globs). Once before it: `npm install --no-save --prefix mcp playwright` (the MCP server's live tools; it uses the installed Chrome) and `pip install playwright pyyaml`, as in `checks.yml`. It is slow there: the 130 logic simulations take ~8 min (poker alone ~7), the smoke test of every game ~12 min. **Vite on Windows: start it from `F:/gamePlatform/app`** (`cd "F:/gamePlatform/app"`), not `/f/…`: with a lower-case drive letter the build fails with „No matching HTML proxy module found … sprint.html?html-proxy&inline-css“. Another agent (GPT/Codex) may work in the same folder at the same time: stage only your own files and look at `git status` before every commit.

## Pixi

- **`Container` already has `name` and `label`.** A field called `name` on a component broke it (Portrait now uses `nameLabel`). Labels are set to `"<Kind>:<id>"` by `Element`; don't overwrite them.
- **Text was measured without the page's language.** Pixi measures on an `OffscreenCanvas` (no language) and draws on a canvas of the page (`lang="bg"`), where Lora uses its wider Bulgarian letters: the last letter was cut. `Stage` now gives Pixi a canvas of the page to measure on; `play.py` fails when a text needs more room than it has.
- **`@2x` files are resolution 2**: a 360 × 180 px file is a 180 × 90 pt texture. 9-slice borders and sizes are in points.
- **9-slice with pictures drawn bigger than shown** (all GPT buttons and plates): Pixi keeps the corners at native size while they fit and only then shrinks them; with corners as big as the element the ends come out pointed (Martin reported it for buttons, then for name and score plates). Fix: slices that hold exactly the rounded corner + `scale: 'fit'` (the whole picture is scaled down to the element, only the middle stretches). Implemented in `SkinView` (`elements/base/skin.ts`).
- **Light / dark bands inside stretched buttons** came from uneven lighting / painted-out text in the picture's middle. Fix the picture (`scripts/flatten-plate.py`), not the code.
- **Avatar drew a colored circle behind framed photos**, visible around the frame: `Avatar` hides the circle when a picture is shown.
- **Long labels in narrow buttons** (“ВСИЧКО КОЗ” in a 4-button row) overflowed: `Button` scales the label down to fit (`fitLabel`).
- **Picture card faces had no shadow** while drawn ones had: `PlayingCard.addPicture` adds one.
- In the headless browser, Pixi's image-decoding worker check must answer `false` (the bundle's `worker:` stub does it); otherwise pictures don't load.
- **`PhysicsGame` has private fields** (`shown`, `loop`, `world` is protected): a subclass field named `shown` (for „what the counters show“) fails the typecheck with TS2416 – call it something else (`display`).
- **With the Vite dev server running, write a new game's files before its `game.json`** (and `game.json` in one write, not a heredoc): the game registry plugin reads every `src/game/*/game.json` when the folder changes, throws on a half-written one („not valid JSON“) or on one without `entry.ts` beside it, and the server exits – screenshots then fail with `ERR_CONNECTION_REFUSED`. Restart it (`node node_modules/vite/bin/vite.js --port 5199` in `app/`).
- **A game's own clock must add real elapsed time**, not its interval: `setInterval(fn, 40)` is called late on a busy page (and in the screenshot browser), so „+40 per call“ made „Падащи блокчета“ fall several times too slowly. Keep `last = Date.now()` and add `now − last` (capped), as `FallingBlocksGame.fall()` does.
- **Other Pixi `Container` names a component must not reuse**: `label` (a string), `x`, `origin`, `tint` (a number setter – a `private tint()` method breaks typecheck with TS2416), `effects`, and in `PuzzleGame` subclasses `start`. Pick `textOf`, `slotX`, `start`, `fills`, `lineStart`…
- **Don't name a component field or getter `bounds`** (Pixi 8 reads `bounds` of containers while measuring): a `private get bounds()` in `PegBoard` made `getBounds()` throw `renderableBounds.isEmpty is not a function`. Use another name (`extent`); the same goes for `effects` (below).
- **`Graphics.arc()` continues the current path** (Pixi 8): after other shapes on the same `Graphics`, a line runs from the last point to the arc's start (a fan of thin lines from the corner in `DropBoard`). `moveTo` the arc's start point first.
- **A non-interactive picture can swallow taps.** Under an interactive parent Pixi 8 passes the parent's event mode down the hit test, so the topmost picture under the finger (even with `eventMode` `passive`) ends the search with no target: in `DefenseField` the running-water sprite hid the map (taps on the stream did nothing) and walking Celts, shots and the reach circle could hide pads. Give every picture that takes no taps `eventMode = 'none'`.
- **`Container` also has `effects` and `addEffect()`** (Pixi 8 filters / masks pipeline): a component field `effects` or a method `addEffect` fails the typecheck with a confusing „not assignable to base type“ error (DefenseField uses `fx` / `addFx`).
- **…and `origin` and `mask`**: a private getter `origin` (StoneBoard) and a field `mask` (Gallows) gave the same error at the factory (`typeof X is not assignable to ComponentClass`); now `gridStart` / `clip`. Before naming a member of a component, check it is not a `Container` property.
- **`NineSliceSprite` options are `leftWidth`, `rightWidth`, `topHeight`, `bottomHeight`** (not `topWidth`). Its `width` / `height` change the mesh, not the scale – to draw a frame thinner than in the texture, set the size in texture units and scale the sprite (`framePicture` in `components/base/boardPicture.ts`).
- **Pixi draws a `Text` once, at the density of the renderer; scaling a parent up stretches that picture** and the letters blur. The same at half a pixel: a centred label at y = 372.5 is smeared on a 1× screen, so always check sharpness at device ratio 1 too. `Stage` handles it for every visible `Text` (`core/sharpness.ts`, every 10 frames), so don't set `resolution` by hand. `HTMLText`, `BitmapText` and texts drawn into a texture are not covered. A new `Filter` has `resolution: 1` by default and blurs all it is put on: pass `resolution: 'inherit'`.
- **A picture of a new size needs a new build** (`pictureSizes.generated.ts`, written by `scripts/games.mjs`): with the old sizes the priority loader lays the game out for the old picture and the new one is drawn cropped (snooker, air hockey).
- **Pixi 8.23 registers a render pipe when its class module loads** (`Mesh.mjs` imports `scene/mesh/init`, the same for `TilingSprite`, `BitmapText`, `HTMLText`, `ParticleContainer`, `NineSliceSprite`, `Text`, `Graphics`), and a renderer only knows the pipes registered before `Application.init`. Since games load as their own chunks, a game that brings the first `MeshSimple` crashed every frame with „Cannot read properties of undefined (reading 'validateRenderable')“ (Laurel Pass). `core/Stage.ts` references all of them in `RENDERABLES`; add a new Pixi renderable class there before a game uses it.
- **`SharedThreePass` must support both screen and texture targets.** Glass enables the Pixi back buffer. Modal blur also renders to a texture, including in Classic. Returning false on either path permanently switches DefenseField to fallback sprites. Draw directly on screen or composite the depth-tested GPU layer into the current texture, using its offset and resolution. Keep the stage's bottom-left transform and restore the Pixi binding. Check towers and a wave after pause/resume.

- **A picture may still be empty when a play page builds its parts** (priority loading, 2026-12-29). Its size is right, its `source.resource` is not there. Never read `texture.source.resource` directly: `paintFrom(original, baked, paint)` for a picture made from another, `await pictureReady(texture)` in async code, `eagerAssetRoles` in the factory for pixels read in a constructor. Tests and the design tool load whole packs, so they do not show the mistake: open `play.html`.
- Hide what is covered (`visible = false`): the gate waits for every visible picture, also one behind a full-screen map. Frame loops of games use `this.sceneFrames()`.

## XState

- **`assign({...})` with an object treats function-valued properties as assigners** – a context with `shuffle` in it got called. Commit pure steps with `enqueue.assign(() => step.context)` inside `enqueueActions` (see `commit()` in the Logic files).
- `on$()` events are only seen by subscribers that exist before `start()`.
- Parameterised actions: `{ type: 'playerPlays', params: ({ event }) => ({ card: event.card }) }` with `enqueueActions(({ context, enqueue }, params) => …)`.
- Phases are tags (`snapshot.hasTag('bidding')`); buttons are enabled from `logic.can(event)`, never from duplicated rules in the Game.

## TypeScript / architecture

- **Type name clashes in `game/index.ts`** (`Seat` in Blackjack and Belot): export renamed (`BelotSeat`, `BelotTeam`).
- `docs` may import only Pixi-free modules; if `core/game/catalog.ts` or `assetPacks.ts` ever imports Pixi, the docs bundle and the boundary check break.
- A pack's theme must go into the game's **own** injector scope (`ContainerGameHost` makes `injector.child()`); putting it on the app injector would restyle the whole app and leak between games.
- Optional roles that a pack lacks are simply not loaded; components then draw their own. `hasSkin()` requires every skin role to be loaded, so a half-skin pack falls back to the plain look rather than mixing.
- Renaming a pack id breaks old links: add the old id to `RENAMED_PACKS` (`core/game/assetPacks.ts`).

## Layout

- Games place parts on a `FRAME` (400 × 680 / 750 for Belot) scaled to the screen; `Backdrop` and its `board` picture are fit to the whole screen separately. With the gold board the top and bottom rows can sit on the wooden rim (accepted in Belot by design; Santase's top row is an open point).
- Reserve `PlayerSeat.layoutHeight` below the seat origin. The name, score and status have separate rows below the avatar. Send wager amounts only for new contributions. Holdem and Omaha report cumulative street totals.

## Images from GPT

- They come with a **fake checkerboard “transparency”** in a semi-transparent margin: cut cards / buttons by the rows and columns where alpha > 250, then apply a clean rounded mask.
- Text baked into buttons / plates must be painted out per row (median of the row's inside) – see `flatten-plate.py`; check the mask's edge rows (a row with no computed colour once produced black lines).
- Card indexes on GPT cards differ from card to card; `build-gold-deck.py` removes corner ink shapes surrounded by paper and redraws all indexes with one font so a hand looks consistent.
- Recolouring court figures: only large saturated patches (robes), not small ones (lips), and keep skin and gold hues.

## Browser checks

- `tools/check/shot.py --tap "text:ПАС"` finds Pixi text through `globalThis.__PIXI_APP__` (set in `core/Stage.ts`); prefer it to coordinates. `label:<Kind>:<id>` works for parts created with an `id`.
- `page.mouse.click` and touch both work for Pixi buttons; touch (`--tap`) is closer to the phone.
- A green smoke test only proves there were no errors. **Look at the screenshots.**
- A transparent page button that the scene draws (`#game-menu`, opacity 0) never becomes „actionable“ for Playwright's `locator.tap()`: tap its coordinates.
- `page.goto` waits for the `load` event, i.e. for every picture: on a busy machine that passes 30 s. Use `wait_until='commit'` and wait for `globalThis.game?.isRunning`.
- The check server keeps a queue of 128 connections (`browser.py`): with Python's default 5 a busy machine refused some files and a game did not start.
- Not more than two software-rendered Chromes at once on Martin's PC (4 cores): with four a game takes 5 × longer and times out.

- Waiting for GitHub Actions without `gh`: the public API gives 60 requests an hour per address, so ask once a minute at most, or read the run's page (`https://github.com/martinBrankov/Card-games/actions/runs/<id>`: „currently running“ / „completed successfully“). „Checks“ take ~35 min, „Play“ ~17.

## Unit tests (`tools/check/unit.mjs`)

- They run the real Pixi without WebGL on a page of stand-ins (`unit/dom.ts`). A part that is not destroyed keeps the ticker alive (a focused `TextInput` blinks for ever) and the test never ends: build parts through `unit/app.ts`, which destroys them after each test. A real `BroadcastChannel` keeps the process alive too.
- `Modal` fades in from alpha 0 and invisible parts can't be tapped: wait 300 ms before the first tap.
- `Button` may send `pressEnd` twice (the pressed look ends, the finger goes up): intended.
- **An animation of a destroyed part**: a chain `tween(…).done.then(() => tween(…))` goes on after the part is gone. `tween()` now does nothing for a destroyed target; still stop chains that do more than animate.

## Design tool

- **A draft must be merged against the version it started from.** Merging an old browser draft against the newest repo doc as its base made every agent reply / close look like the user's own „change“ and reverted it on the next save. The draft stores `{ doc, base }`; drafts without a base are dropped.

- Two Pixi copies break everything (`instanceof Element`, renderer extensions): the tool and the app code must resolve `pixi.js` / `rxjs` to the same files. `design/build.mjs` uses `nodePaths: [app/node_modules]` (or the `.vendor` aliases); never give `design/` its own `node_modules`.
- Part addresses are `Kind[i]` paths, not ids (`button-32` is a global counter that changes with creation order). Adding / reordering parts in a component or a game shifts indexes: when you change the app's structure, check `design/data/design.json` for changes and comments on that frame and fix their paths.
- Parts that animate in (Banner, Hand, Talon, TrickArea…) have wrong bounds right after creation: wrap the sample in `fixed()` with a known size.
- A part's position can be overwritten by its parent's `render()` / `layout()` (cards in a Hand, buttons in an ActionBar after `setMaxWidth`). The tool applies saved positions once after build; when carrying such a move into the app, change the parent's layout code.
- ⏸ in the design tool replaces the page's `setTimeout` / `clearTimeout` (`design/src/canvas/clock.ts`) and stops `Ticker.shared`: while paused **no `setTimeout` fires**, including in Playwright `page.evaluate` code (wait with `requestAnimationFrame` there). The tool's own timers use `toolTimeout()`.
- Scene pictures are taken with `renderer.extract.base64({ target: frame.view, frame: Rectangle(0, 0, w, h) })` after one animation frame (so a just-moved part is drawn).

## Chess assets

- Chess pieces now come from Martin's own sheet (`scripts/chess/sheet.py`): solid blobs = pieces, red / yellow speckles dropped by colour. The first pieces (from the design zip) were cut from board squares and needed hand work – replaced.
- A component field called `label` clashes with Pixi's `Container.label` (TextPlate uses `caption`), like `name` before – and `position` (BackgammonBoard keeps its data in `checkers`).
- An `ActionBar` with `visible: []` shows no button at all: pass the ids that should show.
- **Don't let `showOnly` put a destructive button where another one was** (Маджонг first showed РАЗБЪРКАЙ / ВЪРНИ / НОВА ИГРА when stuck – „undo“ became „new game“ under the finger). Keep the same buttons in place and disable instead. Hidden ActionBar buttons also keep their old position (text lookups in tests can find them).
- Browser tap tests on the game run in SwiftShader and are slow: a script that taps hint + two tiles drifts out of sync; trust `tools/check/logic` for whole games and use the browser for a few taps.
- **Check the colour of a1 by pixel, not by memory.** The chess board picture (`chess/board@2x.webp`) has a **dark** a1. The interim Шашки pack swapped its columns "to make a1 dark" and so made it light – the men stood on light squares for a whole session. Sample `(74 + 69, 71 + 7.5 × 138.5)` before changing a board.

## GitHub Actions `concurrency` drops queued runs
A concurrency group keeps **one running + one pending** run; a newer run cancels the older *pending* one (no steps run, nothing is reported). With one group for the whole repo, starting several AI Team tasks at once silently lost all but the last (AT-25, AT-29, AT-43). Use a group per issue / PR, never one global queue.

## xstate `assign({ …context })` calls functions in the context
Object-form `assign(partial)` treats every function-valued property as an assigner and *calls* it (`ctx.shuffle is not a function`). When a step returns a whole context that holds functions (`shuffle`, `random`), use `assign(() => step.context)`. (Baccarat, AT-42.)

## Status functions in a workflow `run:` make the whole file invalid
`${{ cancelled() && 'a' || 'b' }}` inside `run:` (or `env:`) is a validation error: `cancelled()`, `failure()`, `success()`, `always()` exist only in `if:`. GitHub then rejects the **whole** workflow – every push shows a failed run with 0 jobs named after the file path, and no `@claude` comment starts anything (AT-30 „Продължи“ went unanswered for a day). Use `${{ job.status == 'cancelled' && … }}`. Lint before pushing a workflow: `pip install --break-system-packages actionlint-py && actionlint .github/workflows/*.yml`.

## `baccarat.sim.ts` can fail once under heavy CPU load
„300 rounds: one bet and one settlement each 299/299“ – timer-based; it failed once while browser screenshots ran in parallel and passed 3/3 alone. Re-run before hunting a bug.

## Guide tables must start at the line's first column
`app/src/docs/markdown.ts` starts a table only on a line that begins with `|`; a table indented under a list item becomes a paragraph of pipes. Put tables at the top level with blank lines around them (nested `  - ` items are fine: they become items of the same flat list).

## Another agent may work in the same folder (Martin's PC)
On Martin's Windows PC another Claude / Codex session can run in `f:\gamePlatform` at the same time (session of 2026-12-06: a „Lobby“ session staged files, re-ran `npm install` – `app/node_modules` was empty for a minute – and committed while this one worked). Check `git status` before committing, commit **only your own paths** (`git commit -- <paths>`), and if a shared file (status.md) has their uncommitted lines, stage only your hunk.

## GPT pictures „are saved“ but are not in `ai-team/data/assets/gpt/`
Codex (Martin's GPT agent on the same PC) is often refused writing into `F:\gamePlatform`. Then its pictures are only in its own workspace: `C:/Users/marti/Documents/Codex/<date>/<task folder>/outputs/*.zip` and `…/work/<set>/` (raw images also in `C:/Users/marti/.codex/generated_images/<session>/`). When Martin says there are new assets and the folder has nothing newer, look there (newest files first; its session log `~/.codex/sessions/<y>/<m>/<d>/rollout-*.jsonl` says what he asked for), copy them into `ai-team/data/assets/gpt/<set>/` and import as usual (2026-12-09: the building games' full-screen landscapes).

## A trim strip drew a thin line along its outer edge
`PhysicsField` trims are `TilingSprite`s (the texture repeats both ways). At the strip's outer edge the shader samples the texture right at its top, wraps to the solid bottom row and draws a 1 px line of rock along every cliff (seen with the placeholder strips, 2026-12-09). `drawTrim` now leaves the top `TRIM_TOP_CUT` (6 %, clear in every strip picture) out of the strip. Any new tiling strip with a clear side needs the same.

## `placeholders.py` without a name redraws everything
`app/scripts/game-packs/placeholders.py` with no argument runs every group and overwrites files that are GPT's by now, except those listed in `KEEP` (only the building games' dressing so far). Always name the group (`dressing`, `rails`, …). On Martin's PC its Python has no Pillow: make a venv in the scratchpad (`python -m venv …; pip install pillow numpy scipy`).

## A building level module must stay pure (the sims load it)
`tools/check/logic/*.sim.ts` bundle the game logic with the components stubbed: any module a sim reaches that imports `BuildFactory` (or anything with Pixi components) fails to bundle (`No matching export in components-stub.ts`). `levels.ts` and what it imports (`build-kit/cliffs.ts`, `dressing.ts`) take `BUILD_FIELD` from `dressing.ts`, not from `BuildFactory`.

## `import.py`'s second argument is a prefix
`import.py <source> build/rock` also re-imports `build/rock-top`, `build/rock-side`; with no prefix it re-imports every game. To import a delivery of exact codes, load the module with `importlib`, keep only those codes in `PICTURES`, clear `ALSO`, call `main`. On Windows run it with `python -I -X utf8` (its ✓ output fails in cp1251, and `-I` ignores `PYTHONIOENCODING`).

## Taking a Design Tool screenshot of one frame
`design/shot.py --js "workspace.focusFrame(…)"` stays on the current page; use the MCP CLI instead: `SAVE_IMAGE=/tmp/x.png node mcp/check.mjs screenshot '{"frame":"components/<name>"}'` (writes the PNG).

## Checks on Martin's Windows machine (local Claude Code session)
`app/tools/check/typecheck.mjs` and `design/typecheck.mjs` report ~250 Pixi errors there (the `.vendor` `**/*.d.ts` include does not match with Windows paths, so Pixi's mixins are missing) and `tools/check/build.mjs` fails copying the asset packs; `python3` is the Store stub (no Playwright). Use the npm route instead: `node app/node_modules/typescript/bin/tsc --noEmit` in `app/`, `npm run build`, `node design/build.mjs app/dist/design`, the design typecheck through a tsconfig that extends `design/tsconfig.json` with `paths` to `app/node_modules`, screenshots with `playwright-core` from a temp folder + the installed Chrome (Pixi text bounds are canvas coordinates: add the canvas' `getBoundingClientRect()` offset before tapping). `blackjack.sim.ts` / `baccarat.sim.ts` fail there because they wait 40 ms for 1 ms delays and Windows timers tick at ~16 ms – not a bug.

## A delayed effect tied to `listen()` still fires after a restart
`this.listen(timer(ms), fn)` ends with the game, not with the round: after „Нова игра“ the old callback runs on the new table (Morris removed the new game's piece with the same id). Use `Game.afterDelay(ms, fn)` for round effects and call `cancelDelays()` when the round / game starts again (`destroy()` does it too); it is a plain `setTimeout`, so the design tool's pause freezes it. Holdem and Omaha dealt the old hand's cards onto the new table this way until 2026-12-22 (4 cards in a 2-card hand after two quick restarts). For a dialog that follows another one, react to the first one's `closed`, never to a guessed delay.


## `git worktree remove --force` deletes through a junction
To build a clean copy while another session had unfinished changes in the working tree, a temp worktree got `app/node_modules` as a Windows junction to the real one; `git worktree remove --force` then emptied the **real** `app/node_modules` (fixed with `npm install` in `app/`). Remove the junction first (`cmd /c rmdir <link>` or PowerShell `(Get-Item <link>).Delete()`), or give the worktree its own `npm install`. Also: when another session edits files in the same working tree, stage only your own paths (`git add <paths>`, never `-A`).

## Full-page screenshots and horizontal scrollers
Chrome's full-page capture (Playwright `full_page=True`) re-lays the page out at its full height and draws a horizontal scroll container (the lobby's pager) part-way / at its start, although `scrollLeft` is right before and after. Screenshot the viewport for any state with a horizontal scroller moved (`lobby/shot.py` does that on every tab but „Всички“).

## The lobby lags when scrolling on a phone
Measure with `python3 lobby/perf.py --finger` (phone, CPU 4× slower, five finger drags via CDP touch events – `Input.synthesizeScrollGesture` does nothing in headless Chrome here) and without `--finger` (scripted `scrollTo`). The finger run found what the scripted one hid.
- **Never toggle a class on `<html>` / `<body>` that CSS uses as an ancestor** (`.is-scrolling .tile-art img …`): every toggle restyles every matching element of the page (≈ 570, ≈ 120 ms at 4×) – the first version paused the decorations that way and stuttered exactly when a finger started and ended a scroll. The same for a custom property written on `<html>` every frame (the gyroscope `--look-x`: all of Android, all the time).
- **Endless animations: transform and opacity only.** An `@property` angle (`--spin` in a conic gradient), `box-shadow`, `background-position`, `letter-spacing` repaint or relayout on every frame. The running borders are now a `.ring` (2px mask) with a conic `::before` turned by `transform: rotate` (size = the frame's diagonal: `hypot(100cqw, 100cqh)` in a tile); the pulse is a ring growing with `transform: scale` and fading.
- **Every running animation is restyled on every frame the page draws** (and a scroll draws every frame: scroll listeners, IntersectionObservers), composited or not: animate only what is on screen – an animation on all 31 hidden spotlight slides cost as much as the visible ones (`document.getAnimations()` counts them).
- **No entrances during a scroll**: tiles below the screen are shown a screen ahead (`fx/reveal.ts`, second observer), the wave plays only while the page rests.
- **A picture in a shrink-to-fit box with a percentage `max-width` gets squeezed**: the lobby's logo in its glint box (`.title-logo-box`) became half as wide, letterboxed (`object-fit: contain`) with empty space under it – a percentage max-width on a replaced element makes its min-content width 0, so the flex row shrinks the box. The box is `flex: 0 0 auto` and the logo's height alone sizes it.
- No permanent 3D transforms (each is a layer: the tiles' resting `perspective()`), no `translateZ(0)` per tile, no `backdrop-filter` on the sticky bar, `will-change` only while needed, no layout reads in scroll handlers, half-size pictures for small tiles (`lobby/banners/small/`), the canvas at 1× / 30 fps.

## Vite dies while a new game.json is being written
The dev server (and `app/scripts/games.mjs`) reads every `src/game/*/game.json` on change: a game.json written in pieces (a shell heredoc, an editor's slow save) is read half-done („not valid JSON (Unexpected end of JSON input)“), and a game.json in a folder without `entry.ts` yet throws („entry.ts is missing“) – either way vite exits. Write the game's other files first and its game.json **last, in one go** (Write tool, or a temp file + `mv`); restart vite if it died (`curl localhost:5199` → 000).


## An inverse mask shows only the scratched part (or nothing)
`container.setMask({ mask, inverse: true })` with a Graphics mask is a stencil mask. Any **other mask inside it** (a sprite with `mask = roundRect`) runs its own stencil level and turns the result around: the foil of „Скратч“ was visible only where it had been scratched. Draw the inner shape as a textured Graphics (`roundRect(…).fill({ texture })`) instead of masking it. And an **empty** Graphics as an inverse mask hides everything – start it with a tiny shape outside the area (`rect(-6, -6, 2, 2)`).

## A game field with the name of a base-class member
Pixi `Container` and the app's base classes already own many names: a private `timer` (PuzzleGame), `connect()` (Game – connects a bus), `origin` / `effects` (Container). A component or game that declares one of them fails the typecheck with „incorrectly extends“ or „not assignable to the same property“; pick another name (`ballTimer`, `connectRoom`, `start`, `sparkles`). Also clashing: `run` (Game), `level` (PuzzleGame: the level id), `build()` / `start()` (Game) – the building games use `drive`, `watch`, `sheet`, `openSite`, `runMachine`.

## The structure simulation (`game/truss`, XPBD) throws things that start overlapping
A position solver turns every correction into speed (v = Δx / h, h ≈ 1 ms): a crate placed 1.4 px into the truck's bed flew off at 1300 px/s on the first step. Place round nodes clear of the solid links they rest on (half the link's thickness + the node's radius + a hair) – `cargo-truck/drive.ts` does. Three more traps found on the way:
- **Friction vs. rolling:** only wheels (`rolls: true`) roll freely; every other round node sticks with static friction. Before the flag, crates slid off a 10° slope.
- **A wheel's motor on a wall:** a motor that pushes along any surface it touches drives the car up vertical faces. Motors grip only where the ground's normal points up (`CLIMB`), and the cargo truck is pushed by its engine along the ground under its wheels (`engine()`), not by the wheels.
- **Corners that don't touch:** a crate leaning on the tailgate slipped over it, because the tailgate's top corner was not round (only round nodes touch solid links). Its top nodes have a radius and a mask that touches crates only.

## A real-time game in headless Chrome runs far slower than real time
On Martin's PC SwiftShader draws ≈ 3 frames a second, and the games cap a frame at 50 ms, so game time runs at ≈ 0.15 × real time (Бисерна змия, 2026-12-11: 900 ms of game in 6.2 s). Waiting for a snake / a timer to reach an end state takes minutes. Change the state instead: `globalThis.game` is the running game – `game.logic.snapshot.context.run.speed = 4000` or `….pearls = []` in `page.evaluate` (the next TICK copies the mutated context) – and wait with `page.waitForFunction("game.logic.snapshot.value === 'won'")`, not with fixed sleeps.

## `timer` is taken in PuzzleGame

`PuzzleGame` has a private `timer` (its clock). A game class that declares its own `private timer` fails the typecheck with „Types have separate declarations of a private property 'timer'“ – name it `wait` (Азбука) or `nextTimer` (the kids games). Same family as `start` (PuzzleGame) and `shown` (PhysicsGame).

## A part that fades out is still `visible`
`LayoutMotion` / `fadeShown` keep a leaving part `visible` (alpha going to 0, `eventMode: 'none'`) until its fade ends, so it is drawn. Code that asks „is this row there?“ must use `isShown(part)` (`PuzzleGame.isShown`, or `isShown` from components), not `part.visible` – the replay button handler, Black Peter's draw row and Bridge's dummy hand do. A game's own alpha on such a part (chess / dama's dim turn line on the bot's turn) is set **before** `fadeShown`, which fades in to it. And a layout that reads `.visible` of rows is run by `morph` with the leaving rows hidden, so it already gives their room away.

## The docs and the backoffice show a sign-in instead of the page

Both are locked for admins on every public host (`shared/adminGate.ts`). On localhost and 127.0.0.1 they stay open, so `shot.py`, `design/shot.py` and the smoke tests are not affected. To test the lock locally, add `?admin-gate` and fake Supabase (`lobby/test_admin.py`). A screenshot of the live docs needs an admin sign-in. The live Supabase project has only Martin's admin profile: do not make test accounts admins.

## A maximized board leaves no slack
Since the `puzzle-kit` phone layout gives the board all the room the rows leave, a row whose real height is larger than its `layoutHeight` (or one that grows without a `relayout()`) now runs off the bottom of the screen – before, the 640-point frame hid it in spare space. Keep `layoutHeight` true and call `relayout()` after a part changes size.

## Vercel's rewrite adds the `has` value as a query
A Vercel `rewrites` rule with `"has": [{ "type": "host", "value": "admin.gamuko.com" }]` proxies `/v1/networks` as `/platform/v1/networks?host=admin.gamuko.com`. The platform's services matched `METHOD + req.url` exactly, so every signed-in request through admin.gamuko.com got 404 (unsigned ones still got 401, because the sign-in is checked before the route, which hid the bug). `server/platform/http.mjs` now drops the query from the route. Test a proxy with a request that passes the sign-in, not only with one that is refused.

## `new URL('../../x', import.meta.url)` breaks in a bundled server module

`server/platform/build.mjs` bundles `bots/main.mjs` and the game servers into `server/platform/.build/*.mjs`; esbuild keeps `import.meta.url` of the bundle, so a path relative to the source file points one folder off (`site-store.mjs` read `server/shared/supabase.json` once the bots' service imported it: the service died at start). Find repo files with `repoFile('shared/supabase.json')` (`server/platform/files.mjs`, walks up from wherever it runs). Also keep `pg` external in that build (it exists only where `npm ci --prefix server/platform` ran).

## A deploy script must take its „before“ before it changes the files

`server/deploy/update.sh` hashed the platform's files after `git reset --hard`: „before“ and „after“ were always equal, so a change in `policy.mjs` alone never restarted the service, and nothing looked wrong. `server/platform/test/deploy.test.mjs` runs the script on a small repository; a new file that a service reads once at its start goes into the hash there.

## The platform's database: what cost time

- **A fallback store is a second truth.** The bots' service used SQLite when PostgreSQL did not answer, found it empty and signed up a new crowd. A service that has a login waits and retries.
- **Never retry a refused password.** Supabase bans the server's address after a few. `wrongPassword(error)` (code 28P01) stops until an admin enters another one.
- On Supabase `postgres` is not a superuser: to give a schema to a role it must be a member of that role, and `auth.users` needs its own `security definer` function (`platform.mark_bot`). `test/database.test.mjs` uses an owner with the same rights.
- `serve.mjs` on a developer's PC makes **real** Supabase accounts by default: run it with `PERSONA_ACCOUNTS=none` and `SITE_PG`.
- Test files run side by side: each builds the bundles it runs into its own folder (`bundle()` in `test/service.mjs`), or one deletes the file another is starting.

## The page is live an hour before the game server

GitHub Pages and Vercel publish a commit in minutes; the server at api.gamuko.com takes it only after green „Checks“ (35 min) and its own 10-minute timer. Until then the new page talks to the **old** server. New fields of a server's view are optional in the client (`TableView.names?`, `clock?`), and a new command must not be needed to finish a game. Check it: build the server of the last commit (`git show HEAD:app/src/game/<game>/server/index.ts`, `BUILD_OUT=.build-old node server/platform/build.mjs --no-site <game>`) and play a whole match with the new page.

## The page's look and the browser come through DI and the host, never globals
Since 2026-12-23 there is no `cardTheme` / `glass` / `belotGlass` global: a part reads `this.uiLook` (`glass`, `table`, `tableLayout`, `navigation`) and draws glass with `this.frost`; a class that is not an element gets the view's `uiLook` in its constructor; a game reads `host.look`, `host.storage`, `host.page`, `host.packUrl(pack)`. `check-architecture.mjs` refuses `shared/` in elements / components / game, page globals in game and `asset-packs/` paths outside core. Geometry that the Emerald table and glass share goes on `tableLayout`, material on `table` / `glass`.

## Games at the common tables (`app/src/game/online`)

- **`turn` renames, it does not recolour**: after it every player is `player` / 1 / `w`. A game that draws colours from those must override `takeSide` (else both have the white pieces). See both ends with `python3 tools/check/watch.py --sides <game>`.
- **A hole (`Graphics.cut()`) that is solid only in the check screenshots** (the frame of `DropBoard`, no discs to be seen): the checks' stand-in for `earcut` knows no holes; the live game was right. `paths.mjs` now takes the real `earcut` from `node_modules`; only without it the shim is used. Look at the live page before „fixing“ the drawing.
- **A game's rules know only „you“ and the others.** The server's machine always stands on the side of whoever is on turn; every other view is the same data turned. A new field that holds a seat, a side or a board direction must be turned in `<game>/online.ts`, or one player sees the other's side. `online.sim.ts` finds most of these.
- **`app/src` in Node must stay free of Pixi**: `build.mjs` swaps `../../components` for the pure decks and suits. A rule that imports anything else from the components breaks the server's build, not the page.
- **Object keys that look like numbers come first**: `Object.keys(engineRegistry)` starts with `358`. Never rely on the order of the registry.
- **`Mask` takes every `{ rank, suit }` for a card.** A field that only names one (Macao's `choice`: what an ace or a jack asks for) goes into `hide.named`, else the real card is shown to everybody. The deals of `online.sim.ts` are random: after a change run a card game many times, not once.
- **Testing two pages at once needs the video card.** With SwiftShader two physics games starve the computer: the services time out, sessions close with 403 and pages crash. Start one Chrome with `--use-angle=d3d11`, one game after the other.
- `showOnly` keeps showing every button until it is called once: a game that starts with none must call it with `[]`.
- **A replaced `.glb` under the same address meets new code beside the old model** (GitHub Pages lets a browser keep files for 10 minutes and more). Put the file's version in its address (`?v=<hash>`: Laurel, `rabbitModels.ts`), and never let a missing clip throw inside `frame`: the whole scene stops, not only the hero.

- **A web font of the lobby found late holds the `load` event for 5–13 s** (2026-12-29): the browser meets the `@font-face` files only when the script has drawn text, and `load` then waits for the banners queued meanwhile (`test_ads.py` timed out). `lobby/index.html` and `profile.html` preload the fonts; add a new font there too, with exactly the URL of `styles.css`.

- **A phone stops a page that is not on the screen**, timers and sockets with it: whoever sends an invitation link from a messenger is „away“ for minutes. Presence limits of seconds and links tied to one socket break exactly when a link is shared (2026-12-29: `HOST_MS`, `resume:<key>`).

- **A page opened in the middle of an online game gets the data, not the announcements before it** (2026-12-29: 18 of 41 games came back with an empty table). A game that lays its table out from `started` / `dealt` / `moved` needs `this.listen(this.logic.resumed$, …)` too. Check a new table game by reloading its page during a round.

- **Two rows seen in the same millisecond have no order by time** (2026-12-30: `personas.test.mjs` red in CI only, green 60 times here): the players list is sorted by `last_seen`, then by name. A test that expects „the latest first“ needs times that differ, or compares without order. To show it: run with `Date.prototype.toISOString` frozen by `node --import`.

- **`turner` renames whole words only**: `player` ↔ `bot` does not touch `botShips` or `shotsAtPlayer`. A key that belongs to a side needs its own pair in `words` (2026-12-30: online Battleship gave both players the same fleet, and no check saw it because the check used the same `turner`). Test a new table game with both players' data side by side.

- **A part's `hidden` card has a made-up face**: a game that writes card names in a text or copies a card to `{ rank, suit }` must pass on or respect `hidden`, or a viewer reads cards nobody has.

## Android app (`mobile/`)

- **The emulator disappears („device offline“, „not found“) when a game draws**: its software graphics (`swiftshader*`, `lavapipe`, `swangle*`, `angle_indirect`) fail on the WebView's WebGL. Use `-gpu host` with Mesa under Xvfb, as `android.yml` does.
- **A black picture of the lobby** is one taken too early: software drawing needs seconds after the page is `ready`. `page-*.png` (the WebView) beside `device-*.png` (the screen) tells the two apart.
- **Capacitor answers `/lobby/` with the root's index.html**; `MainActivity.Pages` serves folders as a web server does.
- **DevTools of the WebView: „Runtime.enable: no answer“** = connected to the first page (`index.html`), which was just leaving for the lobby. Connect again (`connect` in `device.mjs`).
- **`mobile/test/web.py` times out everywhere** = too many browsers with software WebGL at once. Three on an 8-core machine; the lobby runs without `--use-gl=swiftshader`.
- **`Unexpected token` at start** = an Android System WebView older than 94 (the emulator image of Android 11); `minWebViewVersion` shows `old.html`.
- `baccarat.sim.ts` and `poker.sim.ts` wait fixed milliseconds and fail on a busy computer; run them alone, or trust CI.
