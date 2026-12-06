# Асети за GPT – какво има и какво липсва във всяка игра

**За кого:** GPT (ChatGPT с картинки или Codex в AI Team), който рисува картините на игрите; Мартин, който ги поръчва; Claude, който ги вкарва в игрите.

**Защо:** Мартин иска всичко видимо в игрите да е нарисувано от GPT. Сега голяма част е нарисувана с код (кръгове, линии, цветни правоъгълници) или е направена от Claude със скриптове. В тези файлове е описано за всяка игра:

- кои картини вече са от GPT (✅) и са в играта;
- кои са от GPT/Codex, но са плоски, нарисувани с код (🟡). Работят, но е добре да се прерисуват като истински илюстрации;
- кои **липсват** (❌): сега ги рисува кодът на играта или ги е направил Claude. Тях трябва да нарисува GPT.

Всяка липсваща картина има **код** (`<игра>/<име>`), форма, фон и описание на английски, готово за промпт.

## Файлове

| файл | игри |
|---|---|
| [shared.md](shared.md) | общото за всички: скинът „Злато“ (маса, бутони, портрети, табели), тестето карти, чипове, маркери, празни места |
| [cards.md](cards.md) | Белот, Сантасе, 3-5-8, Бридж, Война, Черен Петър, Руни |
| [casino.md](casino.md) | Тексас холдем, Омаха, Покер, Бакара, Блекджек |
| [puzzles.md](puzzles.md) | Судоку, Миночистач, Скъпоценности, Пъзел 15, Бесеница, Маджонг |
| [board.md](board.md) | Шах, Табла, Шашки, Дама, Не се сърди човече, Го, Реверси, Пет в редица, Манкала, Точки и квадратчета, Змии и стълби, Морска битка |
| [other.md](other.md) | Лавровият проход, Съзвучия |

## Обобщение (6.12.2026)

| игра | id | пакет | ✅ GPT | 🟡 плоско | ❌ липсва |
|---|---|---|---|---|---|
| Белот | `belot` | gold | всичко на масата | – | 41 лица на карти (общи), балон за обява, знак „Р“, празни места |
| Сантасе | `santase` | gold | маса, бутони, портрети | – | карти (общи), празни места за взятки |
| 3-5-8 | `358` | gold | маса, бутони, портрети, бутони с бои | – | карти (общи), знак „Р“ |
| Бридж | `bridge` | gold | маса, бутони, портрети | – | карти (общи), знак „Р“, кутия за обяви |
| Война | `war` | gold | маса, бутони | – | карти (общи), празни места, искра при война |
| Черен Петър | `black-peter` | gold + black-peter | маса, портрети | картата „Черен Петър“ | портрет „Мария“ |
| Руни | `runes` | runes | – | 24 лица + гръб | фон, 4 портрета, бутони, табели |
| Тексас холдем | `holdem` | gold | маса, портрети, бутони | маркери D / SB / BB (не са вкарани) | чипове, бутони ± |
| Омаха | `omaha` | gold | маса, портрети, бутони | – | чипове, маркер „Д“, бутони ±, празни места за общите карти |
| Покер | `poker` | gold | маса, портрети, бутони | – | чипове, бутони ± |
| Бакара | `baccarat` | gold | маса, бутони | – | полета за залог, чипове, бутони ±, портрет на дилъра |
| Блекджек | `blackjack` | gold | маса, бутони | – | чипове, бутони ±, портрет на крупието |
| Судоку | `sudoku` | gold | маса, бутони, табели | – | дъска 9 × 9 |
| Миночистач | `minesweeper` | gold | маса, бутони, табели | – | плочки, мина, знаме |
| Скъпоценности | `jewels` | gold | маса, бутони, табели | – | 6 камъка, дъска |
| Пъзел 15 | `fifteen` | gold | маса, бутони, табели | – | плочка, табла |
| Бесеница | `hangman` | gold | маса, бутони, табели | – | бесилка + 7 части, клавиши с букви |
| Маджонг | `mahjong` | mahjong | фон, бутони, табели | – | плочка + 42 лица, заглавие |
| Шах | `chess` | chess | **всичко** | – | – |
| Табла | `tabla` | tabla | **всичко** | – | – |
| Шашки | `dama` | dama | дъска, фон, портрети, бутони | – | 4 пула, заглавие |
| Дама | `morris` | morris | фон, портрети, бутони | дъска, пулове, заглавие | – |
| Не се сърди, човече | `ludo` | ludo | портрети, бутони, зарове | дъска, пулове, заглавие | фон |
| Го | `go` | gold | маса, бутони, табели | – | дъска, камъни |
| Реверси | `reversi` | gold | маса, бутони, табели | – | дъска, пулове |
| Пет в редица | `gomoku` | gold | маса, бутони, табели | – | дъска (камъните – като Го) |
| Манкала | `mancala` | gold | маса, бутони, табели | – | дъска, семена |
| Точки и квадратчета | `dots` | gold | маса, бутони, табели | – | дъска, точка, линии, квадратчета |
| Змии и стълби | `ladders` | gold | маса, бутони, табели (заровете има в „Табла“) | – | дъска със змии и стълби, 2 пула |
| Морска битка | `battleship` | battleship | фон, портрети, бутони | море, рамка, кораби, попадение, пропуск, мерник, „Стреляй“ | – |
| Лавровият проход | `laurel-pass` | laurel-pass | карта, кули, келти, площадки, пълководец, вода | – | легионер, строител, разрушител, знак, 4 иконки, HUD, порта, нови кули |
| Съзвучия | `associations` | associations | – | 12 илюстрации | фон, рамка на карта, жетони, портрети |

## Как се ползва

**Мартин в ChatGPT:**

1. Нов чат. Постави **блока за стила** по-долу и после целия файл на групата (например `puzzles.md`).
2. Пиши кодовете един по един: `go/board`, `go/stone-black`… Една картина на код, никога лист с много картини.
3. Запази всяка картина с името на кода: `go-board.png` (наклонената черта става тире). Дай ми ги (папка или zip). Аз ги режа, слагам в пакета на играта, свързвам с кода и отбелязвам ✅ тук.

**Codex (AI Team):**

1. Branch `codex/gpt-assets-<игра>`. Файловете отиват в `ai-team/data/assets/gpt/<игра>/<име>.png`, плюс `README.md` със списък (код, размер, какво е).
2. PR „GPT assets: <игра>“. PR, който пипа **само** `ai-team/data/assets/`, се слива сам. Claude после ги пренася в `app/public/asset-packs/<пакет>/` и сменя ❌ на ✅ тук.
3. Рисувай **истински картини** (генерирани изображения), а не фигури с код: файловете 🟡 бяха направени с Python и изглеждат плоско до картините ✅.

## Правила за всяка картина

- **PNG.** Обект (пул, плочка, бутон, иконка) → **истински прозрачен фон** (алфа), без шахматна дъска, бяла рамка или сянка до ръба. Фон или дъска на цял екран → картината стига до всички ръбове.
- **Без текст** в картината: без букви, цифри и надписи. Играта ги пише сама (кирилицата от GPT излиза грешно). Изключения има само там, където изрично пише.
- **Дъски и пулове – отгоре, без перспектива** (ортографски изглед), освен където е казано друго. Играта слага пуловете в точни клетки, а при наклон не стоят на мястото си.
- **Геометрията е на кода:** линиите на мрежите (Го, Судоку, Реверси…) се рисуват от играта, за да са точни. Дъската е **повърхност и рамка без линии**, освен ако е описано друго. Ако дъската има своя мрежа (Не се сърди, Манкала, Змии и стълби), тя трябва да е **равномерна**. Claude я премерва от картината.
- **Размер:** родните размери на GPT – 1024 × 1024 (1:1), 1536 × 1024 (3:2) или 1024 × 1536 (2:3). Claude ги намалява. Обектът е в центъра и заема около 90 % от платното. **„3:2 широко“** значи: платно 1536 × 1024, обектът е дълъг и нисък (бутон, табела, кораб), лежи през средата, а над и под него е прозрачно. Claude го изрязва.
- **Комплекти** (пулове, плочки, карти, камъни): една и съща светлина, ъгъл, размер и стил във всички. Рисувай ги в един чат, един след друг.
- **9-slice** (бутони, табели, рамки): украсата е само в ъглите и ръбовете, средата е гладка и еднаква, за да се разтяга. При нужда е дадена ширината на ръба.

## Блок за стила (постави го в ChatGPT веднъж, преди кодовете)

```text
You are drawing the game art for a premium mobile collection of card, casino, puzzle and board games (Bulgarian app). I will ask for ONE asset at a time by its code, for example "go/board" or "chips/chip-25". One reply = one image = one asset. Never put several assets in one image (no sheet, no grid, no collage).

HOUSE STYLE ("Gold" – used by most games)
- Premium, polished mobile-game art: semi-realistic digital painting, warm cinematic light from the upper left, soft shadows, rich but not oversaturated colours.
- Materials: deep emerald-green felt, dark polished walnut wood, warm gold rims and filigree, ivory / cream highlights - a luxury card table. UI pieces are dark green with a thin gold edge; main buttons are gold.
- The existing art is the reference: the oval green table in a walnut frame, gold-framed portraits, dark-green plates with gold edges, ivory playing cards with ornate court figures.

TECHNICAL RULES
- PNG. Objects (pieces, tiles, buttons, icons, chips, sprites): a REAL transparent background (alpha), no checkerboard, no white margin, no frame around the canvas. Backgrounds and boards that fill the screen: full-bleed to every edge.
- NO text, letters, numbers or logos in the picture unless the asset says so (the game writes all text itself).
- Boards and pieces seen straight from above (orthographic, no perspective) unless the asset says otherwise, so the game can place pieces exactly.
- Board grids: if the asset says "no grid lines", draw only the surface and the frame - the game draws the exact lines.
- One object, centred, about 90 % of the canvas. Square 1024 x 1024 unless the asset gives another shape. "3:2 wide" = a 1536 x 1024 canvas with a long flat object (button, plate, ship) lying across the middle and transparent space above and below it.
- Sets (pieces, tiles, cards, gems, chips): identical light, angle, scale and finish across the whole set.
- 9-slice assets (buttons, plates, frames): decoration only in the corners and along the edges; the middle is plain and even so it can stretch.

Some games have their own world (Runes, Associations, Laurel Pass, Mahjong): the asset list says so - keep the technical rules, change the style as described there.
Reply to each code with the image only.
```

## Где са нещата в repo-то

- Пакетите с картини: `app/public/asset-packs/<пакет>/` (`pack.json` казва коя роля кой файл е; ролите са описани в `app/public/asset-packs/index.json`).
- Оригиналният дизайн от GPT (референция за стила): `app/public/asset-packs/gold/extras/reference.webp` и листовете в `gold/extras/sheets/`.
- Предишни доставки от Codex: `ai-team/data/assets/AT-<номер>/`.
- Банерите на лобито имат свой промпт: `lobby/banners/PROMPT.md`.
- Как Claude вкарва картините: `docs/agents/recipes.md` → „Add or replace a picture in a pack“ и „GPT pictures for a game“.
