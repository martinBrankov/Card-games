# Настолни игри

Стил: „Злато“ ([README.md](README.md)). Дъските и пуловете са **отгоре, без перспектива**, освен където е казано друго.

## Шах (`chess`) · пакет `chess` – ✅ готово

Всичко е от GPT: дъската с буквите и цифрите, 12-те фигури, фонът, заглавието „ШАХ“. Портретите, бутоните и табелите са от „Злато“. Кодът рисува само подсветките (избрано поле, възможни ходове, шах). Дъската откъм черните (`board-black@2x.webp`, онлайн Шах) е същата картина на GPT с надписите в обратен ред (`app/scripts/chess/board-black.py`), без нова рисунка.

## Табла (`tabla`) · пакет `tabla` – ✅ готово

Всичко е от GPT: дъската, пуловете, 6-те зара, бутоните „ХВЪРЛИ“, „УДВОИ“, „ПРИЕМИ“…, табелата, заглавието „ТАБЛА“, сукното.

## Шашки (`dama`) · пакет `dama` – ✅ готово

✅ **GPT:** дъската (на Шах, с тъмно a1), портретите, бутоните и табелите. От 7.12.2026 (`app/scripts/game-packs/import.py`) и четирите пула, заглавието „ШАШКИ“ (рамка от орех, лак и месинг) и свой фон (орех и бордо с пулове по ъглите). Пуловете на Claude (`app/scripts/dama/pieces.py`) са махнати.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `dama/man-white` | бял пул | 1:1 | прозрачен | Round draughts piece seen from above: polished ivory with concentric turned rings and a thin gold line, same material as the white chess pieces |
| `dama/man-black` | черен пул | 1:1 | прозрачен | Same piece in polished ebony with a thin gold line |
| `dama/king-white` | бяла дама | 1:1 | прозрачен | The ivory piece with a big gold crown inlaid on top, readable when small |
| `dama/king-black` | черна дама | 1:1 | прозрачен | The ebony piece with the same gold crown |

## Дама (`morris`, мелница) · пакет `morris` – ✅ готово

✅ **GPT:** портретите, бутоните, табелите (от „Шах“). От 7.12.2026 (`app/scripts/game-packs/import.py`) и свой фон, дъската (светъл клен в орехова рамка, 24 месингови точки – всички точно на решетката 7 × 7 с поле 8,1 % до ръба, проверено с наложени центрове; `BOARD_MARGIN` = 0.081), двата пула (слонова кост и абанос с гравиран квадрат в квадрат) и заглавието „ДАМА“ (орехова табела с месинг). Плоските картини на Codex (`app/scripts/morris/build.py`) са махнати.

Поръчката беше:

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `morris/board` | дъската | 1:1 | цял | Nine men's morris board from above: light polished wood in a walnut frame, three concentric squares and the four connecting lines inlaid in brass, a brass stud on each of the 24 points. Geometry: the points form a 7 x 7 grid, 8 % margin on each side (outer square at 8 % and 92 %, middle at 22 % and 78 %, inner at 36 % and 64 % of the width) |
| `morris/piece-white` | бял пул | 1:1 | прозрачен | Carved ivory disc seen from above with a small engraved square-in-square motif, thin gold rim |
| `morris/piece-black` | черен пул | 1:1 | прозрачен | Same disc in ebony |

## Не се сърди, човече (`ludo`) · пакет `ludo` – ✅ готово (без заглавието)

✅ **GPT:** портретите, бутоните, табелите (от „Злато“), заровете (от „Табла“).

✅ **GPT** (7.12.2026, скрипт `app/scripts/game-packs/import.py`): дъската (всичките 72 полета съвпадат с играта, проверено с наложени центрове), 4-те пула и фонът. Фонът е стеснен до формата на телефон.

🟡 **Плоско (Codex, AT-6):** заглавието („НЕ СЕ СЪРДИ, ЧОВЕЧЕ“ в рамката от „Шах“).

**Картата на дъската:** 11 × 11 еднакви квадрата, около 4,5 % поле до ръба от всяка страна. Играта слага пуловете в средата на квадратите. Горе е ред 0, ляво е колона 0. Легенда:

- `o` – поле от пътя (крем, 40 на брой);
- `R` `B` `G` `Y` – „къщичките“ в ъглите (по 4: червени долу вляво, сини горе вляво, зелени горе вдясно, жълти долу вдясно);
- `r` `b` `g` `y` – финалните редове, по 4 полета към средата;
- `1` – старт на червения, `2` – на синия, `3` – на зеления, `4` – на жълтия (полето е в цвета на играча, със стрелка по посоката на хода);
- `*` – средата (звезда, не е поле);
- `.` – празно дърво.

```text
B B . . o o 3 . . G G
B B . . o g o . . G G
. . . . o g o . . . .
. . . . o g o . . . .
2 o o o o g o o o o o
o b b b b * y y y y o
o o o o o r o o o o 4
. . . . o r o . . . .
. . . . o r o . . . .
R R . . o r o . . Y Y
R R . . 1 o o . . Y Y
```

Ходът е по часовника: червеният тръгва от `1` нагоре.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `ludo/background` | фон | 2:3 | цял | Green felt full screen with very faint embossed dice and pawn shapes near the edges, calm in the middle (the board covers it) |
| `ludo/board` | дъската | 1:1 | цял | Classic cross-shaped ludo board from above on warm polished wood with a gold edge: an invisible 11 x 11 grid of equal squares with a 4.5 % margin on every side; a round inlaid field in the centre of each square that the map below marks (all fields the same size, evenly spaced): cream track fields, four coloured yards in the corners (red bottom-left, blue top-left, green top-right, yellow bottom-right), each colour's start field with an arrow and its home row of 4 leading to a star in the centre. Follow the map square by square; no numbers or letters |
| `ludo/pawn-red` `-blue` `-green` `-yellow` | пуловете | 1:1 | прозрачен | Glossy lacquered wooden pawn seen from above as a round piece with a raised rim, filling the canvas; each colour has its own small gold symbol on top for colour-blind players: red – circle, blue – diamond, green – triangle, yellow – square. One set: same light and size; readable at 28 px |

## Го (`go`) · пакет `gold` – ✅ готово

✅ **GPT** (7.12.2026, `gold/games/go/`): дъската без линии (кодът чертае 9 × 9 и звездите) и двата камъка.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `go/board` | дъската | 1:1 | прозрачен | Thick golden kaya-wood go board seen from above with fine straight wood grain and a slim darker edge. NO grid lines and NO star points (the game draws the exact 9 x 9 or 13 x 13 grid) |
| `go/stone-black` | черен камък | 1:1 | прозрачен | Go stone from above: matte black slate, slightly convex, soft highlight upper left, small shadow |
| `go/stone-white` | бял камък | 1:1 | прозрачен | Go stone from above: white clamshell with faint curved stripes, same size and light |

## Пет в редица (`gomoku`) · пакет `gold` – ✅ готово

✅ **GPT** (7.12.2026): своя дъска от клен (`gold/games/gomoku/`) и камъните на Го.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `gomoku/board` | дъската | 1:1 | прозрачен | Pale maple-wood board seen from above with a soft grain and a thin dark edge. NO grid lines (the game draws 13 x 13) |

## Морски шах (`tic-tac-toe`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Дъската се чертае (3 × 3 в злато върху зелено сукно). Временни от Claude: X, O и фонът.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `tic-tac-toe/x` | `ticTacToeX` | знакът X | 1:1 | прозрачен | A bold X made of two crossed polished-gold bars with rounded ends, seen from above, soft shadow, fills the square with a small margin |
| `tic-tac-toe/o` | `ticTacToeO` | знакът O | 1:1 | прозрачен | A thick ring of glossy ivory (like a game piece), seen from above, soft shadow, fills the square with a small margin |
| `tic-tac-toe/background` | `backgroundTicTacToe` | фон | 2:3 | цял | A calm seaside café table for a phone screen: weathered teal-painted wood, a chalk-drawn grid faintly in a corner, a cup and a few shells at the edges, soft daylight; calm in the middle (the board goes there), no readable words |
| `tic-tac-toe/title` | `ticTacToeTitle` | заглавие „МОРСКИ ШАХ“ | 3:2 широко | прозрачен | The title plate with the words „МОРСКИ ШАХ“ in the gold style of the other titles, a small gold X and an ivory O on its sides |

## Четири в редица (`connect-four`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Рамката с дупките се чертае (кодът знае точно къде са дупките). Временни от Claude: двата пула и фонът.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `connect-four/disc-gold` | `connectFourGold` | пулът на играча | 1:1 | прозрачен | A thick round game disc of polished gold seen straight from the front, a raised rim and a sunk ring in the middle, soft light from top left; fills the square |
| `connect-four/disc-red` | `connectFourRed` | пулът на Георги | 1:1 | прозрачен | The same disc in deep ruby red with a gold-tinted shine; fills the square |
| `connect-four/background` | `backgroundConnectFour` | фон | 2:3 | цял | A cosy games room at night for a phone screen: a dark blue wall, a wooden shelf with board games at the top edge, warm lamp light from top left; calm and dark in the middle (the board stands there), no readable words |
| `connect-four/title` | `connectFourTitle` | заглавие „ЧЕТИРИ В РЕДИЦА“ | 3:2 широко | прозрачен | The title plate with the words „ЧЕТИРИ В РЕДИЦА“ in the gold style of the other titles, a gold and a red disc on its sides |

## Бикове и крави (`bulls-cows`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Таблицата е пергаментът на Судоку ✅ (`sudokuBoard`), бутоните и табелите са общите. Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `bulls-cows/background` | `backgroundBullsCows` | фон | 2:3 | цял | A codebreaker's wooden desk seen from above for a phone screen: warm brown wood, a brass padlock with number dials and a pencil at the top edge, a small bull and cow figurine at the bottom corners, warm lamp light; calm in the middle (the table of tries goes there), no readable words |
| `bulls-cows/title` | `bullsCowsTitle` | заглавие „БИКОВЕ И КРАВИ“ | 3:2 широко | прозрачен | The title plate with the words „БИКОВЕ И КРАВИ“ in the gold style of the other titles, a small gold bull's head and a cow's head on its sides |

## Домино (`dominoes`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Точките по плочките и сукното на редицата се рисуват от кода. Временни от Claude: празното лице на плочката и фонът.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `dominoes/tile` | `dominoesTile` | празно лице на плочка | 2:1 легнала | прозрачен | A blank ivory domino tile lying across, seen from above: rounded corners, a soft bevel, a thin engraved line across the middle and a small brass pin at its centre; NO pips (the game draws them); fills the frame |
| `dominoes/background` | `backgroundDominoes` | фон | 2:3 | цял | A café table for dominoes seen from above for a phone screen: deep green baize, a wooden rim at the edges, a glass of tea and a few spare tiles in a corner, warm light; calm in the middle (the line of tiles goes there), no readable words |
| `dominoes/title` | `dominoesTitle` | заглавие „ДОМИНО“ | 3:2 широко | прозрачен | The title plate with the word „ДОМИНО“ in the gold style of the other titles, two small ivory dominoes on its sides |

## Китайска дама (`halma`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Звездата и дупките се чертаят (кодът знае точно къде е всяка дупка). Временни от Claude: двете топчета и фонът.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `halma/marble-gold` | `halmaGold` | топчето на играча | 1:1 | прозрачен | A glass marble of warm amber-gold seen from above, a swirl inside, a bright highlight at top left; fills the square |
| `halma/marble-blue` | `halmaBlue` | топчето на Георги | 1:1 | прозрачен | The same glass marble in deep sapphire blue; fills the square |
| `halma/background` | `backgroundHalma` | фон | 2:3 | цял | A dark walnut games table seen from above for a phone screen, a small velvet bag of spare marbles and a brass lamp's warm glow at the edges; calm in the middle (the star board goes there), no readable words |
| `halma/title` | `halmaTitle` | заглавие „КИТАЙСКА ДАМА“ | 3:2 широко | прозрачен | The title plate with the words „КИТАЙСКА ДАМА“ in the gold style of the other titles, a gold and a blue marble on its sides |

## Китайски шах (`xiangqi`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Линиите, реката и дворците се чертаят; фигурите засега са дискове с надпис от кода. Поръчка: дъската без линии, 14-те фигури, фонът, заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `xiangqi/board` | `xiangqiBoard` | дъската | 9:10 | цял | A lacquered light-wood xiangqi board seen from above, soft grain, a thin dark border; NO lines, no river words (the game draws them) |
| `xiangqi/red-general` … `red-soldier` | `xiangqiRedGeneral`, `…Advisor`, `…Elephant`, `…Horse`, `…Chariot`, `…Cannon`, `…Soldier` | 7 червени фигури | 1:1 | прозрачен | Round flat wooden xiangqi pieces seen from above: ivory face, a carved red ring, the red character carved in the middle (帥 仕 相 傌 俥 炮 兵), a soft shadow; fill the square |
| `xiangqi/black-general` … `black-soldier` | `xiangqiBlackGeneral` … `xiangqiBlackSoldier` | 7 черни фигури | 1:1 | прозрачен | The same pieces with a dark ink ring and dark characters (將 士 象 馬 車 砲 卒) |
| `xiangqi/background` | `backgroundXiangqi` | фон | 2:3 | цял | A tea-house table in red lacquer seen from above for a phone screen, a teapot and cups at the edges, warm lantern light; calm in the middle (the board goes there), no readable words |
| `xiangqi/title` | `xiangqiTitle` | заглавие „КИТАЙСКИ ШАХ“ | 3:2 широко | прозрачен | The title plate with the words „КИТАЙСКИ ШАХ“ in the gold style of the other titles, two small round pieces (red 帥, black 將) on its sides |

## Шоги (`shogi`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Линиите и фигурите се рисуват от кода (петоъгълници с йероглиф). Поръчка: дъската без линии, фонът, заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `shogi/board` | `shogiBoard` | дъската | 1:1 | цял | A thick kaya-wood shogi board seen from above, warm yellow wood with a fine straight grain, a slightly darker edge; NO lines and no dots (the game draws 9 x 9) |
| `shogi/background` | `backgroundShogi` | фон | 2:3 | цял | A quiet Japanese room seen from above for a phone screen: tatami mats, a low table edge, a teacup and a small wooden box of pieces at the corners, soft paper-lamp light; calm in the middle (the board goes there), no readable words |
| `shogi/title` | `shogiTitle` | заглавие „ШОГИ“ | 3:2 широко | прозрачен | The title plate with the word „ШОГИ“ in the gold style of the other titles, two small pentagon shogi pieces (王 and 玉) on its sides |

## Игра с имоти (`estates`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Полетата и надписите се рисуват от кода; заровете са на Змии и стълби ✅. Поръчка: двата пула, фонът, заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `estates/token-gold` | `estatesTokenGold` | пулът на играча | 1:1 | прозрачен | A small polished-gold game token shaped like a tiny house with a round base, seen from above at a slight angle, soft shadow; fills the square |
| `estates/token-blue` | `estatesTokenBlue` | пулът на Георги | 1:1 | прозрачен | The same token in deep blue enamel with gold edges |
| `estates/background` | `backgroundEstates` | фон | 2:3 | цял | A real-estate office desk seen from above for a phone screen: a town map rolled at the top edge, keys on a ring, a stack of coins and a small model house at the corners, warm light; calm in the middle (the board goes there), no readable words |
| `estates/title` | `estatesTitle` | заглавие „ИМОТИ“ | 3:2 широко | прозрачен | The title plate with the word „ИМОТИ“ in the gold style of the other titles, a tiny gold house and a key on its sides |

## Думи на дъска (`word-board`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Дъската, бонусите и буквите се рисуват от кода. Поръчка: празната плочка, фонът, заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `word-board/tile` | `wordBoardTile` | празна плочка | 1:1 | прозрачен | A blank square letter tile of warm ivory wood seen from above, softly rounded corners and a slight bevel; NO letter, NO number (the game writes them); fills the square |
| `word-board/background` | `backgroundWordBoard` | фон | 2:3 | цял | A writer's walnut desk seen from above for a phone screen: an open dictionary and a pencil at the top edge, a cloth bag of letter tiles at a corner, warm lamp light; calm in the middle (the board goes there), no readable words |
| `word-board/title` | `wordBoardTitle` | заглавие „ДУМИ НА ДЪСКА“ | 3:2 широко | прозрачен | The title plate with the words „ДУМИ НА ДЪСКА“ in the gold style of the other titles, two small ivory letter tiles (Д and Б) on its sides |

## Реверси (`reversi`) · пакет `gold` – ✅ готово

✅ **GPT** (7.12.2026, `gold/games/reversi/`): сукното в рамка (кодът чертае 8 × 8 точно по сукното), двата пула и пулът отстрани, през който се обръща.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `reversi/board` | дъската | 1:1 | прозрачен | Square board of deep-green felt in a slim walnut frame with a gold inner line, seen from above. NO grid lines (the game draws 8 x 8) |
| `reversi/disc-black` | черен пул | 1:1 | прозрачен | Flat round reversi disc from above, glossy black side up, thin edge visible |
| `reversi/disc-white` | бял пул | 1:1 | прозрачен | The same disc, ivory-white side up |
| `reversi/disc-flip` | пул в обръщане | 1:1 | прозрачен | The disc seen almost edge-on, half black and half white, for the flip animation |

## Манкала (`mancala`) · пакет `gold` – ✅ готово

✅ **GPT** (7.12.2026, `gold/games/mancala/`): дъската (гнездата и хамбарите са премерени от картината – `MancalaFactory`) и шестте стъклени семена.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `mancala/board` | дъската | 3:2 широко | прозрачен | Carved walnut mancala board seen from above: two rows of 6 round pits, evenly spaced, and one long oval store at each end (left and right), polished wood, gold inlay line around the edge |
| `mancala/seed-1` … `seed-6` | семената | 1:1 | прозрачен | One glass seed (a flat round marble) seen from above, glossy, in six colours: 1 ruby red, 2 amber, 3 emerald green, 4 sapphire blue, 5 ivory white, 6 violet |

## Точки и квадратчета (`dots`) · пакет `gold` – ✅ готово

✅ **GPT** (7.12.2026, `gold/games/dots/`): дъската, точката, линиите и квадратчетата на двамата играчи.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `dots/board` | дъската | 1:1 | прозрачен | Square panel of dark-green felt in a slim walnut frame with a gold inner line, seen from above, plain (the game places the 6 x 6 dots) |
| `dots/dot` | точка | 1:1 | прозрачен | Small round polished gold stud seen from above |
| `dots/line-red` | червена линия | 3:2 широко | прозрачен | Short horizontal bar of red lacquer with rounded ends and a gold highlight, lying across the middle |
| `dots/line-blue` | синя линия | 3:2 широко | прозрачен | The same bar in blue lacquer |
| `dots/box-red` | червено квадратче | 1:1 | прозрачен | Square tile of soft red felt with a faint inner shadow (fills a closed box) |
| `dots/box-blue` | синьо квадратче | 1:1 | прозрачен | The same square in blue felt |

## Змии и стълби (`ladders`) · пакет `gold` – ✅ готово

✅ **GPT** (7.12.2026, `gold/games/ladders/`): дъската (стълбите и змиите съвпадат точно с правилата на играта), двата пула и заровете от „Табла“ (копирани в пакета `gold`).

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `ladders/board` | дъската | 1:1 | цял | Illustrated snakes-and-ladders board seen from above: 10 x 10 equal squares, alternating cream and soft green, inside a slim walnut frame with gold edging; NO numbers (the game writes them). Golden wooden ladders and friendly green snakes drawn over the squares (see the list below) |
| `ladders/pawn-red` | червен пул | 1:1 | прозрачен | Glossy red pawn (classic game piece: round base, neck, ball head) seen at a slight angle from the front, so it stands on a square |
| `ladders/pawn-blue` | син пул | 1:1 | прозрачен | The same pawn in blue |

**Номерата на полетата:** 1 е долу вляво, редът върви надясно до 10; 11 е над 10 и редът върви наляво; и така в зигзаг до 100 горе вляво.

- **Стълби (долният край → горният):** 4 → 25, 13 → 46, 33 → 49, 42 → 63, 50 → 69, 62 → 81, 74 → 92.
- **Змии (главата → опашката):** 27 → 5, 40 → 3, 43 → 18, 54 → 31, 66 → 45, 76 → 58, 89 → 53, 99 → 41.

Ако на картината стълбите и змиите излязат на други полета, Claude ще нагласи играта по картината. Важното е всяка стълба и змия да започва и свършва ясно в средата на едно поле.

## Морска битка (`battleship`) · пакет `battleship` – ✅ готово

✅ **Пиратски морета · 3D** (22.12.2026). Панорамата `battleship/voyage/horizon.webp` е от GPT, 2172 × 724, плътен фон. Tropical ocean horizon with sunlit cliffs, a natural arch, distant blue peaks and cumulus clouds. Моделите от прототипа са от Meshy. В `app/public/asset-packs/battleship/voyage/` са оптимизираните GLB файлове и техните WebP миниатюри за преглед в „Асети“.

| Модел | Роля |
|---|---|
| `schooner.glb` | Шхуна с кремави платна и червени ивици |
| `sloop.glb` | Ветроход с червени платна |
| `dinghy.glb` | Дървена гребна лодка |
| `island.glb` | Пясъчен остров с палми |
| `chest.glb` | Сандък със златен обков |

✅ **GPT** (7.12.2026, пакет `battleship`, скрипт `app/scripts/battleship/import.py`): всичките 11 картини по-долу. Плюс портретите, бутоните и табелите от „Злато“. Фонът е стеснен до формата на телефон: махнати са две ивици от гладкото сукно. Плоските картини на AT-16 са махнати от пакета, оригиналите им са в `ai-team/data/assets/AT-16/`.

Как ги ползва играта: полето е 10 × 10 квадрата; морето лежи под мрежата, която играта рисува сама. Корабът за N полета е дълъг N квадрата и дебел 0,9 квадрат; вертикалните са същата картина, завъртяна на 90°. Попадението и пропускът са 0,86 от квадрата, мерникът е цял квадрат. На телефон един квадрат е около 25 px, затова маркерите трябва да се четат и толкова малки.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `battleship/background` | фон на екрана | 2:3 високо | цял | Full-screen portrait background for a naval battle game in the Gold house style: deep emerald-green felt with a soft dark vignette; very faint gold engravings only in the side margins and corners - an antique compass rose, an anchor with rope, a ship's wheel, a few small old sailing ships and wave lines like on an old sea chart. The middle (where two square boards sit, from about 15 % to 90 % of the height) stays calm, plain felt. Same mood as the chess background with faint pieces at the sides. No text |
| `battleship/ocean` | морето | 1:1 | цял | Deep navy-blue sea seen straight from above, gentle waves with soft highlights, a faint antique sea-chart texture (a thin compass rose in one corner, a few faded contour lines); even brightness everywhere so small white and red marks read on every square. NO grid, NO letters or numbers (the game draws the 10 x 10 grid and А – К, 1 – 10) |
| `battleship/frame` | рамка на полето | 1:1 | прозрачен | Square frame of polished gold moulding, like the frame of the chess board: a thin inner line and small ornaments only in the four corners, the same width on all four sides (about 5 % of the width). The inside is fully transparent (9-slice) |
| `battleship/ship-2` | кораб за 2 полета | 3:2 широко | прозрачен | Patrol boat, the first of a set of four grey steel warships seen straight from above (top-down, orthographic), bow pointing right, lying across the middle. Hull length = 2.2 x hull width. Wooden-grey deck, small bridge, one small gun at the bow. No numbers, flags or text |
| `battleship/ship-3` | кораб за 3 полета | 3:2 широко | прозрачен | Destroyer of the same set (same steel, light, deck and scale of details), from above, bow right. Length = 3.3 x width. Bridge, one funnel, two gun turrets |
| `battleship/ship-4` | кораб за 4 полета | 3:2 широко | прозрачен | Cruiser of the same set, from above, bow right. Length = 4.4 x width. Bridge, two funnels, three turrets |
| `battleship/ship-5` | кораб за 5 полета | 3:2 широко | прозрачен | Battleship of the same set, from above, bow right. Length = 5.6 x width. Large superstructure, two funnels, four big turrets |
| `battleship/hit` | попадение | 1:1 | прозрачен | Hit marker seen from above: a compact round burst of orange-red fire with dark smoke and a few sparks, strong silhouette, readable at 25 px both on the dark sea and on top of a grey ship |
| `battleship/miss` | пропуск | 1:1 | прозрачен | Miss marker seen from above: a white water splash - a small ring of foam with droplets and a darker hole in the middle, readable at 25 px on deep blue water |
| `battleship/target` | мерник | 1:1 | прозрачен | Brass gun-sight reticle filling the canvas edge to edge: a thin circle, cross-hairs with a gap in the middle and four corner brackets of a square; polished gold with a soft glow, transparent everywhere else |
| `battleship/fire-button` | бутон „Стреляй“ | 3:2 широко | прозрачен | Main action button in the Gold style but green: glossy emerald-green face with a polished gold double rim and rounded corners, plain even middle without text (the game writes „Стреляй“); 9-slice - decoration only on the rim |

### Поръчка за Codex (Морска битка)

Текстът, който Мартин дава на Codex (приложението на компютъра, отворено в папката на проекта):

```text
Нарисувай картините на „Морска битка“: docs/gpt-assets/board.md → раздел „Морска битка“, всичките 11 кода (battleship/background … battleship/fire-button). Правилата и стилът са в docs/gpt-assets/README.md („Правила за всяка картина“ и „Блок за стила“). Рисувай истински картини с ImageGen, не фигури с код; корабите са един комплект (еднаква светлина, стомана и мащаб на детайлите). Запиши всяка като ai-team/data/assets/gpt/battleship/<име>.png (battleship/ship-5 → ship-5.png) и добави там README.md със списък: код, размер в px, какво е. Не пипай други файлове и не прави commit.
```

В ChatGPT е същото като при другите игри: първо блока за стила, после този раздел, и кодовете един по един. Файловете се казват `battleship-ship-5.png` и т.н.
