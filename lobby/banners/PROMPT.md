# Промпт за банерите на лобито (GPT)

Как се ползва:

1. Отвори нов чат в ChatGPT и постави **целия блок по-долу** веднъж.
2. После пиши само кодовете, един по един: `belot-wide`, `belot-tall`, `bridge-wide`… (по 2 на игра).
3. Запази всяка картинка с името на кода: `belot-wide.png`, `belot-tall.png`… и ми ги върни (папка или zip). Ако имената са други, пак става – ще ги разпозная.
4. Минимумът е по един `-wide` за игра; `-tall` прави вертикалните банери по-хубави (иначе лобито реже хоризонталната картинка).

**Сега (6.12, 23 ч):** всички 32 игри имат и петте вида в пълен размер и лого; лобито има свое лого (`lobby-logo`), а видът „Пъзели“ – своя картина (`puzzles-panorama`). По желание: картини и за другите видове – `cards-panorama`, `casino-panorama`, `board-panorama`, `more-panorama` (2048 × 1024, без текст; лобито пише името на вида върху долния ляв ъгъл).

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

Reply to each code with the image only.
```
