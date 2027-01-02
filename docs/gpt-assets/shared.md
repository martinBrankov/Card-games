# Общи асети (всички игри)

Стил: „Злато“ (блокът за стила в [README.md](README.md)). Тези картини се ползват в много игри. Една нова картина тук подобрява всички игри наведнъж.

## ✅ Вече от GPT – скинът „Злато“ (`app/public/asset-packs/gold/`)

Дизайнът на Белот от GPT. Ползват го всички игри с карти, казиното, пъзелите и настолните игри без свой пакет.

| файл | какво | къде се вижда |
|---|---|---|
| `table.webp` | зелено сукно за цял екран | фон в старите пакети |
| `board@2x.webp` | овалната зелена маса в рамка от орех | масата на всички игри със „Злато“ |
| `surround.webp` | дървото около масата | фон около масата |
| `board-wide@2x.webp`, `surround-wide.webp` | същите две, завъртени на 90° (Claude само ги завърта) | широк екран (компютър) |
| `avatar-player@2x.webp` | портрет „Ти“ – млад мъж | долу |
| `avatar-partner@2x.webp` | портрет „Иван“ – мъж с брада | горе / партньор |
| `avatar-left@2x.webp` | портрет „Георги“ – побелял мъж | ляво, ботът във всички игри |
| `avatar-right@2x.webp` | портрет „Елена“ – жена с тъмна коса | дясно |
| `title@2x.webp` | заглавие „БЕЛОТ“ | Белот |
| `menu@2x.webp` | кръгъл бутон меню | всички игри |
| `suit-clubs/diamonds/hearts/spades@2x.webp` | бутони с бои | Белот, 3-5-8 |
| `button-dark@2x.webp`, `button-gold@2x.webp` | тъмен и златен бутон без текст (9-slice) | всички бутони |
| `label@2x.webp` | табелка за име (9-slice) | имена, броячи, заглавия на пъзелите |
| `scoreboard@2x.webp` | табелка за резултат (9-slice) | резултати |
| `card-back@2x.webp` | гръб на картите | всички игри с карти |
| `extras/cards/*.webp` | **11 оригинални лица**: 10♣ 10♦ 9♠ A♣ A♦ A♠ J♣ Q♣ Q♦ K♣ K♥ | от тях Claude направи останалите (виж долу) |

Шах и Табла имат свои пакети, изцяло от GPT. Взимат портретите и бутоните оттук.

## ❌ Липсва – тестето карти (41 лица, направени от Claude)

Скриптът `app/scripts/build-gold-deck.py` сглоби 41 лица от 11-те оригинала. Картинките с числа са подредени с GPT боите. Липсващите фигури са **прекопирани фигури с пребоядисани дрехи**: всички валета са едно лице, дамите и поповете са само два човека. Нужни са истински, различни фигури.

Ползват ги: Белот (7 – A), Сантасе и Черен Петър (9 – A), 3-5-8, Бридж, Война, Блекджек, Бакара, Покер, Холдем, Омаха (всичките 52).

**Формат на картата:** портрет 1024 × 1536. Картата е **5:7** със заоблени ъгли, заема цялата ширина, а горе и долу остава прозрачна ивица. Слонова кост, тънка двойна рамка, класически френски карти като оригиналите. **Тук текстът е позволен:** индексът в двата ъгъла (2 – 10, J, Q, K, A + малка боя). Червено ♥ ♦, черно ♣ ♠.

**Първо (най-видими, сега са копия):**

| код | карта | описание |
|---|---|---|
| `cards/JD` | J♦ | Jack of diamonds: young page in red and gold, holding a halberd, distinct face from J♣ |
| `cards/JH` | J♥ | Jack of hearts: young page in profile with a feathered cap, red and ochre robe |
| `cards/JS` | J♠ | Jack of spades: young page in blue and black, holding a sword upright |
| `cards/QH` | Q♥ | Queen of hearts: queen holding a rose, red and gold gown, different face from Q♣ / Q♦ |
| `cards/QS` | Q♠ | Queen of spades: dark-haired queen holding a sceptre, blue and black gown |
| `cards/KD` | K♦ | King of diamonds: king in profile holding an axe, red and gold robe |
| `cards/KS` | K♠ | King of spades: bearded king holding a sword, blue and black robe |

Двуглави фигури (огледални горе и долу), като оригиналите J♣ Q♣ K♣.

**После – картите с числа и асото (сега са сглобени от Claude):**

`cards/2C` … `cards/9C` (8) · `cards/2D` … `cards/9D` (8) · `cards/2H` … `cards/10H` (9) · `cards/AH` · `cards/2S` … `cards/8S` (7) · `cards/10S`

Описание за всички: *Standard French pip layout for <rank> of <suit>, pips in the classic positions, same paper, border, index lettering and pip shape as the reference cards (10♣, 10♦, 9♠).* A♥: *one large ornate heart in the centre, like A♣ / A♦ / A♠.*

## ❌ Липсва – общи части, които кодът рисува

| код | какво | форма | фон | описание (за GPT) | ползват |
|---|---|---|---|---|---|
| `shared/chip-1` | чип 1 | 1:1 | прозрачен | Casino chip seen from above: white chip with a blue edge pattern (6 stripes on the rim), plain centre inlay (the game prints the value) | Холдем, Омаха, Покер, Бакара, Блекджек |
| `shared/chip-5` | чип 5 | 1:1 | прозрачен | Same chip, red with white rim stripes | същите |
| `shared/chip-25` | чип 25 | 1:1 | прозрачен | Same chip, green with white rim stripes | същите |
| `shared/chip-100` | чип 100 | 1:1 | прозрачен | Same chip, black with gold rim stripes | същите |
| `shared/chip-500` | чип 500 | 1:1 | прозрачен | Same chip, violet with white rim stripes | същите |
| `shared/badge` | кръгъл знак | 1:1 | прозрачен | Small round gold medallion with a raised rim and a plain flat centre (the game writes a number or a letter on it: card count, dealer „Р“) | всички с карти (броячи, раздаващ) |
| `shared/card-slot` | празно място за карта | 2:3 | прозрачен | Empty card place on felt: a thin worn-gold outline of a 5:7 rounded card, faint inner glow, transparent inside | празни купчини, взятки, общите карти |
| `shared/speech-bubble` | балон за реч | 3:2 | прозрачен | Cream parchment speech bubble with a thin gold edge and a short tail at the bottom left; plain middle (9-slice, border about 12 % of the height) | Белот (обяви), Лавровият проход (пълководецът) |
| `shared/stepper-minus` | бутон „−“ | 1:1 | прозрачен | Round dark-green button with a gold rim and a gold minus sign | залози в казиното |
| `shared/stepper-plus` | бутон „+“ | 1:1 | прозрачен | Same round button with a gold plus sign | залози в казиното |
| `shared/title-frame` | празна рамка за заглавие | 3:2 широко | прозрачен | Wide dark-green title plate with gold laurel branches at both ends and a thin gold line, like the „ШАХ“ title but EMPTY (no letters) | Шашки, Маджонг, Дама, Не се сърди, човече (сега там пише код върху рамката на Шах) |
| `shared/turn-glow` | светлина „на ход“ | 1:1 | прозрачен | Soft warm-gold glowing ring (transparent centre) that goes around a round portrait | всички (кой е на ход) |
| `shared/avatar-maria` | портрет „Мария“ | 1:1 | прозрачен | Portrait in the same gold round frame and painting style as the four existing portraits: a woman in her thirties with light-brown hair in a bun, friendly smile – clearly different from Елена | Черен Петър, Руни (сега Мария е с мъжки портрет) |
| `shared/avatar-dealer` | портрет „Крупие“ | 1:1 | прозрачен | Same frame and style: a casino croupier in a dark waistcoat, white shirt and bow tie, neat hair | Блекджек („Крупие“), Бакара („Дилър“) – сега е портретът на Георги |
| `shared/coin` | монетата на Gamuko Coins (🟡 сега временна) | 1:1, 1024 × 1024 | прозрачен | One thick polished gold coin seen straight from the front, a raised beaded rim, in the middle the letters „GO“ in the style of the Gamuko logo (rounded, embossed), warm light from the top left; strong simple silhouette, readable at 24 px; no other text | баланс и магазин; файл `lobby/banners/lobby-coin.webp` (256 × 256) |

## По желание – горната лента на всяка игра

Лентата „‹ Игри · ↻ · 🔊 · ⛶“ над всяка игра е HTML с прости знаци. Ако искаме и тя да е в стила:

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `shell/back` | назад | 1:1 | прозрачен | Small dark-green rounded square button with a gold left chevron |
| `shell/restart` | отначало | 1:1 | прозрачен | Same button with a gold circular arrow |
| `shell/sound-on` | звук | 1:1 | прозрачен | Same button with a gold speaker and sound waves |
| `shell/sound-off` | без звук | 1:1 | прозрачен | Same button with a gold speaker crossed out |
| `shell/fullscreen` | цял екран | 1:1 | прозрачен | Same button with four gold corner arrows |
