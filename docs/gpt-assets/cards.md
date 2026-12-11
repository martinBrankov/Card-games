# Игри с карти: Белот, Сантасе, 3-5-8, Бридж, Война, Черен Петър, Руни

Стил: „Злато“ ([README.md](README.md)), освен **Руни** – тя има свой свят (виж долу). Тестето, чиповете, знакът за брояч, празните места и балонът са общи: [shared.md](shared.md).

## Белот (`belot`) · пакет `gold`

✅ **GPT:** масата, дървото около нея, 4 портрета, заглавие „БЕЛОТ“, меню, бутони с бои ♣ ♦ ♥ ♠, бутони (тъмен / златен), табелки за имена и резултат, гръб на картите, 11 оригинални лица.

❌ **Липсва (общо, в [shared.md](shared.md)):**

- 41 лица на карти: от тях Белот ползва J♦ J♥ J♠ Q♥ Q♠ K♦ K♠, A♥ и 7 – 10 на всички бои;
- `shared/speech-bubble` – балон за обявите („Пас“, „Всичко коз“…), сега е нарисуван с код;
- `shared/badge` – знакът „Р“ (раздаващ) до портрета;
- `shared/turn-glow` – светлината около портрета на играча на ход.

Нищо само за Белот.

## Сантасе (`santase`) · пакет `gold`

✅ **GPT:** масата, портретите, бутонът „Затвори“, табелките, гърбът, оригиналните лица.

❌ **Липсва (общо):** лицата 9 – A, които не са оригинали (J♦ J♥ J♠ Q♥ Q♠ K♦ K♠, 9♣ 9♦ 9♥, 10♥ 10♠, A♥); `shared/card-slot` за празните купчини „Взятки“; `shared/badge` за броя карти в талона.

## 3-5-8 (`358`) · пакет `gold`

✅ **GPT:** масата, портретите, бутоните с бои, бутоните, табелките (задачите „0/8“).

❌ **Липсва (общо):** всичките 41 неоригинални лица (играта е с 52 карти); `shared/badge` за знака „Р“.

## Бридж (`bridge`) · пакет `gold`

✅ **GPT:** масата, портретите (Север / Изток / Запад / Ти), бутоните (наддаването е с текст върху тях), табелките.

❌ **Липсва (общо):** 41 лица; `shared/badge` („Р“ и броячи).

**По желание:**

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `bridge/vulnerable` | знак „в зона“ | 1:1 | прозрачен | Small red lacquer shield with a gold rim, plain centre – marks the side that is vulnerable |

## Война (`war`) · пакет `gold`

✅ **GPT:** масата, табелките, бутоните, гърбът.

❌ **Липсва (общо):** 41 лица; `shared/card-slot`; `shared/badge` (26 карти в тестето).

**По желание** (сега при война няма нищо, само текст):

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `war/clash` | искра при равни карти | 1:1 | прозрачен | Bright golden spark / clash flash with a few short light rays, for the moment two equal cards meet |

## Черен Петър (`black-peter`) · пакети `gold` + `black-peter`

✅ **GPT:** масата, портретите, бутоните, табелките (от „Злато“).

🟡 **Плоско (Codex, с код):** `black-peter/black-peter-face.png` – лицето на картата „Черен Петър“: черна котка и вграден надпис „ЧЕРЕН ПЕТЪР“ / „ЧП“.

❌ **Липсва:**

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `black-peter/face` | картата „Черен Петър“ | 2:3 | прозрачен | Playing card in exactly the same paper, border and corners as the gold deck (5:7, rounded): in the centre a sleek black cat with golden eyes sitting in an oval gold frame, a few gold stars; in both corners, instead of an index, a small black cat head. No words. |
| `shared/avatar-maria` | портрет „Мария“ | | | виж [shared.md](shared.md) – сега Мария е с мъжки портрет |

Плюс общите: лицата 9 – A, `shared/badge` (броят карти до всеки играч).

## Свара (`svara`) · пакет `gold` – ❌ поръчано (11.12.2026), 🟡 временни от Claude

Българската игра на точки с три карти срещу Георги и Мария: масата, портретите, бутоните и картите са на златния скин ✅. Ново: само тематичният фон.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `svara/background` | `backgroundSvara` | фон | 2:3 | цял | A cosy Bulgarian village tavern at night for a phone screen, seen from a little above: dark walnut wood, a warm oil-lamp glow, a woven red-and-black rug pattern at the edges, a few chips and three playing cards on a side table in the corner; calm and dark in the middle (the green card table lies over it) |

## Сърца (`hearts`) · пакет `gold` – ❌ поръчано (11.12.2026), 🟡 временни от Claude

Взятки за четирима: масата, портретите, бутоните и картите са на златния скин ✅. Ново: само тематичният фон.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `hearts/background` | `backgroundHearts` | фон | 2:3 | цял | An elegant card room in deep rose and burgundy for a phone screen: velvet walls with a faint pattern of small gold hearts, warm lamp light from the upper left, a dark polished floor; calm and darker in the middle (the green card table lies over it) |

## Пика (`spades`) · пакет `gold` – ❌ поръчано (11.12.2026), 🟡 временни от Claude

Взятки по двойки: масата, портретите, бутоните и картите са на златния скин ✅. Ново: само тематичният фон.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `spades/background` | `backgroundSpades` | фон | 2:3 | цял | A night-blue gentlemen's card club for a phone screen: dark navy panelled walls with a faint pattern of small silver spades, brass lamps glowing warmly, a deep blue carpet; calm and darker in the middle (the green card table lies over it) |

## Руми (`rummy`) · пакет `gold` – ❌ поръчано (11.12.2026), 🟡 временни от Claude

Джин руми за двама: масата, портретите, бутоните и картите са на златния скин ✅. Ново: само тематичният фон.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `rummy/background` | `backgroundRummy` | фон | 2:3 | цял | A cosy 1930s lounge in deep teal and brass for a phone screen: a teal wallpaper with a faint art-deco pattern, a brass floor lamp glowing warmly, a leather armchair edge in a corner; calm and darker in the middle (the green card table lies over it) |

## Макао (`macao`) · пакет `gold` – ❌ поръчано (11.12.2026), 🟡 временни от Claude

Изхвърляне на картите за четирима: масата, портретите, бутоните и картите са на златния скин ✅. Ново: само тематичният фон.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `macao/background` | `backgroundMacao` | фон | 2:3 | цял | A lively summer veranda at sunset for a phone screen: warm amber light, wooden beams with a string of small lights, a vine with grape leaves in the corners, a few scattered playing cards on a side bench; calm and darker in the middle (the green card table lies over it) |

## Канаста (`canasta`) · пакет `gold` – ❌ поръчано (11.12.2026), 🟡 временни от Claude

Канаста за двама: масата, портретите, бутоните и картите са на златния скин ✅ (комбинациите са малки карти от тестето). Ново: само тематичният фон.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `canasta/background` | `backgroundCanasta` | фон | 2:3 | цял | A warm South-American style parlour in plum and gold for a phone screen: patterned plum wallpaper, a woven basket („canasta“) of fruit and a guitar in the corners, soft lamp light; calm and darker in the middle (the green card table lies over it) |

## Клондайк (`klondike`) · пакет `gold` – ❌ поръчано (11.12.2026), 🟡 временни от Claude

Пасиансът на сукно: седем колони, тесте и четири места горе. Картите са златното тесте (✅). Ново: фонът, празното място за карта (общо за всички пасианси) и заглавието.

**Сега:** 🟡 фонът и празното място са временни от Claude (`placeholders.py klondike`); заглавието е табела с текст.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `klondike/background` | `backgroundKlondike` | фон | 2:3 | цял | A rich dark-green card-table felt seen from straight above for a phone screen: fine felt texture, a soft warm light in the upper middle, darker towards the edges, a thin gold inlay line round the edge, a few faint gold corner ornaments; calm and even in the middle (seven columns of cards lie on it) |
| `solitaire/slot` | `solitaireSlot` | празно място за карта | 5:7 | прозрачен | An empty place for a playing card on the felt: a rounded rectangle exactly the shape of the gold deck's cards, slightly darker than the felt, a thin gold edge and a faint inner line, nothing in the middle (the game writes A / K / ↻ on it) |
| `klondike/title` | `klondikeTitle` | заглавие „КЛОНДАЙК“ | 3:2 широко | прозрачен | The title plate with the word „КЛОНДАЙК“ in the gold style of the other titles, a few playing cards fanned behind it |

## Паяк (`spider`) · пакет `gold` – ❌ поръчано (11.12.2026), 🟡 временни от Claude

Пасиансът с две тестета: десет колони малки карти (златното тесте ✅, празното място `solitaire/slot` – от Клондайк). Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `spider/background` | `backgroundSpider` | фон | 2:3 | цял | A deep midnight-blue card-table felt seen from straight above for a phone screen: fine felt texture, a soft light in the upper middle, darker edges, a thin gold inlay line round the edge and a delicate gold spider-web ornament in two corners only; calm and even in the middle (ten columns of cards lie on it) |
| `spider/title` | `spiderTitle` | заглавие „ПАЯК“ | 3:2 широко | прозрачен | The title plate with the word „ПАЯК“ in the gold style of the other titles, a small gold spider hanging from one corner on a thread |

## Свободна клетка (`freecell`) · пакет `gold` – ❌ поръчано (11.12.2026), 🟡 временни от Claude

Пасиансът с открити карти: осем колони, четири свободни клетки и четири места горе (златното тесте ✅, празното място `solitaire/slot` – от Клондайк). Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `freecell/background` | `backgroundFreecell` | фон | 2:3 | цял | A deep claret / burgundy card-table felt seen from straight above for a phone screen: fine felt texture, a soft light in the upper middle, darker edges, a thin gold inlay line round the edge, small gold key ornaments in the corners; calm and even in the middle (eight columns of cards lie on it) |
| `freecell/title` | `freecellTitle` | заглавие „СВОБОДНА КЛЕТКА“ | 3:2 широко | прозрачен | The title plate with the words „СВОБОДНА КЛЕТКА“ in the gold style of the other titles, a small open gold birdcage door or key motif |

## Пирамида (`pyramid`) · пакет `gold` – ❌ поръчано (11.12.2026), 🟡 временни от Claude

Пасиансът с двойки за 13: пирамида от 28 карти и тесте (златното тесте ✅, празното място `solitaire/slot` – от Клондайк). Ново: фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `pyramid/background` | `backgroundPyramid` | фон | 2:3 | цял | A warm sand-gold card-table felt seen from straight above for a phone screen: fine felt texture, a soft light in the upper middle, darker edges, a thin gold inlay line round the edge, faint Egyptian-style gold corner ornaments; calm and even in the middle (a pyramid of cards lies on it) |
| `pyramid/title` | `pyramidTitle` | заглавие „ПИРАМИДА“ | 3:2 широко | прозрачен | The title plate with the word „ПИРАМИДА“ in the gold style of the other titles, a small golden pyramid behind it |

## Руни (`runes`) · пакет `runes` – **свой стил** – ✅ готово

Свят: тъмносиня маса, нощно небе, магически светещи карти в 4 цвята – **кехлибар (I)**, **мента (II)**, **виолетово (III)**, **розово (IV)**. Шест символа: Слънце, Луна, Звезда, Вълна, Печат, Ехо.

*Style for these codes: magical card game on a dark navy table at night; cards of dark navy paper with a glowing coloured border and a luminous symbol in the middle; soft magical glow, small sparkles, polished mobile-game painting (not flat vector).*

✅ **GPT** (7.12.2026, пакет `runes`, скрипт `app/scripts/game-packs/import.py`): всичките 34 кода по-долу. Това са 24-те лица и гърбът, масата, 4-те портрета, двата бутона, табелката и кръгчето за бройката. Плоските карти на Codex с вградени думи са махнати.

Как ги ползва играта: картите в ръката са 76 px широки на телефона, тестето и откритата карта – 104 px (5 : 7). Затова символът трябва да е голям и ясен, а цветът да се познава от пръв поглед. Портретите са кръгове 44 px, бройката карти е малко кръгче (около 22 px) с цифра, която пише играта.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `runes/<цвят>-<символ>` × 24 | лицата | 2:3 | прозрачен | Rune card 5:7, rounded corners. Colour: amber / teal (mint) / iris (violet) / rose. Symbol: sun / moon / star / wave / seal (a wax-seal stamp) / echo (concentric rings). The colour's Roman numeral (I amber, II teal, III iris, IV rose) small in two opposite corners – the ONLY text allowed. Codes: `runes/amber-sun`, `runes/amber-moon` … `runes/rose-echo`. The symbol fills about half of the card and reads at 76 px wide; all 24 are one set (same paper, border, glow) |
| `runes/back` | гръб | 2:3 | прозрачен | Card back: dark navy with a silver border and four small glowing stars in the four colours arranged in a diamond, no words |
| `runes/table` | фон | 2:3 | цял | Dark navy table / night sky background with faint constellation lines and a subtle radial glow in the middle, calm (cards and text go on top) |
| `runes/avatar-player` `-georgi` `-maria` `-ivan` | 4 портрета | 1:1 | прозрачен | Four portraits in a round silver frame with a faint rune glow, the same painting style as the gold portraits (`app/public/asset-packs/gold/avatar-*@2x.webp`): you – young man; Георги – grey-haired man with a beard (as in the gold portraits); Мария – woman with light-brown hair; Иван – bearded young man. Face and shoulders, readable at 44 px |
| `runes/badge` | бройка карти | 1:1 | прозрачен | Small round token of dark navy enamel with a thin silver-amber rim and a faint glow, plain face (the game writes the number) |
| `runes/button` | бутон | 3:2 широко | прозрачен | Navy rounded button with a thin silver-teal glowing edge, plain middle (9-slice) |
| `runes/button-main` | главен бутон | 3:2 широко | прозрачен | Same button glowing warm amber (main action „Тегли“) |
| `runes/plate` | табелка | 3:2 широко | прозрачен | Navy plate with a silver edge for names and „Твой ход“, plain middle (9-slice) |
