"""
Imports GPT pictures into the packs, as WebP `@2x`: everything of „Не се сърди, човече“, „Руни“, „Съзвучия“,
„Маджонг“ (tile, 42 faces, title), „Шашки“ (pieces, title) and „Дама“ (board, pieces, title) into their own packs, and the themed
full-screen background of every other game (`<game>/background`): into its own pack, or for the games of
the gold pack into `gold/games/<game>/background@2x.webp`; the pictures of the physics, the casino and the
building games into `gold/games/<game>/` (the casino folders by `CASINO`: GPT's `plane-multiplayer` is the game
`flight`; the building games by `BUILD`, over Claude's placeholders of the same name, the shared ones in `build/`,
their full-screen landscapes in `build-fullscreen/`).

  - `crop`: cut to the visible part (alpha > 16), then scaled so the longest side is `size`;
  - `square`: cut, centred on a transparent square (pieces of a set keep one size and centre);
  - `full`: an opaque picture, scaled;
  - `canvas`: the whole canvas kept (a mahjong face: GPT placed the motif on the tile's face), scaled;
  - `narrow`: a full-screen 2 : 3 background made ≈ 1 : 2 like a phone by taking a strip of the plain
    middle out (the seam cross-faded), so cover-fit keeps the decoration in its corners;
  - `box`: cut to a measured box and scaled to an exact size (`BOXES`: a physics game's table or field whose
    play area must fall on the game's).

The 9-slice edges of buttons, plates, fields and panels are set in the factories (measured on these
outputs). The source is the delivery folder of GPT (`docs/gpt-assets/delivered/<game>/<name>.png`).

    python3 -I app/scripts/game-packs/import.py docs/gpt-assets/delivered [code prefix, e.g. runes/]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PACKS = ROOT / 'public' / 'asset-packs'
ALPHA_CUT = 16
PHONE = 0.495  # width / height of the narrowed backgrounds
FEATHER = 30

RUNE_COLORS = ('amber', 'teal', 'iris', 'rose')
RUNE_SYMBOLS = ('sun', 'moon', 'star', 'wave', 'seal', 'echo')
MAHJONG_FACES = (*(f'{s}{n}' for s in 'dbc' for n in range(1, 10)), 'wE', 'wS', 'wW', 'wN', 'rR', 'rG', 'rW', 'f1', 'f2', 'f3', 'f4', 's1', 's2', 's3', 's4')
# games of the gold pack: their background goes to gold/games/<game>/
GOLD_GAMES = ('358', 'baccarat', 'belot', 'black-peter', 'blackjack', 'bridge', 'holdem', 'omaha', 'poker', 'santase', 'war',
              'sudoku', 'minesweeper', 'jewels', 'fifteen', 'hangman', 'go', 'gomoku', 'reversi', 'mancala', 'dots', 'ladders',
              'billiards', 'snooker', 'plinko', 'air-hockey', 'pinball', 'mini-golf', 'slingshot', 'merge', 'slide-merge',
              'pairs', 'shapes', 'balloons')
# the building games: one landscape for the whole screen each (GPT's `build-fullscreen/<game>`, 1182 × 1986), the
# field clear over it (`surface: false`); cover-fit, so a phone shows its middle
BUILD_GAMES = ('bridge-builder', 'quake', 'ramp', 'cargo-truck', 'crane', 'draw-path', 'contraption', 'rails')
G = 'gold/games'
# the casino games of December: GPT folder → game id (their pictures go to gold/games/<id>/)
CASINO = {'slots': 'slots', 'roulette': 'roulette', 'wheel-of-fortune': 'wheel-of-fortune', 'keno': 'keno', 'bingo': 'bingo',
          'scratch': 'scratch', 'plane-multiplayer': 'flight'}
# the physics games' whole tables / fields, cut so that their play area falls exactly on the game's
# (measured on GPT's pictures: the billiard cloth x 176–849, y 108–1422; the air hockey ice x 140–882,
# y 94–1441 → the game's cloth 18…272 × 18…532 of 290 × 550 and ice 31…293 × 35…527 of 324 × 562)
BOXES = {
    # Cushion noses at x=112/824, y=96/1585. Marks come from the physics coordinates.
    'snooker/table': ((23, 3, 913, 1678), (890, 1602)),
    'billiards/table': ((128.3, 62.0, 896.7, 1468.0), (580, 1100)),
    'air-hockey/table': ((52, 0, 970, 1536), (886, 1536)),
    'plinko/board': ((0, 85.3, 1024, 1450.7), (1024, 1365)),
    'pinball/playfield': ((85.5, 0, 938.5, 1536), (600, 1080)),
    # Канонада: the carriage on the game's 46 × 32 box (CannonsGame.CARRIAGE) at 6 px a point: the wheel's hub
    # (measured: x 761.8, y 458.9, rim radius 462.3) at 52 % across and 14 px down, the rim 14 px round, so the
    # barrel's pivot sits on the hub; the grass strip without the empty sky over it and GPT's ragged bottom edge
    'cannons/carriage': ((-27.94, -3.43, 1491.05, 1053.26), (276, 192)),
    'cannons/ground': ((0, 526, 1536, 1004), (1024, 319)),
    # Бисерна змия: the shooter on a square round its disc's middle (x 625, y 700, radius 495) – it turns round it
    'pearl-snake/shooter': ((-38, 37, 1288, 1363), (256, 256)),
}
# the bottom of these fades out over this part of their height (the grass strip's soil melts into the earth under it)
FADE_BOTTOM = {'cannons/ground': 0.3}
# repeated textures with GPT's light across them and a frame-like band at the edges (a bright corner and a dark line
# would show at every repeat): code → (px cut off each edge, blur width px) – cut, made seamless, the light evened out
TEXTURE = {'pearl-snake/groove': (60, 110)}
ASSOCIATION_CARDS = ('moon-door', 'paper-tide', 'cloud-stairs', 'sun-key', 'lantern-rain', 'fish-moon', 'hourglass-tree',
                     'kite-window', 'mirror-mountain', 'orbit-garden', 'thread-island', 'comet-cup')

# code → (file in the packs folder, how, longest side px)
PICTURES = {
    'flappy/coin': ('gold/games/flappy/coin@2x.webp', 'square', 128),
    'ludo/background': ('ludo/background@2x.webp', 'narrow', 0),
    'ludo/board': ('ludo/board@2x.webp', 'full', 1024),
    'ludo/dice-tray': ('ludo/dice-tray@2x.webp', 'square', 512),
    **{f'ludo/pawn-{c}': (f'ludo/pieces/{c}@2x.webp', 'square', 160) for c in ('red', 'blue', 'green', 'yellow')},

    **{f'runes/{c}-{s}': (f'runes/{c}-{s}@2x.webp', 'crop', 420) for c in RUNE_COLORS for s in RUNE_SYMBOLS},
    'runes/back': ('runes/card-back@2x.webp', 'crop', 420),
    'runes/table': ('runes/table@2x.webp', 'narrow', 0),
    **{f'runes/avatar-{p}': (f'runes/avatar-{p}@2x.webp', 'square', 192) for p in ('player', 'georgi', 'maria', 'ivan')},
    'runes/badge': ('runes/badge@2x.webp', 'square', 96),
    'runes/button': ('runes/button@2x.webp', 'crop', 752),
    'runes/button-main': ('runes/button-main@2x.webp', 'crop', 752),
    'runes/plate': ('runes/plate@2x.webp', 'crop', 752),

    **{f'associations/{n}': (f'associations/art/{n}@2x.webp', 'crop', 600) for n in ASSOCIATION_CARDS},
    'associations/background': ('associations/background@2x.webp', 'narrow', 0),
    'associations/panel': ('associations/panel@2x.webp', 'crop', 512),
    'associations/field': ('associations/field@2x.webp', 'crop', 752),
    'associations/plate': ('associations/plate@2x.webp', 'crop', 752),
    'associations/button': ('associations/button@2x.webp', 'crop', 752),
    'associations/button-dark': ('associations/button-dark@2x.webp', 'crop', 752),
    'associations/button-danger': ('associations/button-danger@2x.webp', 'crop', 752),
    'associations/chosen': ('associations/chosen@2x.webp', 'crop', 504),
    'associations/correct': ('associations/correct@2x.webp', 'crop', 504),
    'associations/token': ('associations/token@2x.webp', 'square', 96),
    'associations/token-right': ('associations/token-right@2x.webp', 'square', 96),
    'associations/avatar': ('associations/avatar-disc@2x.webp', 'square', 160),

    'mahjong/background': ('mahjong/background@2x.webp', 'narrow', 0),
    'mahjong/tile': ('mahjong/tile@2x.webp', 'crop', 256),
    'mahjong/title': ('mahjong/title@2x.webp', 'crop', 600),
    **{f'mahjong/{f}': (f'mahjong/faces/{f}@2x.webp', 'canvas', 240) for f in MAHJONG_FACES},

    'dama/background': ('dama/background@2x.webp', 'narrow', 0),
    'dama/title': ('dama/title@2x.webp', 'crop', 600),
    **{f'dama/{n}': (f'dama/pieces/{p}@2x.webp', 'square', 160) for n, p in (('man-white', 'wM'), ('king-white', 'wK'), ('man-black', 'bM'), ('king-black', 'bK'))},

    'chess/background': ('chess/background@2x.webp', 'narrow', 0),
    'morris/background': ('morris/background@2x.webp', 'narrow', 0),
    # the 24 studs on a 7 × 7 grid with an 8.1 % margin (MorrisFactory.BOARD_MARGIN, measured on this board)
    'morris/board': ('morris/board@2x.webp', 'full', 1024),
    'morris/title': ('morris/title@2x.webp', 'crop', 600),
    **{f'morris/piece-{c}': (f'morris/pieces/{c}@2x.webp', 'square', 160) for c in ('white', 'black')},
    'laurel-pass/background': ('laurel-pass/background@2x.webp', 'narrow', 0),
    # Табла: rows of points along the top and bottom edge – a cut would break them, so the whole picture (cover-fit)
    'tabla/background': ('tabla/background@2x.webp', 'full', 1536),
    **{f'{g}/background': (f'gold/games/{g}/background@2x.webp', 'narrow', 0) for g in GOLD_GAMES},
    # Прашка: one landscape for the whole screen, the range clear over it (10.12.2026) – a cut seam in its middle would show
    'slingshot/background': ('gold/games/slingshot/background@2x.webp', 'full', 1536),

    # the seven physics games (into the gold pack: the puzzle screen)
    **{f'{g}/title': (f'{G}/{g}/title@2x.webp', 'crop', 600) for g in ('billiards', 'plinko', 'air-hockey', 'pinball', 'mini-golf', 'slingshot', 'merge')},
    'billiards/table': (f'{G}/billiards/table@2x.webp', 'box', 0),
    **{f'billiards/ball-{n}': (f'{G}/billiards/ball-{n}@2x.webp', 'canvas', 96) for n in [*range(1, 16), 'cue']},
    'billiards/cue': (f'{G}/billiards/cue@2x.webp', 'crop', 900),
    'snooker/table': (f'{G}/snooker/table@2x.webp', 'box', 0),
    'snooker/title': (f'{G}/snooker/title@2x.webp', 'crop', 600),
    **{f'snooker/ball-{c}': (f'{G}/snooker/ball-{c}@2x.webp', 'canvas', 96) for c in ('red', 'yellow', 'green', 'brown', 'blue', 'pink', 'black')},
    'plinko/board': (f'{G}/plinko/board@2x.webp', 'box', 0),
    'plinko/peg': (f'{G}/plinko/peg@2x.webp', 'square', 64),
    'plinko/ball': (f'{G}/plinko/ball@2x.webp', 'square', 64),
    **{f'plinko/slot-{k}': (f'{G}/plinko/slot-{k}@2x.webp', 'crop', 160) for k in ('low', 'mid', 'high')},
    'plinko/dropper': (f'{G}/plinko/dropper@2x.webp', 'crop', 200),
    'air-hockey/table': (f'{G}/air-hockey/table@2x.webp', 'box', 0),
    'air-hockey/puck': (f'{G}/air-hockey/puck@2x.webp', 'canvas', 128),
    **{f'air-hockey/mallet-{s}': (f'{G}/air-hockey/mallet-{s}@2x.webp', 'canvas', 160) for s in ('player', 'bot')},
    'pinball/playfield': (f'{G}/pinball/playfield@2x.webp', 'box', 0),
    'pinball/ball': (f'{G}/pinball/ball@2x.webp', 'canvas', 64),
    'pinball/bumper': (f'{G}/pinball/bumper@2x.webp', 'square', 128),
    'pinball/flipper': (f'{G}/pinball/flipper@2x.webp', 'crop', 400),
    'pinball/kicker': (f'{G}/pinball/kicker@2x.webp', 'crop', 256),
    'pinball/target': (f'{G}/pinball/target@2x.webp', 'crop', 160),
    'pinball/rail': (f'{G}/pinball/rail@2x.webp', 'crop', 600),
    'pinball/plunger': (f'{G}/pinball/plunger@2x.webp', 'crop', 200),
    **{f'mini-golf/{t}': (f'{G}/mini-golf/{t}@2x.webp', 'full', 512) for t in ('grass', 'sand', 'water')},
    'mini-golf/wall': (f'{G}/mini-golf/wall@2x.webp', 'crop', 600),
    'mini-golf/hole': (f'{G}/mini-golf/hole@2x.webp', 'square', 160),
    'mini-golf/bumper': (f'{G}/mini-golf/bumper@2x.webp', 'square', 128),
    'mini-golf/ball': (f'{G}/mini-golf/ball@2x.webp', 'square', 64),
    # the flag: the pole's foot at 11 % of the cut picture's width, on its bottom edge (MiniGolfGame.FLAG)
    'mini-golf/flag': (f'{G}/mini-golf/flag@2x.webp', 'crop', 192),
    'mini-golf/tee': (f'{G}/mini-golf/tee@2x.webp', 'crop', 192),
    'mini-golf/windmill': (f'{G}/mini-golf/windmill@2x.webp', 'square', 256),
    'mini-golf/arrow': (f'{G}/mini-golf/arrow@2x.webp', 'crop', 96),
    'slingshot/ground': (f'{G}/slingshot/ground@2x.webp', 'crop', 1024),
    'slingshot/jar': (f'{G}/slingshot/jar@2x.webp', 'crop', 160),
    'slingshot/stone': (f'{G}/slingshot/stone@2x.webp', 'square', 96),
    'slingshot/sling': (f'{G}/slingshot/sling@2x.webp', 'crop', 256),
    **{f'slingshot/{m}-square': (f'{G}/slingshot/{m}-square@2x.webp', 'crop', 128) for m in ('wood', 'stone', 'glass')},
    **{f'slingshot/{m}-plank': (f'{G}/slingshot/{m}-plank@2x.webp', 'crop', 512) for m in ('wood', 'stone', 'glass')},
    **{f'merge/item-{n}': (f'{G}/merge/item-{n}@2x.webp', 'canvas', 192) for n in range(1, 12)},
    'merge/chest': (f'{G}/merge/chest@2x.webp', 'crop', 600),
    'merge/dropper': (f'{G}/merge/dropper@2x.webp', 'crop', 256),

    # the seven casino games of December (GPT folder → game id: plane-multiplayer → flight)
    **{f'{f}/title': (f'{G}/{g}/title@2x.webp', 'crop', 600) for f, g in CASINO.items()},
    **{f'{f}/background': (f'{G}/{g}/background@2x.webp', 'narrow', 0) for f, g in CASINO.items()},
    'slots/cabinet': (f'{G}/slots/cabinet@2x.webp', 'crop', 1200),
    'slots/spin-button': (f'{G}/slots/spin-button@2x.webp', 'crop', 600),
    **{f'slots/symbol-{s}': (f'{G}/slots/symbol-{s}@2x.webp', 'square', 192) for s in ('cherry', 'lemon', 'bell', 'star', 'diamond', 'crown')},
    'roulette/wheel-ring': (f'{G}/roulette/wheel-ring@2x.webp', 'crop', 720),
    'roulette/felt': (f'{G}/roulette/felt@2x.webp', 'full', 1536),
    'roulette/ball': (f'{G}/roulette/ball@2x.webp', 'crop', 64),
    'roulette/chip': (f'{G}/roulette/chip@2x.webp', 'crop', 128),
    'roulette/dolly': (f'{G}/roulette/dolly@2x.webp', 'crop', 128),
    'wheel-of-fortune/wheel-base': (f'{G}/wheel-of-fortune/wheel-base@2x.webp', 'crop', 720),
    'wheel-of-fortune/hub': (f'{G}/wheel-of-fortune/hub@2x.webp', 'crop', 320),
    'wheel-of-fortune/pointer': (f'{G}/wheel-of-fortune/pointer@2x.webp', 'crop', 200),
    'wheel-of-fortune/result-panel': (f'{G}/wheel-of-fortune/result-panel@2x.webp', 'crop', 600),
    'wheel-of-fortune/spin-button': (f'{G}/wheel-of-fortune/spin-button@2x.webp', 'crop', 600),
    'wheel-of-fortune/win-glint': (f'{G}/wheel-of-fortune/win-glint@2x.webp', 'crop', 256),
    'keno/grid-frame': (f'{G}/keno/grid-frame@2x.webp', 'crop', 900),
    'keno/ball': (f'{G}/keno/ball@2x.webp', 'crop', 160),
    **{f'keno/tile-{s}': (f'{G}/keno/tile-{s}@2x.webp', 'crop', 128) for s in ('idle', 'selected', 'hit')},
    'bingo/card-frame': (f'{G}/bingo/card-frame@2x.webp', 'crop', 900),
    'bingo/ball': (f'{G}/bingo/ball@2x.webp', 'crop', 160),
    **{f'bingo/{s}': (f'{G}/bingo/{s}@2x.webp', 'crop', 128) for s in ('cell-idle', 'daub', 'win-frame')},
    'scratch/ticket-frame': (f'{G}/scratch/ticket-frame@2x.webp', 'crop', 1000),
    'scratch/foil': (f'{G}/scratch/foil@2x.webp', 'full', 512),
    'scratch/scraper-coin': (f'{G}/scratch/scraper-coin@2x.webp', 'crop', 128),
    **{f'scratch/symbol-{s}': (f'{G}/scratch/symbol-{s}@2x.webp', 'square', 192) for s in ('clover', 'star', 'gem')},
    **{f'plane-multiplayer/plane-{s}': (f'{G}/flight/plane-{s}@2x.webp', 'crop', 480) for s in ('player', 'rival-blue', 'rival-ivory')},
    'plane-multiplayer/contrail': (f'{G}/flight/contrail@2x.webp', 'crop', 800),
    'plane-multiplayer/cloud': (f'{G}/flight/cloud@2x.webp', 'crop', 900),
    'plane-multiplayer/flight-panel': (f'{G}/flight/flight-panel@2x.webp', 'crop', 900),
}
# a second picture from the same file: the slingshot's side-view field (its themed cover is `slingshot/background` above)
# the building games (docs/gpt-assets/build.md): code → (file, how, size); they replace Claude's placeholders by name
BUILD = {
    **{f'build/{n}': (f'{G}/build/{n}@2x.webp', 'crop', 512) for n in ('road', 'wood', 'steel', 'cable')},
    **{f'build/{n}': (f'{G}/build/{n}@2x.webp', 'square', 64) for n in ('joint', 'anchor', 'wheel')},
    **{f'build/{n}': (f'{G}/build/{n}@2x.webp', 'full', 256) for n in ('rock', 'water')},
    'build/flag': (f'{G}/build/flag@2x.webp', 'crop', 136),
    'build/truck': (f'{G}/build/truck@2x.webp', 'crop', 312),
    **{f'build-fullscreen/{g}': (f'{G}/{g}/background@2x.webp', 'full', 1986) for g in BUILD_GAMES},
    **{f'{g}/title': (f'{G}/{g}/title@2x.webp', 'crop', 600) for g in BUILD_GAMES},
    # three times as big in the game since 10.12.2026 (84 × 78 px): from the full GPT picture again
    'quake/tank': (f'{G}/quake/tank@2x.webp', 'crop', 336),
    'quake/slab': (f'{G}/quake/slab@2x.webp', 'crop', 512),
    'ramp/car': (f'{G}/ramp/car@2x.webp', 'crop', 168),
    'cargo-truck/ground': (f'{G}/cargo-truck/ground@2x.webp', 'full', 256),
    'cargo-truck/crate': (f'{G}/cargo-truck/crate@2x.webp', 'square', 64),
    'crane/block': (f'{G}/crane/block@2x.webp', 'crop', 288),
    'crane/foundation': (f'{G}/crane/foundation@2x.webp', 'crop', 480),
    'crane/arm': (f'{G}/crane/arm@2x.webp', 'crop', 800),
    'crane/trolley': (f'{G}/crane/trolley@2x.webp', 'crop', 120),
    'draw-path/ball': (f'{G}/draw-path/ball@2x.webp', 'square', 64),
    'draw-path/cup': (f'{G}/draw-path/cup@2x.webp', 'crop', 256),
    'draw-path/wall': (f'{G}/draw-path/wall@2x.webp', 'crop', 256),
    'draw-path/spikes': (f'{G}/draw-path/spikes@2x.webp', 'crop', 512),
    'contraption/ball': (f'{G}/contraption/ball@2x.webp', 'square', 64),
    'contraption/basket': (f'{G}/contraption/basket@2x.webp', 'crop', 264),
    'contraption/pipe': (f'{G}/contraption/pipe@2x.webp', 'crop', 184),
    'contraption/wall': (f'{G}/contraption/wall@2x.webp', 'crop', 256),
    'contraption/plank': (f'{G}/contraption/plank@2x.webp', 'crop', 352),
    'contraption/spring': (f'{G}/contraption/spring@2x.webp', 'crop', 208),
    'contraption/fan': (f'{G}/contraption/fan@2x.webp', 'square', 120),
    'contraption/tray': (f'{G}/contraption/tray@2x.webp', 'full', 256),
    # the tiles keep their whole square (the track meets the middle of each edge) and their transparency (the meadow shows through)
    **{f'rails/{n}': (f'{G}/rails/{n}@2x.webp', 'canvas', 128) for n in ('straight', 'curve', 'cross', 'grass', 'rock')},
    'rails/bolt': (f'{G}/rails/bolt@2x.webp', 'square', 32),
    'rails/train': (f'{G}/rails/train@2x.webp', 'crop', 150),
    'rails/station': (f'{G}/rails/station@2x.webp', 'crop', 128),
    # „Плъзни и слей“ (docs/gpt-assets/puzzles.md): the tray (then measure TRAY_FLOOR in SlideMergeFactory again), an empty place, the title
    # (GPT's tray and place have rounded corners: cut to what is visible, transparency kept)
    'slide-merge/tray': (f'{G}/slide-merge/tray@2x.webp', 'crop', 1024),
    'slide-merge/cell': (f'{G}/slide-merge/cell@2x.webp', 'crop', 256),
    'slide-merge/title': (f'{G}/slide-merge/title@2x.webp', 'crop', 600),
}
# the building games' dressing (docs/gpt-assets/build.md → „Преливане към пейзажа“): the strips keep their whole canvas
# (4 : 1, the lower 35 % solid – PhysicsField lays them on an edge by that), the mist its soft edges; the standing things
# are cut to what is visible (their foot = the bottom edge); the textures are opaque. Add their roles to gold/pack.json.
STRIP, STAND = ('canvas', 1024), ('crop', 256)
DRESSING = {
    **{f'build/{n}': (f'{G}/build/{n}@2x.webp', *STRIP) for n in ('rock-top', 'rock-side', 'mist')},
    **{f'build/{n}': (f'{G}/build/{n}@2x.webp', *STAND) for n in ('tuft-1', 'tuft-2', 'bush-1', 'bush-2', 'stone-1', 'stone-2')},
    **{f'{g}/{n}': (f'{G}/{g}/{n}@2x.webp', 'full', 256) for g, n in (('bridge-builder', 'rock'), ('ramp', 'rock'), ('quake', 'ground'), ('crane', 'ground'))},
    **{f'{g}/{n}': (f'{G}/{g}/{n}@2x.webp', *STRIP) for g, n in (('ramp', 'rock-top'), ('ramp', 'rock-side'), ('quake', 'ground-top'), ('cargo-truck', 'ground-top'), ('crane', 'ground-top'), ('contraption', 'tray-top'))},
    **{f'ramp/{n}': (f'{G}/ramp/{n}@2x.webp', *STAND) for n in ('tuft', 'shrub-1', 'shrub-2')},
    **{f'quake/{n}': (f'{G}/quake/{n}@2x.webp', *STAND) for n in ('weeds', 'rubble-1', 'rubble-2', 'cone', 'barrier')},
    **{f'cargo-truck/{n}': (f'{G}/cargo-truck/{n}@2x.webp', 'crop', 384) for n in ('tree-1', 'tree-2')},
    **{f'cargo-truck/{n}': (f'{G}/cargo-truck/{n}@2x.webp', *STAND) for n in ('fence', 'bush', 'flowers', 'reeds')},
    **{f'crane/{n}': (f'{G}/crane/{n}@2x.webp', *STAND) for n in ('bricks', 'pipes', 'barrier', 'cone')},
}
# the games for small children (docs/gpt-assets/kids.md), over Claude's placeholders of the same name
KIDS = {
    **{f'kids-jigsaw/picture-{n}': (f'{G}/kids-jigsaw/picture-{n}@2x.webp', 'full', 1024) for n in range(1, 7)},
    'kids-jigsaw/background': (f'{G}/kids-jigsaw/background@2x.webp', 'full', 1536),
    'kids-jigsaw/title': (f'{G}/kids-jigsaw/title@2x.webp', 'crop', 600),
    'kids/star': (f'{G}/kids/star@2x.webp', 'square', 128),
    **{f'pairs/animal-{n}': (f'{G}/pairs/animal-{n}@2x.webp', 'square', 256) for n in range(1, 9)},
    # the card's back and front have rounded corners: cut, transparency kept
    **{f'pairs/{n}': (f'{G}/pairs/{n}@2x.webp', 'crop', 256) for n in ('back', 'front')},
    **{f'shapes/{k}': (f'{G}/shapes/{k}@2x.webp', 'square', 256) for k in ('circle', 'square', 'triangle', 'star', 'heart', 'hexagon')},
    'shapes/board': (f'{G}/shapes/board@2x.webp', 'crop', 720),
    **{f'balloons/{c}': (f'{G}/balloons/{c}@2x.webp', 'crop', 160) for c in ('red', 'yellow', 'green', 'blue', 'purple', 'orange')},
    'balloons/sky': (f'{G}/balloons/sky@2x.webp', 'full', 1024),
    **{f'{g}/title': (f'{G}/{g}/title@2x.webp', 'crop', 600) for g in ('pairs', 'shapes', 'balloons')},
}
PICTURES.update(KIDS)
for game in ('colouring', 'alphabet', 'counting', 'maze', 'animal-sounds'):
    PICTURES[f'{game}/background'] = (f'{G}/{game}/background@2x.webp', 'full', 1536)
    PICTURES[f'{game}/title'] = (f'{G}/{game}/title@2x.webp', 'crop', 600)
for game, subjects in {
    'alphabet': 'bus banana train mushroom watermelon fir bunny toy yoyo carrot scissors cloud chick fish sun cake ear flamingo bread flower umbrella chocolate shield top apple',
    'animal-sounds': 'cow sheep duck horse rooster',
}.items():
    for item in subjects.split():
        PICTURES[f'{game}/{item}'] = (f'{G}/{game}/{item}@2x.webp', 'square', 256)
PICTURES['colouring/paper'] = (f'{G}/colouring/paper@2x.webp', 'full', 800)
# The game has one full-screen scene. Only moving pieces and titles are cropped.
for game, art in {
    'runner': {'fox': 256, 'acorn': 144, 'verge': 1024, 'bough': 1152, 'branch': 768, 'logs': 256, 'rock': 192, 'stump': 192},
    'space-shooter': {'ship': 192, 'probe': 144, 'rock': 192, 'warden': 320},
}.items():
    for part, size in {**art, 'title': 600}.items():
        PICTURES[f'{game}/{part}'] = (f'{G}/{game}/{part}@2x.webp', 'crop', size)
    PICTURES[f'{game}/background'] = (f'{G}/{game}/background@2x.webp', 'full', 1536)
for part in ('valley', 'trail'):
    PICTURES[f'runner/{part}'] = (f'{G}/runner/{part}@2x.webp', 'full', 2172)
for part in ('maple', 'pines', 'ferns', 'berries', 'walk1', 'walk2', 'walk3', 'walk4', 'run1', 'run2', 'run3', 'run4', 'launch', 'float', 'dive', 'crouch'):
    size = 640 if part in ('maple', 'pines') else 384 if part in ('ferns', 'berries') else 192
    PICTURES[f'runner/{part}'] = (f'{G}/runner/{part}@2x.webp', 'crop', size)
# the redrawn scenes (e65317c1) keep their whole 2 : 3 picture: no strip is cut out of the middle
for game in ('block-puzzle', 'bubbles', 'liquid-sort'):
    PICTURES[f'{game}/background'] = (f'{G}/{game}/background@2x.webp', 'full', 1536)
PICTURES['colour-square/title'] = (f'{G}/colour-square/title@2x.webp', 'crop', 720)
PICTURES['colour-square/board'] = (f'{G}/colour-square/board@2x.webp', 'full', 1254)
PICTURES['colour-square/background'] = (f'{G}/colour-square/background@2x.webp', 'full', 1448)
PICTURES['forest-sprint/title'] = (f'{G}/forest-sprint/title@2x.webp', 'crop', 720)
PICTURES['forest-sprint/coin'] = (f'{G}/forest-sprint/coin@2x.webp', 'square', 128)
PICTURES.update(BUILD)
PICTURES.update(DRESSING)
# the crane's tower on the right (docs/gpt-assets/build.md → „Кулата на крана“): the mast cut to its steel (its whole
# height: it repeats upwards), the footing and the cab cut to what shows; over Claude's placeholders of the same name
PICTURES.update({
    # the rolling billiard balls: flat skins (whole square: they repeat) and the light over them (whole square: a circle)
    **{f'billiards/skin-{n}': (f'{G}/billiards/skin-{n}@2x.webp', 'full', 128) for n in range(1, 16)},
    'billiards/ball-shade': (f'{G}/billiards/ball-shade@2x.webp', 'canvas', 128),
    'slingshot/earth': (f'{G}/slingshot/earth@2x.webp', 'full', 256),
    'rails/frame': (f'{G}/rails/frame@2x.webp', 'canvas', 256),
    'crane/mast': (f'{G}/crane/mast@2x.webp', 'crop', 384),
    'crane/base': (f'{G}/crane/base@2x.webp', 'crop', 320),
    'crane/cab': (f'{G}/crane/cab@2x.webp', 'crop', 200),
})
# Канонада and Бисерна змия (11.12.2026), over Claude's placeholders of the same name
PICTURES.update({
    'cannons/background': (f'{G}/cannons/background@2x.webp', 'full', 1536),
    'cannons/title': (f'{G}/cannons/title@2x.webp', 'crop', 600),
    'cannons/carriage': (f'{G}/cannons/carriage@2x.webp', 'box', 0),
    # the trunnion 9 of 38 px from the breech (CannonsGame.BARREL), the pennants' poles 6 % from their left edge
    'cannons/barrel': (f'{G}/cannons/barrel@2x.webp', 'crop', 384),
    **{f'cannons/flag-{c}': (f'{G}/cannons/flag-{c}@2x.webp', 'crop', 192) for c in ('gold', 'red')},
    'cannons/ground': (f'{G}/cannons/ground@2x.webp', 'box', 0),
    'cannons/earth': (f'{G}/cannons/earth@2x.webp', 'full', 256),
    'cannons/shell': (f'{G}/cannons/shell@2x.webp', 'square', 96),
    'cannons/blast': (f'{G}/cannons/blast@2x.webp', 'square', 256),
    'pearl-snake/background': (f'{G}/pearl-snake/background@2x.webp', 'full', 1536),
    'pearl-snake/title': (f'{G}/pearl-snake/title@2x.webp', 'crop', 600),
    'pearl-snake/board': (f'{G}/pearl-snake/board@2x.webp', 'full', 1064),
    'pearl-snake/groove': (f'{G}/pearl-snake/groove@2x.webp', 'full', 256),
    **{f'pearl-snake/pearl-{n}': (f'{G}/pearl-snake/pearl-{n}@2x.webp', 'square', 128) for n in range(1, 7)},
    'pearl-snake/head': (f'{G}/pearl-snake/head@2x.webp', 'crop', 288),
    'pearl-snake/tail': (f'{G}/pearl-snake/tail@2x.webp', 'crop', 288),
    'pearl-snake/shooter': (f'{G}/pearl-snake/shooter@2x.webp', 'box', 0),
    **{f'pearl-snake/{n}': (f'{G}/pearl-snake/{n}@2x.webp', 'square', 160) for n in ('burrow', 'treasure')},
})

# (the slingshot's side-view field from its cover is gone since 10.12.2026: one background, the range clear over it)
ALSO: dict = {}
# pictures with a faint haze over the whole canvas (alpha ≈ 17): alpha below this goes to 0, the rest is stretched back to 0–255
ALPHA_FLOOR = {'plane-multiplayer/contrail': 24}


def visible(im: Image.Image) -> Image.Image:
    """The picture cut to the pixels that are not (almost) transparent."""
    box = im.getchannel('A').point(lambda a: 255 if a > ALPHA_CUT else 0).getbbox()
    return im.crop(box) if box else im


def narrow(im: Image.Image) -> Image.Image:
    """Takes a strip out of the middle so width / height ≈ PHONE; the seam is cross-faded over FEATHER px."""
    a = np.asarray(im.convert('RGB'), dtype=np.float32)
    h, w = a.shape[:2]
    cut = w - round(PHONE * h) - FEATHER
    if cut <= 0:
        return im.convert('RGB')
    start = (w - cut) // 2
    left, right = a[:, :start], a[:, start + cut:]
    t = np.linspace(0, 1, FEATHER, dtype=np.float32)[None, :, None]
    seam = left[:, -FEATHER:] * (1 - t) + right[:, :FEATHER] * t
    out = np.concatenate([left[:, :-FEATHER], seam, right[:, FEATHER:]], axis=1)
    return Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8))


def fade_bottom(im: Image.Image, part: float) -> Image.Image:
    """The lowest `part` of the picture fades to transparent (straight down)."""
    im = im.convert('RGBA')
    a = np.asarray(im).astype(np.float32)
    h = a.shape[0]
    start = round(h * (1 - part))
    ramp = np.ones(h, dtype=np.float32)
    ramp[start:] = np.linspace(1, 0, h - start, dtype=np.float32)
    a[..., 3] *= ramp[:, None]
    return Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8), 'RGBA')


def seamless(im: Image.Image) -> Image.Image:
    """A picture that repeats without a seam: blended with itself moved half round, first across, then down (the
    weight of the picture itself is 1 in its middle, 0 at its edges, where the moved copy's middle is)."""
    a = np.asarray(im.convert('RGB')).astype(np.float64)
    h, w = a.shape[:2]
    wx = np.sin(np.pi * (np.arange(w) + 0.5) / w)[None, :, None]
    a = a * wx + np.roll(a, w // 2, axis=1) * (1 - wx)
    wy = np.sin(np.pi * (np.arange(h) + 0.5) / h)[:, None, None]
    a = a * wy + np.roll(a, h // 2, axis=0) * (1 - wy)
    return Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8))


def even_light(im: Image.Image, width: float) -> Image.Image:
    """A repeated texture without its large light and dark patches: minus its Gaussian blur (σ = `width`, wrapping
    round, by FFT), plus its mean colour; the fine grain stays."""
    a = np.asarray(im.convert('RGB')).astype(np.float64)
    h, w = a.shape[:2]
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    gauss = np.exp(-2 * (np.pi * width) ** 2 * (fx * fx + fy * fy))
    out = np.empty_like(a)
    for c in range(3):
        blur = np.real(np.fft.ifft2(np.fft.fft2(a[..., c]) * gauss))
        out[..., c] = a[..., c] - blur + a[..., c].mean()
    return Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8))


def prepare(im: Image.Image, how: str, size: int, code: str = '') -> Image.Image:
    if code in TEXTURE:
        cut, width = TEXTURE[code]
        im = even_light(seamless(im.convert('RGB').crop((cut, cut, im.width - cut, im.height - cut))), width)
    if code in FADE_BOTTOM:
        return fade_bottom(prepare_shape(im, how, size, code), FADE_BOTTOM[code])
    return prepare_shape(im, how, size, code)


def prepare_shape(im: Image.Image, how: str, size: int, code: str = '') -> Image.Image:
    if how == 'narrow':
        return narrow(im)
    if how == 'box':
        box, out = BOXES[code]
        keep = im.convert('RGBA') if im.mode in ('RGBA', 'LA', 'P') else im.convert('RGB')
        return keep.crop(tuple(round(v) for v in box)).resize(out, Image.LANCZOS)
    if how == 'full':
        im = im.convert('RGB')
    elif how == 'canvas':
        im = im.convert('RGBA')
    else:
        im = visible(im.convert('RGBA'))
    if how == 'square':
        side = max(im.size)
        canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
        im = canvas
    scale = size / max(im.size)
    return im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS) if scale < 1 else im


def main(source: Path, only: str = '') -> None:
    for code, (file, how, size) in [*PICTURES.items(), *ALSO.items()]:
        if not code.startswith(only):
            continue
        src = source / f'{code}.png'
        if not src.exists():
            print(f'– missing {src}')
            continue
        out = PACKS / file
        out.parent.mkdir(parents=True, exist_ok=True)
        im = prepare(Image.open(src), how, size, code)
        if code in ALPHA_FLOOR:
            floor = ALPHA_FLOOR[code]
            im = im.convert('RGBA')
            im.putalpha(im.getchannel('A').point(lambda v: 0 if v <= floor else round((v - floor) * 255 / (255 - floor))))
        im.save(out, 'WEBP', quality=84 if how in ('full', 'narrow', 'box') else 88, method=6)
        print(f'✓ {code:28s} {im.size[0]:4d} × {im.size[1]:<4d} {out.stat().st_size // 1024:4d} KB')


if __name__ == '__main__':
    main(Path(sys.argv[1] if len(sys.argv) > 1 else ROOT.parent / 'docs' / 'gpt-assets' / 'delivered'), sys.argv[2] if len(sys.argv) > 2 else '')
