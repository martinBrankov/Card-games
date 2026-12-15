# Казино: Тексас холдем, Омаха, Покер, Бакара, Блекджек · Рулетка, Слот, Колело на късмета, Кено, Бинго, Скратч, Полет

Стил: „Злато“ ([README.md](README.md)). Всички пет ползват масата, портретите, бутоните и табелките от „Злато“ (✅ GPT). Общото за тях, е в [shared.md](shared.md):

- **чипове** `shared/chip-1`, `-5`, `-25`, `-100`, `-500`;
- **бутони „−“ / „+“** `shared/stepper-minus`, `shared/stepper-plus` за залога;
- `shared/card-slot` (празни места за карти), `shared/badge` (броячи на тестетата), лицата на картите (41).

## Тексас холдем (`holdem`) · пакет `gold`

✅ **GPT:** маса, 4 портрета, бутони, табелки за статус („малък блинд“, „пас“).

✅ **В играта (Codex, AT-24):** `ai-team/data/assets/AT-24/dealer.png`, `small-blind.png`, `big-blind.png` – кръгли знаци с латински „D“, „SB“, „BB“.

✅ **Доставено на 15.12.2026.** Холдем запазва своите три маркера. Новият знак „Д“ е в Омаха и Покер.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `casino/dealer-button` | бутон на раздаващия | 1:1 | прозрачен | Ivory dealer puck seen from above with a thin gold ring and a plain top (the game writes „Д“ on it) |

Файловете от AT-24 се копират без промяна в `gold/games/holdem/` със същите имена. В Gold ролите са `holdemDealer`, `holdemSmallBlind` и `holdemBigBlind` съответно. Играта премества маркерите според раздаването и обявените блиндове.

Плюс общите: чипове, ±, `shared/card-slot` за петте общи карти.

## Омаха (`omaha`) · пакет `gold`

✅ **GPT:** маса, портрети, бутони, табелки.

✅ **Доставено на 15.12.2026:** `casino/dealer-button` (същият като в Холдем) и общите: чипове, ±, `shared/card-slot` (петте празни места на масата са в Gold).

## Покер (`poker`) · пакет `gold`

✅ **GPT:** маса, портрети, бутони, табелки.

✅ **Доставено на 15.12.2026:**

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `casino/card-pick` | знак „за смяна“ | 1:1 | прозрачен | Small round gold seal with a dark-green check mark, put on a card the player chose to exchange |

Плюс общите: чипове, ±, `casino/dealer-button`.

## Бакара (`baccarat`) · пакет `gold`

✅ **GPT:** маса, бутони, табелки („Играч“, „Банкер“, „Баланс“).

✅ **Доставено на 15.12.2026** (полета с осветена рамка за избрания залог):

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `baccarat/bet-spot` | поле за залог | 3:2 широко | прозрачен | Betting area printed on green felt: rounded rectangle with a thin gold double line, plain inside (the game writes „Играч 1:1“…); 9-slice |
| `baccarat/bet-spot-on` | избрано поле | 3:2 широко | прозрачен | Same area glowing warm gold, as when a bet is placed on it |
| `shared/avatar-dealer` | портрет „Дилър“ | | | виж [shared.md](shared.md) |

Плюс общите: чипове, ±, `shared/card-slot` + `shared/badge` („Тесте“ / „Изиграни“).

## Блекджек (`blackjack`) · пакет `gold`

✅ **GPT:** маса, бутони, табелки.

✅ **Доставено на 15.12.2026:** `shared/avatar-dealer` („Крупие“) и общите: чипове, ±, `shared/card-slot`, `shared/badge`.

## Видео покер (`video-poker`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

На екрана на пъзелите: таблица с плащанията, пет карти от златното тесте ✅, бутони. Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `video-poker/background` | `backgroundVideoPoker` | фон | 2:3 | цял | A row of glowing vintage video-poker machines in a dim casino at night for a phone screen, deep blue and gold light, the screens soft and out of focus at the edges; calm and darker in the middle (the cards and the pay table lie over it) |
| `video-poker/title` | `videoPokerTitle` | заглавие „ВИДЕО ПОКЕР“ | 3:2 широко | прозрачен | The title plate with the words „ВИДЕО ПОКЕР“ in the gold style of the other titles, a royal flush of five small cards fanned behind it |

## Карибски покер (`caribbean-poker`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

На екрана на пъзелите: петте карти на крупието и твоите (златното тесте ✅), бутони. Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `caribbean-poker/background` | `backgroundCaribbeanPoker` | фон | 2:3 | цял | A Caribbean cruise-ship casino at dusk for a phone screen: deep teal and turquoise light through round portholes showing a calm sea and palm silhouettes, polished mahogany and brass; calm and darker in the middle (the cards lie over it) |
| `caribbean-poker/title` | `caribbeanPokerTitle` | заглавие „КАРИБСКИ ПОКЕР“ | 3:2 широко | прозрачен | The title plate with the words „КАРИБСКИ ПОКЕР“ in the gold style of the other titles, a small palm leaf and five fanned cards behind it |

## По-висока / по-ниска (`hi-lo`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

На екрана на пъзелите: една голяма карта, серията под нея (златното тесте ✅), бутони. Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `hi-lo/background` | `backgroundHiLo` | фон | 2:3 | цял | A dark red velvet casino table seen from above for a phone screen, a soft spotlight in the upper middle, two faint gold arrows (up and down) embossed in the corners; calm and darker in the middle (a big card lies over it) |
| `hi-lo/title` | `hiLoTitle` | заглавие „ПО-ВИСОКА · ПО-НИСКА“ | 3:2 широко | прозрачен | The title plate with the words „ПО-ВИСОКА · ПО-НИСКА“ in the gold style of the other titles, a gold up arrow and down arrow on its sides |

## Мини (`mines`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Полето 5 × 5 ползва картините на Миночистач ✅ (табла, плочка, отворена плочка, мина, избухнала мина). Ново: фонът, заглавието и камъкът на чистата плочка.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `mines/background` | `backgroundMines` | фон | 2:3 | цял | A treasure hunter's dark wooden table in a lantern-lit mine tunnel for a phone screen: rough rock walls, warm lantern light, a few gold nuggets and an old fuse in the corners; calm and darker in the middle (the field lies over it) |
| `mines/title` | `casinoMinesTitle` | заглавие „МИНИ“ | 3:2 широко | прозрачен | The title plate with the word „МИНИ“ in the gold style of the other titles, a small black mine with a lit fuse and a cut gem on its sides |
| `mines/gem` | `casinoMinesGem` | камъкът на чиста плочка | 1:1 | прозрачен | A sparkling cut gold-yellow gem seen from above, filling the canvas, readable at 40 px (the game shows it on an open safe tile – not wired yet: a ◆ is drawn now) |

## Зарове (`craps`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Заровете са на Змии и стълби ✅ (`die1`–`die6`). Ново: фонът и заглавието (и по желание сукно с маркировка на залозите).

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `craps/background` | `backgroundCraps` | фон | 2:3 | цял | A busy craps table seen from above for a phone screen: green felt with faint gold lines of the PASS LINE and FIELD areas at the edges (no readable words), a stack of chips and a stick in a corner, warm casino light; calm in the middle (the dice land there) |
| `craps/title` | `crapsTitle` | заглавие „ЗАРОВЕ“ | 3:2 широко | прозрачен | The title plate with the word „ЗАРОВЕ“ in the gold style of the other titles, two ivory dice showing 6 and 1 on its sides |

## Сик бо (`sic-bo`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Заровете са на Змии и стълби ✅ (`die1`–`die6`). Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `sic-bo/background` | `backgroundSicBo` | фон | 2:3 | цял | A sic bo table seen from above for a phone screen: deep red felt with faint gold outlines of the betting boxes at the edges (no readable words), a small glass dice shaker with a gold lid in a corner, warm casino light; calm in the middle (the dice land there) |
| `sic-bo/title` | `sicBoTitle` | заглавие „СИК БО“ | 3:2 широко | прозрачен | The title plate with the words „СИК БО“ in the gold style of the other titles, three small ivory dice on its sides |

## Лото 6 от 49 (`lotto`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Дъската и топките са на Кено ✅ (`kenoFrame`, `kenoTile*`, `kenoBall`). Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `lotto/background` | `backgroundLotto` | фон | 2:3 | цял | A lottery draw studio for a phone screen: a deep blue stage with soft spotlights, a clear glass drum full of ivory numbered balls blurred at the top edge, gold light dots along the floor; dark and calm in the middle (the ticket goes there), no readable words |
| `lotto/title` | `lottoTitle` | заглавие „ЛОТО 6/49“ | 3:2 широко | прозрачен | The title plate with the words „ЛОТО 6/49“ in the gold style of the other titles, two small ivory lottery balls on its sides |

## Седемте нови (8.12.2026) · пакет `gold`

Нарисувани от GPT (ImageGen) и вкарани в игрите (`app/scripts/game-packs/import.py` → `gold/games/<игра>/`). Папките на доставката: `ai-team/data/assets/gpt/<папка>/` (Полет е в `plane-multiplayer/`).

| игра | id | ✅ GPT (роли) |
|---|---|---|
| Рулетка | `roulette` | `rouletteWheel`, `rouletteFelt`, `rouletteBall`, `rouletteChip`, `rouletteDolly`, `rouletteTitle`, `backgroundRoulette` |
| Слот | `slots` | `slotsCabinet`, `slotsCherry`, `slotsLemon`, `slotsBell`, `slotsStar`, `slotsDiamond`, `slotsCrown`, `slotsSpin`, `slotsTitle`, `backgroundSlots` |
| Колело на късмета | `wheel-of-fortune` | `wheelOfFortuneWheel`, `…Hub`, `…Pointer`, `…Panel`, `…Spin`, `…Glint`, `wheelOfFortuneTitle`, `backgroundWheelOfFortune` |
| Кено | `keno` | `kenoFrame`, `kenoBall`, `kenoTileIdle`, `kenoTileSelected`, `kenoTileHit`, `kenoTitle`, `backgroundKeno` |
| Бинго | `bingo` | `bingoFrame`, `bingoBall`, `bingoCell`, `bingoDaub`, `bingoWin`, `bingoTitle`, `backgroundBingo` |
| Скратч | `scratch` | `scratchTicket`, `scratchFoil`, `scratchCoin`, `scratchClover`, `scratchStar`, `scratchGem`, `scratchTitle`, `backgroundScratch` |
| Полет | `flight` | `flightPlayer`, `flightRivalBlue`, `flightRivalIvory`, `flightContrail`, `flightCloud`, `flightPanel`, `flightTitle`, `backgroundFlight` |

✅ **Банерите и логата в лобито** са от GPT (8.12.2026; игрите 40–46 в `lobby/banners/PROMPT.md`). По желание, ако Мартин иска още по-богат вид:

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `scratch/symbol-coin` | четвърти символ (сега е монетата-стъргалка) | 1:1 | прозрачен | A stack of three gold coins with an emerald inlay, same style as the clover / star / gem symbols |
| `slots/symbol-seven` | седмица (ако се добави жокер) | 1:1 | прозрачен | A ruby-red lucky seven with a gold bevelled edge, art deco, same style as the other symbols |


## Samurai Eclipse · samurai ✅

Gold pack, games/samurai. GPT art delivered and wired in the game and casino lobby.

| Code | Shape | Art |
|---|---|---|
| samurai0 – samurai5 | transparent square | ✅ Six polished poker ranks, 9 through A |
| samurai6 – samurai9 | transparent square | ✅ Folding fan, kitsune mask, jade dragon, samurai helmet |
| samurai10 – samurai11 | transparent square | ✅ Gold sun Wild and blue lotus Scatter |
| samuraicastle, samurailake | landscape | ✅ Castle at sunset and moonlit shrine |
| samuraiportrait, samuraititle | landscape, transparent wordmark | ✅ Masked portrait for lobby, gilded title |
| samuraiwarrior, samuraipalm | transparent square, landscape | ✅ Unmasked face and layered armor atlas, matching hand and bracer for the animated 3D character |
| samuraiweave | square 2 × 2 | ✅ Red lamellar, patterned silk, leather and hair textures for the full-body animation stage |
