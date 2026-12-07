# Настолни игри

Стил: „Злато“ ([README.md](README.md)). Дъските и пуловете са **отгоре, без перспектива**, освен където е казано друго.

## Шах (`chess`) · пакет `chess` – ✅ готово

Всичко е от GPT: дъската с буквите и цифрите, 12-те фигури, фонът, заглавието „ШАХ“. Портретите, бутоните и табелите са от „Злато“. Кодът рисува само подсветките (избрано поле, възможни ходове, шах).

## Табла (`tabla`) · пакет `tabla` – ✅ готово

Всичко е от GPT: дъската, пуловете, 6-те зара, бутоните „ХВЪРЛИ“, „УДВОИ“, „ПРИЕМИ“…, табелата, заглавието „ТАБЛА“, сукното.

## Шашки (`dama`) · пакет `dama`

✅ **GPT:** дъската (на Шах, с тъмно a1), фонът, портретите, бутоните, табелите.

❌ **Claude (скрипт `app/scripts/dama/pieces.py`):** четирите пула и заглавието „ШАШКИ“ (текст върху рамката на Шах → `shared/title-frame`).

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `dama/man-white` | бял пул | 1:1 | прозрачен | Round draughts piece seen from above: polished ivory with concentric turned rings and a thin gold line, same material as the white chess pieces |
| `dama/man-black` | черен пул | 1:1 | прозрачен | Same piece in polished ebony with a thin gold line |
| `dama/king-white` | бяла дама | 1:1 | прозрачен | The ivory piece with a big gold crown inlaid on top, readable when small |
| `dama/king-black` | черна дама | 1:1 | прозрачен | The ebony piece with the same gold crown |

## Дама (`morris`, мелница) · пакет `morris`

✅ **GPT:** фонът, портретите, бутоните, табелите (от „Шах“).

🟡 **Плоско (Codex, AT-7, скрипт `app/scripts/morris/build.py`):** дъската, двата пула и заглавието „ДАМА“ (текст върху рамката на Шах).

Препоръчително е да се прерисуват:

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `morris/board` | дъската | 1:1 | цял | Nine men's morris board from above: light polished wood in a walnut frame, three concentric squares and the four connecting lines inlaid in brass, a brass stud on each of the 24 points. Geometry: the points form a 7 x 7 grid, 8 % margin on each side (outer square at 8 % and 92 %, middle at 22 % and 78 %, inner at 36 % and 64 % of the width) |
| `morris/piece-white` | бял пул | 1:1 | прозрачен | Carved ivory disc seen from above with a small engraved square-in-square motif, thin gold rim |
| `morris/piece-black` | черен пул | 1:1 | прозрачен | Same disc in ebony |

## Не се сърди, човече (`ludo`) · пакет `ludo`

✅ **GPT:** портретите, бутоните, табелите (от „Злато“), заровете (от „Табла“).

🟡 **Плоско (Codex, AT-6):** дъската, 4-те пула, заглавието.

❌ **Claude (скрипт `app/scripts/ludo/build.py`):** фонът (сукно с бледи зарове).

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `ludo/background` | фон | 2:3 | цял | Green felt full screen with very faint embossed dice and pawn shapes near the edges, calm in the middle (the board covers it) |
| `ludo/board` | дъската | 1:1 | цял | Classic cross-shaped ludo board from above on warm wood with gold edging: an 11 x 11 grid of round fields (4.5 % margin on every side, all fields the same size, evenly spaced), four coloured yards in the corners (red bottom-left, blue top-left, green top-right, yellow bottom-right), coloured start fields and home rows leading to the centre |
| `ludo/pawn-red` `-blue` `-green` `-yellow` | пуловете | 1:1 | прозрачен | Glossy wooden pawn seen from above as a round piece with a raised rim; each colour has its own small gold symbol on top for colour-blind players: red – circle, blue – diamond, green – triangle, yellow – square |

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

## Морска битка (`battleship`) · пакет `battleship`

✅ **GPT:** фонът, портретите, бутоните, табелите (от „Шах“ / „Злато“).

🟡 **Плоско (Codex, AT-16):** морската карта, златната рамка, 4-те кораба, попадение, пропуск, мерник, бутонът „Стреляй“.

Препоръчително е да се прерисуват:

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `battleship/ocean` | морето | 1:1 | цял | Deep navy ocean seen straight from above with gentle waves and a faint old nautical chart texture (compass rose in one corner), NO grid and NO letters (the game draws 10 x 10 and А – К) |
| `battleship/frame` | рамка | 1:1 | прозрачен | Gold frame with a thin inner line and small corner ornaments, transparent inside (9-slice, border about 4 % of the width) |
| `battleship/ship-2` | кораб за 2 полета | 3:2 широко | прозрачен | Grey steel patrol boat seen straight from above, bow to the right, length = 2 x its width |
| `battleship/ship-3` | кораб за 3 полета | 3:2 широко | прозрачен | Grey destroyer from above, bow right, length = 3 x width |
| `battleship/ship-4` | кораб за 4 полета | 3:2 широко | прозрачен | Grey cruiser from above, bow right, length = 4 x width |
| `battleship/ship-5` | кораб за 5 полета | 3:2 широко | прозрачен | Grey battleship from above, bow right, length = 5 x width |
| `battleship/hit` | попадение | 1:1 | прозрачен | Fiery explosion with dark smoke seen from above, compact, fits in one square |
| `battleship/miss` | пропуск | 1:1 | прозрачен | White water splash ring seen from above |
| `battleship/target` | мерник | 1:1 | прозрачен | Brass targeting reticle: circle with cross hairs and four corner brackets |
| `battleship/fire-button` | бутон „Стреляй“ | 3:2 широко | прозрачен | Wide green button with a gold double rim, plain middle (9-slice) |
