# Промпт за банерите на лобито (GPT)

Как се ползва:

1. Отвори нов чат в ChatGPT и постави **целия блок по-долу** веднъж.
2. После пиши само кодовете, един по един: `belot-wide`, `belot-tall`, `bridge-wide`… (по 2 на игра).
3. Запази всяка картинка с името на кода: `belot-wide.png`, `belot-tall.png`… и ми ги върни (папка или zip). Ако имената са други, пак става – ще ги разпозная.
4. Минимумът е по един `-wide` за игра; `-tall` прави вертикалните банери по-хубави (иначе лобито реже хоризонталната картинка).

**Нови (25.12.2026):** игра 124 – „Супер Заек“ (`super-rabbit`, секция „3D приключения“) – 5 вида банери (`-wide`, `-panorama`, `-square`, `-tall`, `-tower`). ✅ Вкарани и в петте размера.

**Нови (8.12.2026, нощта):** игрите 56–58 – за малки деца (Двойки, Форми, Балони) в новата секция „Деца“ – по 5 вида банери + лого; фонът на секцията `section-kids-panorama` (2048 × 1024, тъмно вечерно небе, без текст, украса само в горните ъгли – балони и животни) и сцената на шапката `header-kids` (два слоя, „Шапката на лобито – поръчка“). Банерите на тези три са **светли и детски** (виж описанията). ✅ Вкарани на 8.12.2026.

**Нови (8.12.2026, късно):** игра 55 – „Плъзни и слей“ (пъзел, в секция „Пъзели“) – 5 вида банери + лого. ✅ Вкарани на 8.12.2026.

**Нови (8.12.2026, вечерта):** игрите 47–54 – строителните (Мостостроител, Земетресение, Рампа, Камион с товар, Кран, Начертай пътя, Верижна машина, Релси) – по 5 вида банери + лого; фонът на новата секция `section-build-panorama` (2048 × 1024, тъмен, без текст, украса само в горните ъгли – греди и болтове) и сцената на шапката `header-build` (два слоя, като другите в „Шапката на лобито – поръчка“). ✅ Вкарани на 8.12.2026.

**Нови (8.12.2026):** игрите 40–46 от казиното (Рулетка, Слот, Колело на късмета, Кено, Бинго, Скратч, Полет) – по 5 вида банери + лого. ✅ Вкарани на 8.12.2026. Секцията „Казино“ вече има фон, а шапката – сцена.

**Нови (7.12.2026, ✅ всички вкарани – последните на 8.12.2026):** игрите 33–39 (с физика: Билярд, Плинко, Аерохокей, Мини голф, Прашка, Сливане, Пинбол) – по 5 вида банери + лого; фонът на новата секция `section-physics-panorama` (като другите секции: 2048 × 1024, тъмен, без текст, украса само в горните ъгли – маса за билярд и пинбол) и сцената на шапката `header-physics` (раздел „Шапката на лобито – поръчка“).

**Сега (6.12, 23 ч):** всички 32 игри имат и петте вида в пълен размер и лого; лобито има свое лого (`lobby-logo`), а всеки вид – фон на раздела си (`section-<вид>-panorama`: cards, casino, puzzles, board, more; 2048 × 1024, тъмен, без текст, украса само в горните ъгли). Нов вид → нов `section-<вид>-panorama`.

**Шапката** (7.12.2026): по една сцена за всяка секция (Карти, Казино, Настолни, Пъзели, Други) + зала, по два слоя, искра и орнамент – 14 картини. Нарисува ги Codex и са вкарани. Шапката показва сцената на секцията на играта в „Препоръчани“. Виж „Шапката на лобито – поръчка“ най-долу.

**Логата** (по желание, за всяка игра): името в златен герб, **прозрачен фон**, около 1536 × 1024, текстът точно като името на играта в лобито („Шашки“, не „Дама“ за шашките; „Дама“ е мелницата). Файл `<код>-logo.png`.

## Размери – 5 вида банери

| вид | код | съотношение | размер (px) | къде се вижда |
|---|---|---|---|---|
| хоризонтален | `<игра>-wide` | 3:2 | 1536 × 1024 | средни хоризонтални плочки (3 × 2), „Препоръчани“ на телефон |
| хоризонтален издължен | `<игра>-panorama` | 2:1 | 2048 × 1024 (поне 1536 × 768) | големия банер (4 × 2), тясната лента (2 × 1), „Препоръчани“ на компютър |
| квадратен | `<игра>-square` | 1:1 | 1024 × 1024 | квадратните плочки (2 × 2, 1 × 1) |
| вертикален | `<игра>-tall` | 2:3 | 1024 × 1536 | вертикалните плочки (2 × 3) |
| вертикален издължен | `<игра>-tower` | 1:2 | 1024 × 2048 (поне 768 × 1536) | високата колона (2 × 4) и тясната вертикална (1 × 2) |

- Ако GPT не може 2:1 или 1:2, нека направи 1536 × 1024 (за `-panorama`) или 1024 × 1536 (за `-tower`), с всичко важно в средната ивица – скриптът я изрязва.
- Задължителни са `-wide` и `-tall`. Без останалите лобито реже най-близката картинка.

Лобито само пише името на играта и само реже картинката за всеки размер, затова в картинките няма текст и важното е в средата.

```text
You are making the game banners for the lobby of a premium mobile game collection (Bulgarian card, casino and board games). I will ask for ONE banner at a time by its code, for example "belot-wide" or "chess-tall". Make every banner as a separate image and follow these rules for the whole series. Never put several banners into one image (no collage, no sheet, no grid of banners): one reply = one image = one banner, at the full size below.

FORMAT
- The code's ending says the shape:
  "-wide" = horizontal 3:2, 1536 x 1024;
  "-panorama" = long horizontal 2:1, 2048 x 1024 (if you can only make 1536 x 1024: keep everything important in the middle band 1536 x 768);
  "-square" = 1:1, 1024 x 1024;
  "-tall" = vertical 2:3, 1024 x 1536;
  "-tower" = long vertical 1:2, 1024 x 2048 (if you can only make 1024 x 1536: keep everything important in the middle band 768 x 1536).
  Same game, same subject in every shape: compose it for that shape (spread sideways for "-panorama", stacked and closer for "-tower").
- Full-bleed illustration that fills the whole canvas: no frame, no border, no rounded corners, no transparent or white margins, no checkerboard.
- NO text of any kind: no letters, words, numbers, titles, logos, signatures or watermarks (the lobby writes the game name itself). Playing cards may show only their normal corner indices and suit pips.
- The lobby crops the same picture into 2:1, 1:2 and square tiles of different sizes. Keep the main subject inside the central area (the middle 60 % of the width and of the height); nothing important near the edges; the background continues naturally to every edge.
- Keep the bottom quarter calmer and darker (soft shadow / vignette, no important detail): the game name is written there in cream-coloured text.
- It must read well as a small thumbnail about 170 px wide: one clear hero subject, strong silhouette, big shapes, high contrast against the background, not cluttered.

STYLE (the same for the whole series)
- Premium, polished mobile-game key art: semi-realistic digital painting, cinematic warm light from the upper left, soft depth of field, rich but not oversaturated colours.
- House look: deep emerald-green felt, dark polished walnut wood, warm gold rims and accents, ivory / cream highlights - a luxury Bulgarian card table. Each game keeps its own world and accent colour (given below), but the lighting, the rendering quality and the gold details tie the series together.
- Playing cards: classic French-suited cards with ivory faces and ornate court figures; the cards named below must have the correct ranks and suits.
- No real people or celebrities, no brands, no casino names or logos.

THE BANNERS (code = <game>-wide, -panorama, -square, -tall or -tower)
1. belot - Belot (Bulgarian trick-taking game for four, 32 cards 7 to Ace): a fan of cards held above green felt, the Jack of hearts and the Nine of hearts in front (the strongest trumps), Ace and Ten behind; on the felt a trick of four cards laid in a cross; gold laurel ornaments on the wooden table rim. Accent: emerald + gold.
2. bridge - Bridge: an elegant club table seen from above at an angle: the dummy's hand laid face up in four neat suit columns, a fan of thirteen cards in the foreground, a leather bidding box with coloured bid cards (blank, no text), a fountain pen on a blank score pad. Accent: navy blue + gold.
3. santase - Santase (Bulgarian "66", 24 cards 9 to Ace): the King and Queen of hearts side by side in the centre (the "marriage"), the talon pile with the trump card turned crosswise under it, two small piles of won tricks. Accent: emerald + warm red.
4. 358 - "3-5-8" (three players, 52 cards): three piles of won tricks of clearly different heights - small, medium and tall - on the felt, three hands of cards coming from three sides, the Ace of spades on top. Accent: emerald + copper.
5. chess - Chess: carved wooden board, an ivory white king and an ebony black king face to face in a dramatic close-up, a toppled pawn, a brass chess clock blurred in the background. Accent: walnut + gold.
6. dama - Draughts (Russian checkers): wooden checkerboard in a low-angle close-up, round ivory and ebony pieces, one crowned king piece with a gold crown in the centre, a capture in progress (a piece jumping over another with a soft light trail). Accent: walnut + ivory.
7. morris - Nine men's morris: an old wooden board with three nested squares and connecting lines inlaid with gold, round white and black stones on the points, three white stones in one line glowing softly (a "mill"). Accent: dark wood + soft gold glow.
8. tabla - Backgammon: an open inlaid wooden backgammon board, ivory and dark checkers on the points, two ivory dice tumbling in mid-air showing a double six, a doubling cube on the bar. Accent: cedar wood + mother-of-pearl.
9. ludo - Ludo ("Don't get angry, man"): a cross-shaped wooden board with red, blue, green and yellow fields, glossy pawns in the four colours, a red pawn knocking a blue one off the track, a die showing six. Accent: the four bright colours on warm wood.
10. battleship - Battleship: a naval chart grid over a deep ocean seen from above, grey warships of different lengths, a white splash where a shot missed and a fiery hit on one ship, a brass targeting reticle. Accent: deep navy + teal + orange fire.
11. mahjong - Mahjong solitaire: a pyramid of stacked ivory tiles with jade-green backs in several layers, two identical tiles lifted and glowing (a matched pair), soft red-lantern light. Accent: jade + ivory + red lacquer.
12. black-peter - Black Peter: a fan of playing cards held in a hand; in the middle one card shows a sleek black cat with golden eyes (the "Black Peter" card) peeking out mysteriously. Accent: black + gold + candle light.
13. blackjack - Blackjack: a casino table with green felt and a gold printed arc (no text), a blackjack hand - Ace of spades and King of hearts -, a dealer's card shoe and neat stacks of chips. Accent: emerald + red and gold chips.
14. baccarat - Baccarat (Punto Banco): an elegant baccarat table in burgundy and gold, two hands of cards side by side (Player and Banker) with one showing a natural nine, tall chip stacks, a dealer's wooden paddle. Accent: burgundy + gold.
15. poker - Five-card draw poker: a hand of five cards fanned showing a full house (three Kings and two Aces), three discarded cards face down, chips in the pot, a smoky vintage card room. Accent: dark green + amber.
16. holdem - Texas Hold'em: five community cards in a row on the felt forming a royal flush in spades, two hole cards lifted at one corner, tall stacks of chips pushed "all in" towards the middle. Accent: emerald + black + gold.
17. omaha - Omaha poker: four hole cards fanned in the foreground, five community cards on the board, a large pot of chips in the middle, a cooler violet-blue accent light so it differs from Hold'em. Accent: deep violet + gold.
18. runes - Runes (an original card game): a dark navy-blue table, glowing rune cards in four colours - amber, mint, violet and rose - with simple symbols: sun, moon, star, wave; one card shows a seal stamp, one an echo of concentric rings; soft magical glow. Accent: navy + the four rune colours.
19. war - War (card game): two face-down decks facing each other, two cards just flipped with the same rank (two Queens) clashing in the middle with a spark, three face-down cards stacked beside each one for the "war". Dynamic and energetic. Accent: red side vs blue side on green felt.
20. laurel-pass - Laurel Pass (Roman tower defence, bright cartoon style like a mobile strategy game): a mountain pass with a winding dirt road and a river, a Roman stone watchtower with archers and a wooden ballista, Celtic warriors with round shields running up the road, a laurel wreath motif, warm afternoon light. Accent: terracotta red + laurel green + gold.
21. associations - "Accords" (an online association game for 3-6 friends with illustrated cards): six dreamy surreal illustrated cards in a fan - a door in the moon, stairs made of clouds, a key shaped like the sun, a tide of paper waves -, two glowing clue tokens, soft gouache / watercolour style, pastel night colours. Accent: indigo + peach + gold.
22. sudoku - Sudoku: a 9 x 9 wooden-framed grid on parchment with ivory and dark digits, a fountain pen and a few pencil marks, one 3 x 3 box glowing gold as it is completed. Accent: parchment + gold.
23. minesweeper - Minesweeper: a grid of raised emerald tiles, some opened on parchment with coloured numbers, a red flag on a tile, a polished black mine with a gold spark beside it. Accent: emerald + red.
24. fifteen - Sliding puzzle (15 puzzle): a 4 x 4 tray of dark-green wooden tiles with gold numbers, one empty place, a tile caught sliding with a soft motion trail. Accent: dark green + gold.
25. jewels - Jewels (match three): glossy cut gems in rows - ruby, emerald, sapphire, topaz, amethyst and a gold star - three rubies in a line bursting into sparkles, a treasure-chest glow. Accent: jewel colours + gold.
26. hangman - Hangman (word game): a small wooden gallows drawn like an elegant chalk sketch, golden letter tiles with Cyrillic letters scattered below (no readable word), a chalkboard feel. Accent: chalk white + gold.
27. reversi - Reversi: a green felt 8 x 8 board with black and white discs, one disc caught mid-flip in the air showing both sides, a gold rim. Accent: emerald + black and ivory.
28. gomoku - Five in a row (gomoku): a pale wooden grid board with black and white stones, five black stones in a diagonal glowing softly. Accent: light wood + ink black.
29. go - Go: a thick kaya-wood board with a 9 x 9 grid, black and white slate-and-shell stones, a hand placing a stone, wooden stone bowls. Accent: warm wood + black and white.
30. mancala - Mancala: a carved wooden mancala board with two rows of pits and large end stores, colourful glass seeds in the pits, seeds being dropped one by one. Accent: walnut + glass colours.
31. ladders - Snakes and ladders: an illustrated 10 x 10 board with numbered squares, golden ladders and friendly green snakes, two pawns and a die. Accent: cream + green + gold.
32. dots - Dots and boxes: golden dots on a dark green board, red and blue lines between them, boxes filled with the colour of who closed them. Accent: emerald + red and blue.
33. billiards - Billiards (eight-ball pool): a pool table from a low dramatic angle, the cue ball just struck and racing towards a tight triangle of colourful balls that is bursting apart, a cue in the foreground, green-shaded lamps above. Accent: emerald cloth + walnut + brass.
34. plinko - Plinko: an upright board of brass pins on burgundy velvet, a glowing gold ball bouncing down through the pins leaving a light trail, a row of enamel prize cups at the bottom (emerald, amber, ruby). Accent: burgundy + gold.
35. air-hockey - Air hockey: a glossy white air hockey table from a low angle, a red puck flying with a motion trail between a red and a blue mallet, soft red and blue neon glows. Accent: ice white + red and blue neon.
36. mini-golf - Mini golf: a sunny garden mini golf hole with a winding green between wooden borders, a small windmill obstacle, a white ball rolling towards the cup with a red flag. Accent: fresh green + sunny gold.
37. slingshot - Slingshot (an original physics game): a wooden slingshot pulled back on a Thracian hill at golden hour, a stone flying towards a tower of wooden, stone and glass blocks with painted ceramic amphorae on it, some blocks tumbling. Accent: sunset orange + terracotta.
38. merge - Merge (drop and merge treasures): an open walnut treasure crate full of round treasures - copper, silver and gold coins, pearls, rubies, sapphires, emeralds - two equal rubies merging into a bigger sapphire with a burst of light, a golden claw above. Accent: walnut + jewel colours + gold.
39. pinball - Pinball: a pinball playfield seen from above at an angle, deep midnight blue with gold art deco ornaments, ruby pop bumpers flashing, a chrome ball shooting up from a flipper with a light trail. Accent: midnight blue + gold + ruby.
40. roulette - European roulette: a polished mahogany roulette wheel seen from a low angle, the ivory ball bouncing between red and black pockets with a light trail, a felt betting layout with stacks of chips blurred behind, a cut-crystal marker on a number. Accent: burgundy + emerald + gold.
41. slots - Slot machine: an art deco brass-and-burgundy slot cabinet with three visible reels showing three golden crowns in a row, coins bursting out of the tray, marquee bulbs glowing. Accent: burgundy + brass + ruby.
42. wheel-of-fortune - Wheel of fortune (a casino money wheel): a big upright wheel with coloured sectors and gold rims, a ruby-tipped gold pointer at the top, the wheel spinning with motion blur, stage curtains and spotlights behind. Accent: emerald + gold + purple.
43. keno - Keno: a brass lottery cage full of ivory balls in the foreground, balls rolling out down a chute, a grid of glowing navy number tiles behind with some lit gold. Accent: midnight navy + gold.
44. bingo - Bingo: two cream bingo cards with ruby ink daubs marking a full line, ivory bingo balls with red rings tumbling, a velvet-curtained hall with chandeliers. Accent: burgundy + cream + gold.
45. scratch - Scratch card: an ornate emerald-and-gold lottery ticket, a gold coin scratching off silver foil to reveal three glittering emeralds, silver flakes flying. Accent: emerald + silver + gold.
46. flight - "Flight" (a crash game for several players): three vintage propeller racing planes - burgundy, royal blue and ivory - climbing steeply into a twilight sky on a glowing gold curve, clouds below, distant mountains. Accent: twilight navy + gold + burgundy.
47. bridge-builder - Bridge builder: a wooden truss bridge with an asphalt deck spanning a river gorge between two rocky cliffs, a yellow flatbed truck driving across it, some beams glowing faintly orange with strain, a red flag on the far side, mountains at golden hour. Accent: walnut + steel red + gold.
48. quake - Earthquake tower: a tall tower of wooden and red steel beams braced with ropes standing on a cracking concrete slab, a copper water tank on its top, dust rising from the shaking ground, a city skyline behind under a dramatic sky. Accent: steel red + walnut + dusty gold.
49. ramp - Ramp jump: a small red car flying high off a wooden ramp over a deep gorge with a river far below, dust trailing from its wheels, the landing bank with a red flag ahead, warm late-afternoon light. Accent: red + sky blue + gold.
50. cargo-truck - Cargo truck: a yellow flatbed truck loaded with stacked wooden crates bouncing over green hills and a swaying wooden plank bridge, one crate tilting off the edge, sunny countryside. Accent: grass green + yellow + walnut.
51. crane - Crane tower: a yellow tower crane swinging an apartment floor block on its hook above a growing tower of perfectly stacked floors, a city far below, clouds around. Accent: crane yellow + brick + sky blue.
52. draw-path - Draw the path: a sheet of lined notebook paper with a bold ink line drawn by a fountain pen, a red ball rolling along the line towards a small golden cup, a few spikes at the bottom. Accent: ivory paper + navy ink + gold.
53. contraption - Chain machine (Rube Goldberg style): a cosy workshop wall with a brass pipe dropping a gold ball onto a tilted wooden plank, a red spring trampoline and a blue fan blowing it on towards a wicker basket. Accent: walnut + brass + red and blue.
54. rails - Rails: a top-down board of square tiles with railway tracks - straights, curves and a crossing - on green meadow, a navy and gold steam locomotive riding the joined track from one small station to another. Accent: meadow green + navy + gold.
55. slide-merge - Slide and merge (an original treasure puzzle): a square walnut tray with burgundy velvet places seen from above at a slight angle, round treasures on it - copper, silver and gold coins, a pearl, amber, jade, a ruby, a sapphire, an emerald, a gold medallion and a radiant diamond orb -, two copper coins sliding into each other with light streaks and a golden burst. Accent: burgundy velvet + walnut + jewel colours + gold.
56. pairs - Pairs (memory game for small children, bright and cute, not the dark club look): square memory cards on a light pastel table, three turned face up showing cute animal faces - a lion cub, a lion cub (the found pair, glowing gold) and a teddy bear -, the others showing blue backs with a gold star; confetti and soft light. Accent: sky blue + sunny yellow + pastel pink.
57. shapes - Shapes (shape sorter for small children, bright): a light birch-wood toy board with holes, chunky painted wooden shapes - red circle, blue square, green triangle, yellow star, pink heart, orange hexagon -, one star floating above its hole about to drop in with a sparkle; cosy playroom. Accent: primary colours + light wood.
58. balloons - Balloons (pop the balloons, for small children, bright): a bunch of shiny party balloons in red, yellow, green, blue, purple and orange rising into a sunny cartoon sky over green hills, one balloon bursting into confetti with a "pop" sparkle (no text). Accent: sky blue + rainbow colours.
59. cannons - Cannonade (an original artillery duel): two old bronze cannons on wooden carriages on two green hills facing each other, one firing with a puff of smoke, an iron cannonball flying in a high arc with a dotted trail, a fresh crater blown into the hillside with earth flying, small gold and crimson pennants behind the cannons, a clear afternoon sky. Accent: grass green + bronze + crimson and gold.
60. pearl-snake - Pearl Snake (an original marble shooter, seen from above): a long snake whose body is a chain of glossy coloured glass pearls - ruby, amber, emerald, sapphire, amethyst and white - winding along a spiral groove carved in mossy temple stone towards a gold bowl of treasure, a round bronze-and-gold launcher in the middle firing a pearl, three pearls of one colour bursting in sparkles, warm jungle-temple light. Accent: emerald + gold + jewel colours.
61. klondike - Klondike patience (the classic solitaire): seven columns of playing cards fanned down on rich green felt, the four foundations at the top with aces and a king, a hand lifting a red queen onto a black king, warm lamp light from above. Accent: felt green + ivory cards + gold.
62. spider - Spider patience (two decks): ten long columns of playing cards fanned down on deep midnight-blue felt, a finished run from king to ace of spades sweeping up to the corner in a golden glow, a delicate gold spider web in the top corner with a small gold spider. Accent: midnight blue + ivory cards + gold.
63. freecell - FreeCell patience (all cards open): eight columns of face-up playing cards on deep claret felt, four free cells at the top holding a few single cards, aces climbing onto the foundations with a gold glow, a small gold key lying on the felt. Accent: claret + ivory cards + gold.
64. pyramid - Pyramid patience: a pyramid of face-up playing cards on warm sand-gold felt, rows overlapping, a queen and an ace lifting away together in a golden glow (they make 13), a king fading out alone, a golden desert pyramid silhouette in the soft background light. Accent: sand gold + ivory cards + deep blue.
65. svara - Svara (the Bulgarian three-card points game): three friends round a green card table in a warm village tavern at night, three cards fanned in a hand – an ace, a king and the seven of clubs glowing as the joker –, a pile of chips in the middle, an oil lamp, a woven red-and-black rug on the wall. Accent: walnut + felt green + gold and red.
66. hearts - Hearts (the trick-taking game where hearts are bad): four hands round a green table, a trick of four cards in the middle, the queen of spades sliding onto it with a dark glow, a few red heart cards scattered like penalty points, a gold moon rising in the soft background light. Accent: deep rose + felt green + gold.
67. spades - Spades (bid your tricks, spades are trumps): two partners across a green table nodding to each other, a trick in the middle won by a gleaming ace of spades, little bid tokens with numbers by each player, a night-blue club with brass lamps behind. Accent: navy + felt green + silver and gold.
68. rummy - Gin Rummy for two: a hand of cards fanned out showing a run of hearts and three kings, another hand laying a card on the discard pile, a stock of face-down cards between them, a brass lamp and a teal 1930s lounge behind. Accent: teal + felt green + brass.
69. macao - Macao (play out your cards first): four friends on a summer veranda at sunset slapping cards onto a pile, a king of hearts landing with a burst of energy, one player holding up a single last card with a grin, grape leaves and string lights. Accent: amber + felt green + red.
70. canasta - Canasta for two: melds of cards laid in neat fans on a green table, a finished canasta of seven kings squared with a gold ring, a red three glowing as a bonus, a woven basket of fruit and a guitar in a warm plum parlour. Accent: plum + felt green + gold.
71. video-poker - Video Poker (Jacks or Better): a glowing vintage video-poker machine screen showing a royal flush of hearts with gold HOLD tags under the cards, a pay table glowing above, coins spilling in the tray, deep blue casino light. Accent: royal blue + gold + red.
72. caribbean-poker - Caribbean Stud Poker: a dealer's five cards with one turned face up across a turquoise felt table, the player's hand fanned with a flush, chips stacked on the ante and the raise circles, portholes showing a tropical sea at sunset. Accent: turquoise + mahogany + gold.
73. hi-lo - Higher or Lower: a big playing card in a spotlight on red velvet, the next card flipping in the air above it, glowing gold arrows pointing up and down, a stack of chips growing beside it. Accent: deep red + gold + ivory.
74. mines - Mines (the casino tile game): a 5 × 5 board of dark green tiles in a wooden frame, a few turned over showing sparkling gold gems, one tile bursting open with a black mine and a puff of orange sparks, a multiplier glowing above, lantern light. Accent: emerald + gold + ember orange.
75. craps - Craps: two ivory dice tumbling through the air over a long green craps table, chips stacked on the pass line, a crowd's hands raised in cheer at the edge, warm casino lights. Accent: casino green + ivory + gold.
76. sic-bo - Sic Bo: three ivory dice under a lifted glass dome on a deep red sic bo table, gold-outlined betting boxes and chip stacks around it, warm lantern-like casino light. Accent: deep red + ivory + gold.
77. lotto - Lotto 6/49: a glass lottery drum spinning under stage spotlights, ivory numbered balls tumbling inside, one ball rising up the gold chute, a ticket with six marked numbers in front. Accent: deep blue + ivory + gold.
78. tic-tac-toe - Tic-tac-toe: a 3 × 3 grid chalked on a teal-painted seaside café table, a gold X and an ivory O pieces on it, a winning diagonal of three gold X glowing, a cup and shells at the edge, soft daylight. Accent: teal + gold + ivory.
79. connect-four - Connect four: an upright navy board with round holes standing on a table, gold and ruby discs in it, one gold disc dropping in from above to finish a glowing diagonal of four, warm lamp light. Accent: navy + gold + ruby.
80. bulls-cows - Bulls and cows: a brass combination padlock with four number dials on a wooden desk, a small gold bull and a cow figurine on either side, a parchment with rows of crossed-out guesses, warm lamp light. Accent: warm brown + brass + parchment.
81. dominoes - Dominoes: a snaking line of ivory dominoes on green café baize, one hand laying the last tile with a click, a glass of tea and a scorepad at the edge, warm evening light. Accent: green baize + ivory + brass.
82. halma - Chinese checkers: a six-pointed wooden star board full of holes, amber and sapphire glass marbles racing across it, one marble mid-hop over another, warm lamp light. Accent: walnut + amber + sapphire.
83. xiangqi - Chinese chess: a light-wood board of points with its river band, round ivory pieces with carved red and black characters, a red chariot sliding across, a teapot and lantern glow at the edge. Accent: lacquer red + ivory + ink black.
84. shogi - Shogi: a thick wooden shogi board on tatami, pentagon pieces with ink characters pointing at each other, one hand placing a captured piece back on the board, paper-lamp light. Accent: kaya yellow + ink black + vermilion.
85. estates - A property race of our own: a square track of Bulgarian town cards with colour bands round a dark-green table, two dice tumbling in the middle, a gold house token and a blue one, small model houses on the cards; no logos or look of any known board game. Accent: green + gold + parchment.
86. word-board - A crossword-tile game of our own: ivory tiles with Cyrillic letters crossing on a dark-green grid with coloured bonus squares, a hand laying the last tile of a word, an open dictionary at the edge; no logos or look of any known word game. Accent: green + ivory + rose.
87. killer-sudoku - Killer sudoku: a parchment sudoku grid split into dashed cages with small sums in their corners, a brass pencil writing a digit, dark crimson leather under it, warm lamp light. Accent: crimson + parchment + brass.
88. kakuro - Kakuro: a parchment cross-sum grid with dark clue squares split by diagonals holding small sums, a fountain pen filling a white cell with a digit, an abacus at the edge, dusk light. Accent: slate blue + parchment + gold.
89. lights-out - Lights out: a square panel of glowing amber lamp tiles at night, a finger pressing one so it and its four neighbours flip between bright and dark, deep blue dusk around. Accent: night blue + amber.
90. word-search - Word search: a parchment square of Cyrillic letters with a few words circled in soft colours, a magnifying glass over one of them, old books at the edge, warm lamp light. Accent: olive + parchment + gold.
91. nonogram - Nonogram: a paper grid with clue numbers along the top and left, half filled in ink so a pixel-art cat is appearing, a brush and an ink stone beside it, lantern light. Accent: plum + ink black + paper.
92. crossword - Crossword: a newspaper crossword half filled with Cyrillic letters in pencil, a cup of coffee steaming beside it, morning window light. Accent: newsprint + coffee brown + gold.
93. five-letters - Five letters: rows of ivory letter tiles on green leather, some glowing gold, some teal, some dark, the last row spelling a Cyrillic word in gold, a brass lamp's light; our own colours, not any known game's. Accent: deep green + gold + teal.
94. crates - A warehouse puzzle of our own: a top-down maze of brick walls and wooden floor, a friendly worker in a blue cap pushing a wooden crate onto a red ring, two crates already glowing gold on theirs. Accent: brick brown + wood + gold.
95. connect-colours - Connect the colours: a dark square board of our own where glowing ribbons of red, blue, green and yellow run between pairs of shining dots, filling every square, one ribbon still being drawn by a trail of light; night-sea indigo around it. Accent: indigo + bright ribbons + gold.
96. liquid-sort - Sort the liquids: a row of tall glass tubes on a walnut shelf in an alchemist's lab, layers of bright coloured liquids, one tube tilted pouring a glowing stream into another, two tubes already full of one colour with corks. Accent: deep teal + bright liquids + gold.
97. jigsaw - Jigsaw puzzle: a half-finished jigsaw of a bright Bulgarian mountain village on a wooden table, loose pieces with real tabs scattered around, one piece lifted in the air about to click into place with a small golden glint, warm lamp light. Accent: plum + warm wood + gold.
98. tangram - Tangram: seven polished lacquered wooden pieces (two big triangles, a medium and two small ones, a square, a parallelogram) in jewel colours, five of them already forming a running fox silhouette on a dark board, two floating in to finish it, warm lamp light. Accent: lacquer red + jewel colours + gold.
99. islands - Bridges between islands: small round green islands with sandy rims in a turquoise sea seen from above, each with a carved wooden number sign, joined by straight wooden plank bridges (some doubled), one bridge being laid with a golden glint, gulls. Accent: turquoise + sand + gold.
100. falling-blocks - Falling blocks of our own: a tall dark well with a gold rim where shapes made of glowing gem squares (ruby, sapphire, emerald, topaz) fall and stack, one full row bursting into golden light, a night-indigo sky around; not the look of any known game. Accent: indigo + gem colours + gold.
101. block-puzzle - Block puzzle of our own: a square board of dark velvet cells in a gold frame, gem squares (ruby, emerald, sapphire, topaz) filling it, a full row bursting into golden light, three gem pieces waiting in a tray below, one lifted by an invisible hand; not the look of any known game. Accent: teal + gem colours + gold.
102. bubbles - Bubbles of our own: a honeycomb of glossy coloured bubbles hanging from a gold-trimmed ceiling over an evening lake, a brass launcher below shooting a bubble that bounces off a side wall, a cluster of three bursting into sparkles while loose ones fall; not the look of any known game. Accent: evening blue + glossy colours + gold.
103. snake - A snake of our own: a friendly green snake with a gold-scaled back curling across a chequered garden lawn seen from above towards a shiny red apple, a blue gem glinting nearby, hedges and stones at the edges, morning light; not the look of any known game. Accent: lawn green + apple red + gold.
104. bricks - Bricks of our own: a wall of coloured glazed bricks (blue, purple, gold) in a gold frame being broken by a glowing white ball, pieces and sparks flying, a gold paddle below catching a falling capsule, a night courtyard behind; not the look of any known game. Accent: navy + glazed colours + gold.
105. table-tennis - Table tennis: a blue table with white lines and a net seen at a low angle in a warm hall, an orange ball flying over the net with a motion trail, a red paddle swinging in from the near side (no hand visible), soft spotlights; no brands, no people. Accent: table blue + paddle red + gold.
106. bowling - Bowling: a polished wooden lane in a retro neon-lit hall, a glossy blue ball crashing into ten white pins with red stripes, pins flying in a burst, warm reflections on the wood; no brands, no people. Accent: wood + neon blue/pink + gold.
107. darts - Darts: a classic dartboard on a dark green pub wall lit by a brass lamp, three darts with red flights just landed in the treble twenty, a chalk score board beside it, warm glow; no brands, no people. Accent: pub green + board red/cream + gold.
108. basketball - Basketball: an orange ball arcing through the air into a hoop with a white net in an empty spotlit hall, the net swishing, golden sparks, a glossy wooden floor below; no brands, no teams, no people. Accent: arena blue + ball orange + gold.
109. penalties - Penalties: a floodlit goal at night seen from behind the penalty spot, a white ball flying into the top corner, a keeper in yellow diving the wrong way, the net bulging, sparks of light; no brands, no clubs, no real people. Accent: pitch green + floodlight white + gold.
110. curling - Curling: two polished granite stones (red and yellow handles) gliding on shining ice towards a blue-white-red target, one curling with a faint frosty trail, a broom resting at the edge, a warm wooden hall behind; no brands, no people. Accent: ice blue + stone red/yellow + gold.
111. archery - Archery: a target of gold, red, blue, black and white rings on a straw boss in a meadow at golden hour, three arrows with red fletching in the gold, one more arrow flying in with a light trail, a wind flag fluttering, pines behind; no brands, no people. Accent: meadow green + target gold/red + gold.
112. fishing - Fishing: a small wooden boat on a misty mountain lake at dawn, a rod bent over the water, a big pike breaking the surface with a splash, a red-and-white float, fish shadows below in clear water; no brands, no people's faces. Accent: lake teal + dawn pink + gold.
113. flappy - A flying swallow of our own: a dark-blue swallow darting through a gap between two old stone columns with gold caps on a fortress hill at dusk, a gold coin glinting in the gap, warm orange-blue sky; not the look of any known game (no green pipes, no yellow birds). Accent: dusk blue + stone + gold.
114. space-shooter - A space shooter of our own: a small dark-navy fighter with a polished gold edge firing gold bolts up at violet crystal probes with pink cores, a big teal guardian ship with one red eye looming above, a violet nebula and stars; not the look of any known game (no pixel aliens, no rows of invaders). Accent: deep navy + violet + gold.
115. runner - An endless run of our own: a young red fox leaping over a mossy stump on a forest path in autumn at dusk, red and gold trees, a low warm sun, acorns and one glowing gold leaf in the air; not the look of any known game (no temples, no trains, no pixel dinosaurs). Accent: autumn orange + red + gold.
116. colouring - Colouring (a colouring book for small children, bright and cute): an open colouring book on a light table, a picture of a little house and a sun half coloured in bright red, yellow and green, round paint pots and chunky crayons around it, a small hand-drawn star and a few paint splashes; soft light, no text. Accent: crayon rainbow + cream paper + gold.
117. alphabet - Alphabet (the Bulgarian alphabet for small children, bright and cute): big chunky wooden letter blocks А, Б, В in red, yellow and blue stacked on a light table, a cute picture card of a yellow bus beside them, a glowing gold star above; soft light; the only letters are the three on the blocks. Accent: primary colours + cream + gold.
118. counting - Counting (for small children, bright and cute): a cute ginger kitten, a puppy and a chick sitting in a row on a cream mat with three shiny balloons above them, a big wooden abacus with colourful beads beside them, a small gold star; soft light; no numbers and no text. Accent: sunny yellow + sky blue + gold.
119. maze - Maze (a garden maze for small children, bright and cute): a small garden maze of soft green trimmed hedges seen from above at a slant, sandy paths, a cute white bunny walking along a glowing gold trail towards a big shiny gold star in the far corner, flowers and a butterfly; soft light; no text. Accent: hedge green + sand + gold.
120. animal-sounds - Animal sounds (for small children, bright and cute): a cute cow, a puppy, a kitten and a rooster in a sunny cartoon farmyard in front of a red barn, colourful speech bubbles with musical notes floating above them (no words), a big gold speaker-shaped flower horn; soft light; no text. Accent: barn red + sunny yellow + gold.
121. kids-jigsaw - A jigsaw for small children (bright and cute): four big chunky puzzle pieces with round tabs coming together on a light table into a picture of a smiling sun over a red barn and a green meadow, one piece hovering just above its place with a sparkle; soft light; no text. Accent: sunny yellow + sky blue + gold.
122. snooker - Snooker: a full-size snooker table from a low dramatic angle under a long lamp canopy, the cue ball rolling towards a tight triangle of red balls with the pink and the black just behind it, the other colours on their spots in soft focus, a slim cue in the foreground, a dark championship hall around. Accent: bright snooker green + mahogany + warm lamp light.
123. sky-bridges - Sky Bridges: floating islands made of cubes above a sea of soft clouds at golden hour, moss on top and stone underneath, a small explorer built of blocks (goggles, teal jacket, orange scarf, a pick in hand) laying a plank bridge from one island to the next, glowing cyan crystals on the islands, a golden beacon glowing on the farthest island; an original blocky world, no characters, blocks or logos of any existing game. Accent: sky blue + moss green + warm gold.
124. super-rabbit - Super Rabbit: a cream-coloured cartoon rabbit superhero in a black eye mask, a black suit with a gold belt and a short black cape, leaping over a grassy floating ledge in a sunny forest with a waterfall and blue mountains, a sparkling blue crystal just above his paw, bright carrots around, a grumpy purple horned forest ogre below; an original character, not resembling any existing game or brand. Accent: leaf green + sky blue + carrot orange.

Reply to each code with the image only.
```

## Шапката на лобито – поръчка (7.12.2026)

Мартин: „шапката на лобито не ми харесва, искам няколко различни картини в тематиката, които да се сменят с фенси анимации; асетите трябва да са фенси“.

**Как работи шапката** (`lobby/src/view/Masthead.ts`, сцените в `lobby/data/lobby.json` → `header`): над табовете е цялата ширина на екрана (телефон ≈ 390 × 290, компютър ≈ 1280 × 360). **Всяка секция има своя сцена.** Шапката показва сцената на секцията, от която е играта в първия банер („Препоръчани“): казино игра → `casino`, настолна → `board`, карти → `cards`, пъзел → `puzzles`, „Други“ → `quest`. Залата (`hall`) е за секция без своя сцена. Нова секция → нова сцена със същия код (`header-<id на секцията>-back/front`). Сцените се сменят с: златен кръг, който се отваря от логото; 3D ленти; наклонен лъч светлина; зуум. През това време сцената бавно се движи (Ken Burns), предметите отпред долитат с пружина и леко се носят, проблясват златни искри, а по логото „Игри“ минава отблясък. Логото стои долу в средата.

**Всяка сцена е от два слоя:**

- `-back` – самата сцена, непрозрачна, на цялото платно;
- `-front` – само главните предмети на сцената, на **същото платно, с прозрачен фон**. Слагат се върху сцената и се движат отделно от нея (дълбочина, паралакс, долитане).

**Доставено:** Codex ги нарисува на 7.12.2026 (в арт деко стил) направо в `lobby/banners/`; вкарани са. Сцена без своя картина може да взима панорамата на игра (`fallback` в `lobby.json`).

| код | файл | какво | размер | фон |
|---|---|---|---|---|
| `lobby/header-hall-back` | `header-hall-back.png` | Зала на клуба (първата сцена) | 2048 × 1024 (или 1536 × 1024) | цял |
| `lobby/header-hall-front` | `header-hall-front.png` | предметите на залата | същото | прозрачен |
| `lobby/header-cards-back` | `header-cards-back.png` | Карти | 2048 × 1024 | цял |
| `lobby/header-cards-front` | `header-cards-front.png` | предметите | същото | прозрачен |
| `lobby/header-casino-back` | `header-casino-back.png` | Казино | 2048 × 1024 | цял |
| `lobby/header-casino-front` | `header-casino-front.png` | предметите | същото | прозрачен |
| `lobby/header-board-back` | `header-board-back.png` | Настолни игри | 2048 × 1024 | цял |
| `lobby/header-board-front` | `header-board-front.png` | предметите | същото | прозрачен |
| `lobby/header-puzzles-back` | `header-puzzles-back.png` | Пъзели | 2048 × 1024 | цял |
| `lobby/header-puzzles-front` | `header-puzzles-front.png` | предметите | същото | прозрачен |
| `lobby/header-quest-back` | `header-quest-back.png` | Приключения (Други) | 2048 × 1024 | цял |
| `lobby/header-quest-front` | `header-quest-front.png` | предметите | същото | прозрачен |
| `lobby/header-physics-back` | `header-physics-back.png` | Физика (секцията на игрите с физика) | 2048 × 1024 | цял |
| `lobby/header-physics-front` | `header-physics-front.png` | предметите | същото | прозрачен |
| `lobby/header-build-back` | `header-build-back.png` | Строене (секцията на строителните игри: мост, кран, камион) | 2048 × 1024 | цял |
| `lobby/header-build-front` | `header-build-front.png` | предметите (греди, болтове, количка) | същото | прозрачен |
| `lobby/section-solitaire-panorama` | `section-solitaire-panorama.png` | фонът на секцията „Пасианси“ и сцената ѝ в шапката (❌ чака GPT; засега е копие на `section-cards-panorama`): a quiet evening card table for one player, a solitaire layout of gold-framed cards in cascading columns on deep blue felt, one warm lamp, no people, no text, calm dark centre | 2048 × 1024 | цял |
| `lobby/section-build-panorama` | `section-build-panorama.png` | фонът на секцията „Строене“ | 2048 × 1024 | цял |
| `lobby/spark` | `spark.png` | златна искра | 1024 × 1024 | прозрачен |
| `lobby/divider` | `divider.png` | златен орнамент под шапката | 1536 × 1024, „3:2 широко“ | прозрачен |

**Внасяне (Claude):**

1. `python3 -I lobby/scripts/import_art.py header ai-team/data/assets/gpt/lobby` – прави `header-<сцена>-panorama.webp` / `-front.webp` (2:1; задната картина и предметите се режат еднакво), `lobby-spark.webp` и `lobby-divider.webp`.
2. `python3 lobby/scripts/small.py`.
3. В `lobby.json` → `header` махни `fallback` на сцените, които вече имат свои картини. Ако трябва, нагласи `focus`.

### Текст за Codex

```text
Нарисувай картините на шапката на лобито по lobby/banners/PROMPT.md → „Шапката на лобито – поръчка“: 14 картини – по една сцена за всяка секция на лобито (cards = Карти, casino = Казино, board = Настолни, puzzles = Пъзели, quest = Други) и обща сцена hall, всяка от 2 слоя (back и front), плюс искра и орнамент. Сцената на секцията трябва веднага да казва коя е секцията. Ползвай английския блок „Header style“ от същия раздел и описанията на сцените в него. Рисувай истински картини с ImageGen, не фигури с код. Всеки front е на същото платно и в същия кадър като своя back, с истински прозрачен фон, и съдържа само предметите, описани за него. Шестте сцени са една серия: еднаква светлина отгоре вляво, едно и също качество, златни детайли. Запиши ги като ai-team/data/assets/gpt/lobby/<файл> (header-hall-back.png, header-hall-front.png, …, spark.png, divider.png) и добави README.md със списък: код, размер в px, какво е. Не пипай други файлове и не прави commit.
```

### Header style (за GPT – постави веднъж, после кодовете един по един)

```text
You are painting the animated header of the lobby of a premium mobile game collection (Bulgarian card, casino, board and puzzle games). The header shows one SCENE at a time and changes scenes with cinematic transitions; the lobby's gold crest logo with the word "Игри" is laid over the lower middle by the app. Every scene comes as TWO separate images: "-back" (the scene) and "-front" (its hero objects on a transparent background, which the app floats in front of the scene, flies in and moves in parallax). I will ask for ONE image at a time by its code. One reply = one image; never a sheet or collage.

FORMAT - BACK ("lobby/header-<scene>-back")
- 2048 x 1024 (2:1). If you can only make 1536 x 1024: keep everything important in the middle band 1536 x 768.
- Full-bleed painting to every edge, opaque. NO text, letters, numbers, logos or watermarks anywhere (playing cards may show only their corner indices and pips).
- Phones show only the middle two thirds of the width, computers only the middle 60 % of the height: keep the scene's interest inside the middle two thirds of the width and between 15 % and 80 % of the height; the rest continues the scene naturally.
- The lower middle (middle third of the width, from 45 % to 90 % of the height) is where the logo sits: keep it calm - a soft warm glow, table surface or haze, no important detail there.
- The bottom 12 % gets darker (it melts into the page). Strong depth: a sharp middle ground, a softly blurred background with warm bokeh lights.
- The back must NOT contain the hero objects of its front (they are painted separately); it is the stage they float in front of.

FORMAT - FRONT ("lobby/header-<scene>-front")
- The SAME canvas size and framing as its back (2048 x 1024, or 1536 x 1024 if the back was), a REAL transparent background (alpha), no checkerboard, no ground, no background colour.
- Only the hero objects described for that scene, crisp and highly detailed, lit like the back (warm key light from the upper left, gold rim light), with a soft shadow of their own only where they touch each other.
- Place them where the back leaves room: in the upper half and to the LEFT and RIGHT of the middle (roughly 18-40 % and 60-82 % of the width); never in the logo area (lower middle third). Objects may be tilted and caught in motion (cards fanning, chips flying, dice tumbling) - they will float.

STYLE (the whole series)
- Premium, polished mobile-game key art, semi-realistic digital painting, cinematic warm light, rich but not oversaturated colours, a touch of magic sparkle.
- House look: deep emerald felt, dark polished walnut, warm gold rims and filigree, ivory highlights - a luxury Bulgarian game club at night. Each scene has its own accent colour (below), the gold and the lighting tie them together.
- No real people, no faces, no hands, no brands, no casino names.

SCENES
1. hall - "Welcome to the club". BACK: the grand hall of a luxurious game club at night seen from the entrance: rows of emerald card tables fading into the distance, gold chandeliers, walnut panelling, arched windows with a deep blue night, warm golden bokeh, a soft golden glow in the middle where the logo will be. Accent: emerald + gold. FRONT: on the left a fan of five ornate playing cards (Ace of spades, King of hearts, Queen of diamonds, Jack of clubs, 10 of hearts) tilted and spreading; on the right a gold chess king and two ivory dice tumbling in the air.
2. cards - Card games. BACK: close-up of an emerald felt card table whose gold-rimmed edge curves across the picture, brass table lamps and candles glowing in the dark background, a few cards lying face down on the felt. Accent: emerald + candle gold. FRONT: on the left a fanned hand of five cards of clubs (Jack, 9, Ace, 10, King of clubs) floating; on the right a deck with its top card flipping up (Queen of hearts) and three gold coins in the air.
3. casino - Casino. BACK: a velvet crimson casino room, a roulette wheel and crystal chandeliers softly blurred behind a glossy blackjack table edge with a gold arc (no text). Accent: crimson + gold. FRONT: on the left two translucent red dice tumbling (showing five and six); on the right tall stacks of casino chips (gold, red, black, ivory) with two chips flying off the top.
4. board - Board games. BACK: a walnut study by a glowing fireplace, a polished chess board in perspective with its pieces softly out of focus, an open backgammon board at the side. Accent: walnut + fire orange. FRONT: on the left a gold chess king and an ivory knight standing tall; on the right a pair of ivory dice and two draughts pieces (one ivory, one ebony with a gold crown) standing on edge.
5. puzzles - Puzzles. BACK: a teal-blue scholar's desk at night under a brass lamp: old maps, a puzzle grid sheet with no readable numbers, a fountain pen, a magnifying glass, faint constellations in the dark window. Accent: teal + brass. FRONT: on the left three glowing faceted gems (emerald, ruby, sapphire) with small sparkles; on the right three ivory mahjong tiles with jade-green backs and bamboo / dot motifs (no characters) floating at angles.
6. quest - Adventures. BACK: a twilight landscape: a laurel-wreathed Roman stone gate on a mountain pass to the left, a calm sea with a distant warship silhouette to the right, a violet-gold sky with the first stars. Accent: violet + gold. FRONT: on the left three glowing rune cards (amber, teal and violet, with simple sun / moon / star symbols) floating in a fan; on the right a golden laurel wreath and a brass spyglass.
7. physics - Physics games. BACK: a game room at night where physical games meet: the edge of a pool table with brass lamps on the left, a glowing pinball cabinet on the right, a soft golden glow in the middle. Accent: emerald + midnight blue + gold. FRONT: on the left a white cue ball and two striped pool balls flying; on the right a chrome pinball and a gold plinko ball bouncing, with light trails.
8. kids - Games for small children. BACK: a bright, magical children's playroom at dusk: a big window with a soft blue evening sky and the first stars, toy shelves with plush animals, a warm lamp glow in the middle. Accent: sky blue + sunny yellow + gold. FRONT: on the left a bunch of shiny balloons (red, yellow, blue) drifting up; on the right a plush lion cub and a few chunky wooden toy shapes (star, heart) tumbling.

EXTRAS
- "lobby/spark": one four-pointed golden glint star, long thin rays and a soft warm glow, centred, symmetric, on a REAL transparent background, 1024 x 1024; nothing else.
- "lobby/divider": an ornate gold filigree divider for the bottom edge of the header: a long thin horizontal ornament - a small central jewel knot (an emerald in gold) with symmetric scrolls and laurel leaves thinning out towards both ends - lying across the middle of a 1536 x 1024 canvas with transparent space above and below; REAL transparent background.

Reply to each code with the image only.
```
