# Пъзели: Судоку, Миночистач, Скъпоценности, Пъзел 15, Плъзни и слей, Бисерна змия, Бесеница, Маджонг

Стил: „Злато“ ([README.md](README.md)), Маджонг – със свои цветове (виж долу).

✅ **GPT, общо за петте пъзела** (`app/src/game/puzzle-kit/`, пакет `gold`): всеки пъзел стои на свой тематичен фон (`gold/games/<игра>/background@2x.webp`, 7.12.2026; без него – овалната маса и дървото), бутонът меню, табелите за заглавие и броячи („ГРЕШКИ 0/3“, „ВРЕМЕ“), тъмните и златните бутони (и цифрите 1 – 9 в Судоку), диалозите.

✅ **Самата игра** – дъската, плочките, камъните, бесилката – **е от GPT** (7.12.2026, Codex, `ai-team/data/assets/gpt/`): в пакета `gold`, папка `games/<игра>/`, вкарани със скрипта `app/scripts/gold-games/import.py`. Кодът рисува само мрежите, цифрите / буквите и подсветките. Таблиците долу остават за справка (ако някоя картина трябва да се прерисува).

## Судоку (`sudoku`) – ✅ готово

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `sudoku/board` | дъската | 1:1 | прозрачен | Square sudoku panel seen from above: aged ivory parchment surface in a slim dark-walnut frame with a thin gold inner line. NO grid lines and NO digits (the game draws the exact 9 x 9 grid and writes the numbers) |
| `sudoku/box-done` | завършен квадрат 3 × 3 | 1:1 | прозрачен | Soft warm-gold glow filling a square with slightly brighter edges, transparent around – flashed over a completed 3 x 3 box |

Цифрите, бележките и избраната клетка остават от кода.

## Убийствено судоку (`killer-sudoku`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Мрежата е пергаментът на Судоку ✅ (`sudokuBoard`, `sudokuBoxDone`); групите и сборовете ги чертае кодът. Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `killer-sudoku/background` | `backgroundKillerSudoku` | фон | 2:3 | цял | A puzzle-solver's desk at night seen from above for a phone screen: dark crimson leather, a brass pencil and a small notebook of sums at the edges, warm lamp light; calm in the middle (the grid goes there), no readable words |
| `killer-sudoku/title` | `killerSudokuTitle` | заглавие „УБИЙСТВЕНО СУДОКУ“ | 3:2 широко | прозрачен | The title plate with the words „УБИЙСТВЕНО СУДОКУ“ in the gold style of the other titles, a small dashed square with a „+“ on its sides |

## Какуро (`kakuro`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Мрежата е пергаментът на Судоку ✅; тъмните полета и сборовете ги чертае кодът. Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `kakuro/background` | `backgroundKakuro` | фон | 2:3 | цял | A quiet study at dusk seen from above for a phone screen: slate-blue cloth, an abacus and a fountain pen at the edges, warm lamp light; calm in the middle (the grid goes there), no readable words |
| `kakuro/title` | `kakuroTitle` | заглавие „КАКУРО“ | 3:2 широко | прозрачен | The title plate with the word „КАКУРО“ in the gold style of the other titles, a small dark square cut by a diagonal on its sides |

## Изгаси светлините (`lights-out`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Светещите и угасналите лампи, рамката и фонът следват банера за зареждане.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `lights-out/background` | `backgroundLightsOut` | фон | 9:16 | цял | Фенер под каменна арка и нощен град край водата |
| `lights-out/frame` | `lightsOutFrame` | рамка | 1:1 | прозрачен | Златни орнаменти и четири сини камъка |
| `lights-out/lamp` | `lightsOutLamp` | светеща лампа | 1:1 | прозрачен | Кехлибарено стъкло |
| `lights-out/dark` | `lightsOutDark` | угаснала лампа | 1:1 | прозрачен | Тъмно стъкло |
| `lights-out/title` | `lightsOutTitle` | заглавие „ИЗГАСИ СВЕТЛИНИТЕ“ | 3:2 широко | прозрачен | The title plate with the words „ИЗГАСИ СВЕТЛИНИТЕ“ in the gold style of the other titles, a small glowing bulb and a dark one on its sides |

## Търсене на думи (`word-search`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Мрежата е пергаментът на Судоку ✅, буквите ги пише кодът. Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `word-search/background` | `backgroundWordSearch` | фон | 2:3 | цял | A cosy reading corner seen from above for a phone screen: olive-green cloth, a magnifying glass and a stack of old books at the edges, warm lamp light; calm in the middle (the grid goes there), no readable words |
| `word-search/title` | `wordSearchTitle` | заглавие „ТЪРСЕНЕ НА ДУМИ“ | 3:2 широко | прозрачен | The title plate with the words „ТЪРСЕНЕ НА ДУМИ“ in the gold style of the other titles, a small magnifying glass on its side |

## Японски кръстословици (`nonogram`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Дъската и числата се рисуват от кода. Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `nonogram/background` | `backgroundNonogram` | фон | 2:3 | цял | A Japanese-style writing desk seen from above for a phone screen: plum-coloured silk, an ink stone and a brush at the edges, a small paper lantern's warm glow; calm in the middle (the grid goes there), no readable words |
| `nonogram/title` | `nonogramTitle` | заглавие „ЯПОНСКИ КРЪСТОСЛОВИЦИ“ | 3:2 широко | прозрачен | The title plate with the words „ЯПОНСКИ КРЪСТОСЛОВИЦИ“ in the gold style of the other titles, a tiny pixel heart on its side |

## Кръстословица (`crossword`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Мрежата е пергаментът на Судоку ✅, клавишите са на Бесеница ✅. Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `crossword/background` | `backgroundCrossword` | фон | 2:3 | цял | A Sunday-morning table seen from above for a phone screen: a folded newspaper, a cup of coffee and a pencil at the edges, warm window light; calm in the middle (the grid goes there), no readable words |
| `crossword/title` | `crosswordTitle` | заглавие „КРЪСТОСЛОВИЦА“ | 3:2 широко | прозрачен | The title plate with the word „КРЪСТОСЛОВИЦА“ in the gold style of the other titles, a tiny pencil on its side |

## Дума от 5 букви (`five-letters`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Редовете и клавишите се рисуват от кода. Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `five-letters/background` | `backgroundFiveLetters` | фон | 2:3 | цял | A library table at night seen from above for a phone screen: deep green leather, a brass lamp's warm circle of light, a few ivory letter tiles scattered at the edges; calm in the middle (the rows go there), no readable words |
| `five-letters/title` | `fiveLettersTitle` | заглавие „ДУМА ОТ 5 БУКВИ“ | 3:2 широко | прозрачен | The title plate with the words „ДУМА ОТ 5 БУКВИ“ in the gold style of the other titles, five tiny tiles (gold, teal, dark) on its side |

## Бутни сандъците (`crates`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Стаите се чертаят от кода; картините ще ги заменят по име (квадратите – повтарящи се плочки).

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `crates/wall` | `cratesWall` | стена | 1:1 | цял | A square tile of navy warehouse steel with brass corner rivets and a raised bevel |
| `crates/floor` | `cratesFloor` | под | 1:1 | цял | A square tile of pale maple floor boards seen from above, even warm light |
| `crates/goal` | `cratesGoal` | целта | 1:1 | прозрачен | A red painted target ring on the floor, seen from above, slightly worn |
| `crates/crate` | `cratesCrate` | сандък | 1:1 | прозрачен | A sturdy wooden crate seen from above with a cross brace, soft shadow; fills the square |
| `crates/crate-done` | `cratesCrateDone` | сандък на целта | 1:1 | прозрачен | The same crate with gold-painted edges, glowing slightly – it is in place |
| `crates/worker` | `cratesWorker` | работникът | 1:1 | прозрачен | A friendly warehouse worker in a blue cap seen from above (top-down), small and round, our own character |
| `crates/motion` | `cratesMotion` | крачки и бутане | 1:1 | прозрачен | 3×3 blue-capped worker poses, walking and pushing right, forward and away |
| `crates/background` | `backgroundCrates` | фон | 2:3 | цял | A warehouse seen from above for a phone screen: shelves of boxes at the edges, a forklift in a corner, warm lamps; calm in the middle (the room goes there), no readable words |
| `crates/title` | `cratesTitle` | заглавие „БУТНИ САНДЪЦИТЕ“ | 3:2 широко | прозрачен | The title plate with the words „БУТНИ САНДЪЦИТЕ“ in the gold style of the other titles, a tiny crate on its side |

## Свържи цветовете (`connect-colours`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Дъската, точките и линиите се чертаят от кода (геометрия); от GPT са само фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `connect-colours/background` | `backgroundConnectColours` | фон | 2:3 | цял | A night sky over a calm sea for a phone screen, deep indigo, soft glowing threads of colour (red, blue, green, yellow) weaving like ribbons at the edges; calm in the middle (the board goes there), no readable words |
| `connect-colours/title` | `connectColoursTitle` | заглавие „СВЪРЖИ ЦВЕТОВЕТЕ“ | 3:2 широко | прозрачен | The title plate with the words „СВЪРЖИ ЦВЕТОВЕТЕ“ in the gold style of the other titles, two small glowing dots joined by a coloured line on its side |

## Сортирай течностите (`liquid-sort`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

16.12.2026 · Тъмен лабораторен фон и дървен рафт от GPT.

Епруветките и течностите се чертаят от кода (геометрия и цветове); от GPT са фонът, рафтът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `liquid-sort/background` | `backgroundLiquidSort` | фон | 2:3 | цял | An old alchemist's laboratory at night for a phone screen, deep teal, glass flasks and copper pipes softly blurred at the edges, warm candle light; calm in the middle (the tubes go there), no readable words |
| `liquid-sort/shelf` | `liquidSortShelf` | рафтът под епруветките | 8:1 широко | прозрачен | A long polished walnut shelf with a thin gold edge, seen from the front, soft shadow under it; nothing on it |
| `liquid-sort/title` | `liquidSortTitle` | заглавие „СОРТИРАЙ ТЕЧНОСТИТЕ“ | 3:2 широко | прозрачен | The title plate with the words „СОРТИРАЙ ТЕЧНОСТИТЕ“ in the gold style of the other titles, a small glass tube of coloured layers on its side |

## Пъзел с парчета (`jigsaw`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Рамката, тавата и рязането на парчета са от кода. Картините се режат на квадратни парчета – трябват **квадратни, богати на детайли и цветове, без надписи**, с различни части навсякъде (небе само горе, без големи еднакви петна). Докато дойдат, играта ползва квадратните банери на лобито.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `jigsaw/picture-1` | `jigsawPicture1` | картина 1 | 1:1 | цял | A Bulgarian mountain village in summer: stone houses with red tile roofs, wooden balconies with flowers, a cobbled street, green peaks and a few clouds above |
| `jigsaw/picture-2` | `jigsawPicture2` | картина 2 | 1:1 | цял | A Black Sea harbour at sunset: colourful fishing boats, a stone pier with a small lighthouse, gulls, old wooden houses on a hill, warm orange sky reflected in the water |
| `jigsaw/picture-3` | `jigsawPicture3` | картина 3 | 1:1 | цял | A rose valley at dawn: rows of pink roses, women's baskets of petals at the edge of the field, a copper still and a village with a church tower in the distance, soft mist |
| `jigsaw/picture-4` | `jigsawPicture4` | картина 4 | 1:1 | цял | A winter evening in the mountains: a wooden hut with lit windows, snowy fir trees, a sledge, a red scarf on a fence, stars and a big moon above |
| `jigsaw/picture-5` | `jigsawPicture5` | картина 5 | 1:1 | цял | A busy market square in an old town: stalls of red peppers, tomatoes, watermelons and pottery, striped awnings, a fountain, pigeons, colourful houses around |
| `jigsaw/picture-6` | `jigsawPicture6` | картина 6 | 1:1 | цял | An underwater reef: corals of many colours, striped fish, a turtle, a sunken treasure chest, rays of light from the surface |
| `jigsaw/picture-7` | `jigsawPicture7` | картина 7 | 1:1 | цял | A cosy reading room: shelves full of books, a cat asleep on an armchair, a lamp, a globe, a window with rain outside, warm light |
| `jigsaw/picture-8` | `jigsawPicture8` | картина 8 | 1:1 | цял | A sunflower field in summer with a red tractor, a stork on a pole, bales of hay, a blue sky with big white clouds and hills far away |
| `jigsaw/background` | `backgroundJigsaw` | фон | 2:3 | цял | A wooden table seen from above for a phone screen, dark plum cloth, a few loose puzzle pieces and a cup of tea at the edges, warm lamp light; calm in the middle (the frame goes there), no readable words |
| `jigsaw/title` | `jigsawTitle` | заглавие „ПЪЗЕЛ С ПАРЧЕТА“ | 3:2 широко | прозрачен | The title plate with the words „ПЪЗЕЛ С ПАРЧЕТА“ in the gold style of the other titles, a single gold puzzle piece on its side |

## Танграм (`tangram`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Фигурите и парчетата са геометрия (от кода); от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `tangram/background` | `backgroundTangram` | фон | 2:3 | цял | A lacquered red-brown wooden tabletop seen from above for a phone screen, a few thin gold inlay lines at the edges, a brush and an ink stone in a corner, warm lamp light; calm in the middle (the board goes there), no readable words |
| `tangram/title` | `tangramTitle` | заглавие „ТАНГРАМ“ | 3:2 широко | прозрачен | The title plate with the word „ТАНГРАМ“ in the gold style of the other titles, a tiny coloured tangram square on its side |

## Мостове между острови (`islands`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Островите, мостовете и лагуната са по банера на играта. Числата се добавят от играта.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `islands/island` | `islandsIsland` | остров | 1:1 | прозрачен | Tropical palm islet with a blank carved wood sign |
| `islands/bridge` | `islandsBridge` | мост | 60:13 | прозрачен | Timber span with gold-capped posts and rope rails |
| `islands/lagoon` | `islandsLagoon` | вода | 1:1 | цял | Sunlit turquoise lagoon from above |
| `islands/background` | `backgroundIslands` | фон | 2:3 | цял | A calm archipelago seen from high above for a phone screen: deep blue sea, a few small green islands with sandy rims and tiny wooden bridges at the edges, gulls, soft morning light; calm open water in the middle (the board goes there), no readable words |
| `islands/title` | `islandsTitle` | заглавие „МОСТОВЕ МЕЖДУ ОСТРОВИ“ | 3:2 широко | прозрачен | The title plate with the words „МОСТОВЕ МЕЖДУ ОСТРОВИ“ in the gold style of the other titles (two lines if needed), a tiny wooden bridge between two round islands on its side |

## Падащи блокчета (`falling-blocks`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Кладенецът и плочките са от кода (геометрия, наш вид със скъпоценни камъчета); от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `falling-blocks/background` | `backgroundFallingBlocks` | фон | 2:3 | цял | A night sky of deep indigo for a phone screen with softly glowing coloured gem-blocks drifting down at the edges like snow, faint gold sparkles; calm and dark in the middle (the well goes there), no readable words, not the look of any known game |
| `falling-blocks/title` | `fallingBlocksTitle` | заглавие „ПАДАЩИ БЛОКЧЕТА“ | 3:2 широко | прозрачен | The title plate with the words „ПАДАЩИ БЛОКЧЕТА“ in the gold style of the other titles, three small gem squares falling beside it |

## Блоков пъзел 10 × 10 (`block-puzzle`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

16.12.2026 · Индигов фон със светещи блокове по ръба от GPT.

Дъската, тавата и плочките са от кода (геометрия, наш вид със скъпоценни камъчета); от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `block-puzzle/background` | `backgroundBlockPuzzle` | фон | 2:3 | цял | A dark teal-green jewel box seen from above for a phone screen: velvet lining, a few loose gem squares and gold filigree at the edges, warm light; calm in the middle (the board goes there), no readable words, not the look of any known game |
| `block-puzzle/title` | `blockPuzzleTitle` | заглавие „БЛОКОВ ПЪЗЕЛ“ | 3:2 широко | прозрачен | The title plate with the words „БЛОКОВ ПЪЗЕЛ“ in the gold style of the other titles, a small L-shape of three gem squares on its side |

## Балончета (`bubbles`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

16.12.2026 · Подводен фон, заглавие и оцветяемо балонче от GPT.

Полето и балончетата са от кода; от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `bubbles/background` | `backgroundBubbles` | фон | 2:3 | цял | An evening sky over a calm lake for a phone screen, deep blue, soft glowing soap bubbles drifting up at the edges with rainbow sheen, a few fireflies; calm and dark in the middle (the field goes there), no readable words, not the look of any known game |
| `bubbles/title` | `bubblesTitle` | заглавие „БАЛОНЧЕТА“ | 3:2 широко | прозрачен | The title plate with the word „БАЛОНЧЕТА“ in the gold style of the other titles, three small glossy bubbles (red, blue, green) on its side |

## Миночистач (`minesweeper`) – ✅ готово

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `minesweeper/tray` | рамката на полето | 1:1 | прозрачен | Dark walnut tray with a thin gold inner line, the inside a plain dark-green recess (the tiles are laid on it); 9-slice |
| `minesweeper/tile` | закрита плочка | 1:1 | прозрачен | Raised square emerald-green tile with a soft bevel and a thin gold edge highlight, seen from above, no symbol |
| `minesweeper/tile-open` | отворено поле | 1:1 | прозрачен | Flat sunken square of pale parchment with a faint inner shadow, seen from above (the game writes the coloured number) |
| `minesweeper/flag` | знаме | 1:1 | прозрачен | Small red pennant on a short gold pole with a round base, seen slightly from the front, sits on a tile |
| `minesweeper/mine` | мина | 1:1 | прозрачен | Polished black naval mine with short spikes and a small gold highlight, seen from above |
| `minesweeper/mine-hit` | мината, на която си стъпил | 1:1 | прозрачен | Same mine on a burst of red-orange fire |
| `minesweeper/flag-wrong` | грешно знаме | 1:1 | прозрачен | The same red pennant with a thin dark cross over it |

## Скъпоценности (`jewels`) – ✅ готово

16.12.2026 · Шест опростени символа с различни контури от GPT.

Шест камъка, които се различават **и по цвят, и по форма** (за далтонисти):

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `jewels/ruby` | рубин | 1:1 | прозрачен | Glossy faceted red ruby cut as a rhombus (diamond shape), seen from above, bright highlight upper left |
| `jewels/sapphire` | сапфир | 1:1 | прозрачен | Glossy round brilliant-cut blue sapphire, same light and size |
| `jewels/emerald` | изумруд | 1:1 | прозрачен | Green emerald in an octagonal step cut, same light and size |
| `jewels/amethyst` | аметист | 1:1 | прозрачен | Purple amethyst cut as a hexagon, same light and size |
| `jewels/topaz` | топаз | 1:1 | прозрачен | Amber-orange topaz cut as a triangle, same light and size |
| `jewels/star` | златна звезда | 1:1 | прозрачен | Five-pointed polished gold star gem, same light and size |
| `jewels/tray` | дъската | 1:1 | прозрачен | Dark walnut tray with gold inner line around an 8 x 8 area of dark-green velvet cells; cells are soft square hollows, evenly spaced, alternating very slightly in shade |
| `jewels/selected` | избран камък | 1:1 | прозрачен | Thin bright gold ring with a soft glow, transparent centre, drawn around the chosen gem |

## Пъзел 15 (`fifteen`) – ✅ готово

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `fifteen/tile` | плочка | 1:1 | прозрачен | Square dark-green wooden tile with a rounded gold bevel edge, plain face (the game writes the gold number), seen from above |
| `fifteen/tile-home` | плочка на мястото си | 1:1 | прозрачен | The same tile with a soft warm-gold glow on its face |
| `fifteen/tray` | таблата | 1:1 | прозрачен | Square walnut tray with a raised rim and a dark recessed floor, no grid (holds 3 x 3, 4 x 4 or 5 x 5 tiles) |

## Плъзни и слей (`slide-merge`) · пакет `gold` (`gold/games/slide-merge/`) – ✅ готово (8.12.2026)

Свят: трезор със съкровища – орехова табла с бордо кадифе, злато, топла светлина. Съкровищата на дъската са **тези на Сливане** (`merge/item-1` … `merge/item-11`, [physics.md](physics.md)); тук се рисуват само таблата, празното място, фонът и заглавието. Таблата държи 3 × 3, 4 × 4 или 5 × 5 места, затова е **без мрежа**: играта реди празните места (`cell`) сама.

**Сега:** ✅ всичко е от GPT (8.12.2026). Местата лежат вътре в златната линия на таблата (`TRAY_FLOOR` в `SlideMergeFactory`, премерено на картината на GPT).

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `slide-merge/tray` | таблата | 1:1 | прозрачен | Square walnut tray seen from straight above: a raised polished rim about 4 % of the width with a thin gold inner line, and a flat dark burgundy velvet floor. NO grid, NO places drawn (the game lays out 3 x 3 to 5 x 5 places itself); the floor starts at about 5 % from each edge |
| `slide-merge/cell` | празно място | 1:1 | прозрачен | One empty place on the tray seen from above: a square velvet hollow with rounded corners (radius about 15 %), a soft inner shadow at the top, a thin worn gold edge; darker burgundy than the floor. Fills the canvas |
| `slide-merge/background` | фон | 2:3 | цял | A treasure vault for a phone screen: dark burgundy and walnut, faint damask pattern, gold coins glinting softly in the dark, warm light; the middle calm |
| `slide-merge/title` | заглавие „ПЛЪЗНИ И СЛЕЙ“ | 3:2 широко | прозрачен | The title plate with the words „ПЛЪЗНИ И СЛЕЙ“ |

## Бисерна змия (`pearl-snake`) · пакет `gold` (`gold/games/pearl-snake/`) – ✅ всичко от GPT (11.12.2026)

Свят: древен храм в джунглата по здрач – тъмен мъхест камък, злато, цветни скъпоценни бисери. Всичко на полето се гледа **точно отгоре** (без перспектива): змия от бисери пълзи по издълбан улей към съкровището, а стрелецът в средата изстрелва бисери. Играта рисува улея сама (от текстурата `groove`) и върти главата, опашката и стрелеца по посоката; бисерите са **кръгли и еднакво големи**, всеки със своя малък знак, за да се различават и без цвят. Тялото на змията са самите бисери – главата е отпред, опашката – отзад.

**Сега:** ✅ всичките 15 са от GPT (`import.py pearl-snake/`). Стрелецът е изрязан на квадрат около средата на диска (там се върти); на улея светлината е изравнена и краищата му са направени безшевни, иначе всяко повторение щеше да личи.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `pearl-snake/pearl-1` | `pearlSnakePearl1` | рубинен бисер | 1:1 | прозрачен | A glossy round ruby-red glass pearl seen from above, filling the canvas, a sharp highlight up left, a small engraved gold diamond ◆ in its middle |
| `pearl-snake/pearl-2` | `pearlSnakePearl2` | кехлибарен | 1:1 | прозрачен | The same pearl in warm amber / gold-orange with a small engraved circle ● |
| `pearl-snake/pearl-3` | `pearlSnakePearl3` | смарагдов | 1:1 | прозрачен | The same pearl in emerald green with a small engraved triangle ▲ |
| `pearl-snake/pearl-4` | `pearlSnakePearl4` | сапфирен | 1:1 | прозрачен | The same pearl in sapphire blue with a small engraved square ■ |
| `pearl-snake/pearl-5` | `pearlSnakePearl5` | аметистов | 1:1 | прозрачен | The same pearl in amethyst purple with a small engraved star ★ |
| `pearl-snake/pearl-6` | `pearlSnakePearl6` | перла | 1:1 | прозрачен | A creamy white lustrous pearl, no mark |
| `pearl-snake/head` | `pearlSnakeHead` | главата на змията | 5:4 широко | прозрачен | A snake's head seen exactly from above, snout to the RIGHT: emerald scales with a gold stripe along the middle, two amber eyes at the sides, a small red forked tongue at the snout; the back edge (left) round, as wide as a pearl and a half, so it joins the first pearl |
| `pearl-snake/tail` | `pearlSnakeTail` | върхът на опашката | 5:3 широко | прозрачен | The tip of the same snake's tail seen from above: wide and round at the RIGHT edge (where the last pearl is), tapering to a sharp point at the LEFT edge, emerald scales with the gold stripe |
| `pearl-snake/shooter` | `pearlSnakeShooter` | стрелецът | 1:1 | прозрачен | An ornate round pearl launcher seen exactly from above: a bronze-and-gold disc in the middle of the canvas with small gems round its rim and a dark round hollow in the centre (the pearl sits there), a short open gold mouth pointing UP to the top edge |
| `pearl-snake/burrow` | `pearlSnakeBurrow` | дупката | 1:1 | прозрачен | The hole the snake comes out of, seen from above: a ring of mossy grey stones round a dark round opening, the ring open on the RIGHT side (the groove leaves there) |
| `pearl-snake/treasure` | `pearlSnakeTreasure` | съкровището | 1:1 | прозрачен | The treasure at the end of the groove, seen from above: a round gold bowl heaped with gold coins and a few cut gems, filling the canvas |
| `pearl-snake/groove` | `pearlSnakeGroove` | улеят | 1:1 | цял, безшевен | Seamless tileable texture of smooth dark green-grey polished stone (the inside of a carved groove), subtle, no pattern, tiles left-right AND top-bottom |
| `pearl-snake/board` | `pearlSnakeBoard` | подът на полето | 5:7 високо | цял | The floor of a jungle temple seen from straight above: dark mossy green stone slabs with faint carved rings round the middle and a thin gold border round the edge, darker towards the edges; no grooves (the game draws them) |
| `pearl-snake/background` | `backgroundPearlSnake` | фон | 2:3 | цял | A jungle temple at dusk for a phone screen: a stone arch overgrown with dark green leaves and vines, warm gold light in the middle, the middle calm (the field covers it) |
| `pearl-snake/title` | `pearlSnakeTitle` | заглавие „БИСЕРНА ЗМИЯ“ | 3:2 широко | прозрачен | The title plate with the words „БИСЕРНА ЗМИЯ“ |

## Бесеница (`hangman`) – ✅ готово

Бесилката се дорисува при всяка грешка (7 грешки). Нарисувай **една и съща сцена в 9 етапа**. Всеки следващ се прави като **редакция на предишната картина**, за да не мърда нищо.

*Style for these codes: a small wooden gallows on a grassy hill at dusk, warm and storybook-like (not scary); the figure is a simple cream-coloured stick figure with a round head.*

| код | етап | форма | фон |
|---|---|---|---|
| `hangman/stage-0` | само бесилката (стълб, греда, подпора, въже с примка) | 1:1 | цял |
| `hangman/stage-1` | + глава | 1:1 | цял |
| `hangman/stage-2` | + тяло | 1:1 | цял |
| `hangman/stage-3` | + лява ръка | 1:1 | цял |
| `hangman/stage-4` | + дясна ръка | 1:1 | цял |
| `hangman/stage-5` | + левия крак | 1:1 | цял |
| `hangman/stage-6` | + десния крак | 1:1 | цял |
| `hangman/stage-7` | загуба: очите – кръстчета | 1:1 | цял |
| `hangman/won` | победа: фигурата стои свободна до бесилката, въжето виси празно, вдигнати ръце | 1:1 | цял |

Клавиатурата с буквите (сега – нарисувани правоъгълници):

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `hangman/key` | клавиш | 1:1 | прозрачен | Square dark-green tile with a thin gold edge, plain face (the game writes the Cyrillic letter) |
| `hangman/key-hit` | позната буква | 1:1 | прозрачен | Same tile, face in warm gold |
| `hangman/key-miss` | грешна буква | 1:1 | прозрачен | Same tile, darker and dimmed, with a faint red tint |

## Маджонг (`mahjong`) · пакет `mahjong` – свои цветове – ✅ готово

*Style: ivory tiles with a jade-green back, red-lacquer and gold accents, soft light; the traditional mahjong motifs are allowed (here, and only here, the classic Chinese characters on the character, wind and dragon tiles are part of the picture).*

✅ **GPT:** бутоните и табелите (от „Шах“). От 7.12.2026 (`app/scripts/game-packs/import.py`) и празната плочка (лице от слонова кост с тънка нефритена страна; играта я рисува 42 × 61 с дебелина 2,5), всичките 42 лица (мотивът стои на цялото платно, както го е подредил GPT), заглавието „МАДЖОНГ“ (нефрит и червен лак) и свой фон (зелено с рамка от червен лак). Плочката и лицата на Claude (`app/scripts/mahjong/build.py`) са махнати.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `mahjong/tile` | празна плочка | 2:3 | прозрачен | Blank mahjong tile seen from above: ivory face with rounded corners, its thickness showing on the right and bottom as a jade-green back layer with a thin gold seam; no motif |
| `mahjong/<лице>` × 42 | мотивите | 2:3 | прозрачен | Only the painted motif, centred, filling about 80 % of the face, transparent around (the game puts it on the blank tile) |

Лицата (код → мотив):

- `mahjong/d1` … `d9` – кръгове (точки): 1 – 9 традиционни монети / кръгове в класическата подредба, синьо, зелено, червено;
- `mahjong/b1` … `b9` – бамбук: `b1` птица на бамбук, `b2` – `b9` зелени и червени бамбукови пръчки в класическата подредба (8 – като M над W, 9 – три колони);
- `mahjong/c1` … `c9` – знаци: китайските числа 一 二 三 四 五 六 七 八 九 в синьо над червения знак 萬;
- `mahjong/wE` `wS` `wW` `wN` – ветровете 東 南 西 北 (черни);
- `mahjong/rR` `rG` `rW` – драконите: червен 中, зелен 發, бял (синя правоъгълна рамка);
- `mahjong/f1` … `f4` – цветя: слива, орхидея, хризантема, бамбук;
- `mahjong/s1` … `s4` – сезони: пролет, лято, есен, зима.

## Стрелки 3D (arrow-cube)

- ✅ `arrow-cube/background` · `backgroundArrowCube` · 1024 × 1536, плътен фон от GPT. Midnight blue star field with a small violet ringed planet, dark empty centre, no text.
- ✅ `lobby/banners/arrow-cube-wide.webp` · 1536 × 1024, банер от GPT. Floating glossy orange, teal and yellow puzzle cube with navy arrows and orbital trails.
- Кубът, полетата и самите стрелки са интерактивна геометрия. Изображението им следва ъгъла на завъртане и текущите ходове.
