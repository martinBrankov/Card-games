# Portfolio review 2026-12-23: what is played most, what we lack

Martin asked: „Направи анализ какви игри са най-играни и какво ни липсва в портфолиото“.

**Our own data:** we cannot rank our own games yet. Only online games with a person are logged (`platform.matches`: chess, Belot through operators); the 140 single-player games send nothing. So „most played“ below is the market, from public reports (sources at the end; figures are estimates by the trackers and do not always agree).

## Our catalog (140 games, lobby kinds)

| kind | games |
|---|---|
| Карти | 17 – Belot, Santase, Bridge, 3-5-8, War, Svara, Hearts, Spades, Rummy, Macao, Canasta, Black Peter, Runes; patience: Klondike, Spider, FreeCell, Pyramid |
| Казино | 21 – Hold'em, Omaha, Poker, Video poker, Caribbean, Baccarat, Blackjack, Roulette, 2 slots, Flight (crash), Mines, Plinko, Hi-Lo, Craps, Sic bo, Lotto 6/49, Keno, Bingo, Scratch, Wheel |
| Пъзели | 26 – sudoku family, word games, sort / colours / tangram / jigsaw, block puzzle, falling blocks, bubbles, jewels, mahjong, 2048 … |
| Настолни | 21 – chess, tabla, draughts, ludo, go, reversi, morris, mancala, domino, xiangqi, shogi, estates, word board, battleship … |
| Физика / спорт | 23 · 3D приключения 13 · Строене 8 · Деца 9 · Други 2 |

Breadth is unusual for one platform: most of the market's top formats are already here (see „Already covered“). The real gaps are a few **regional card and tile games**, three **growing puzzle subgenres**, **.io multiplayer**, and **what keeps players coming back** (statistics, daily goals, progression, leaderboards).

## What is played most (market)

- **Mobile casual: puzzle is the largest and growing genre.** Block Blast was the most downloaded game of 2025 (≈ 356 M installs). The fastest-growing puzzle subgenres are **Block**, **Sort** (Magic Sort, Hexa Sort; ≈ $280 M, +176 % in 2025) and **Screw** (Screw Jam); **tile / triple match** keeps growing (tile match +28 % downloads, **mahjong solitaire +189 %**). Match-3 is still half of puzzle spending (Royal Match, Royal Kingdom); Merge-2 gave ≈ 60 % of puzzle's revenue growth.
- **Solitaire: record downloads** (347 M in 2024, best month ever in April 2025); the money is in **TriPeaks** (Disney Solitaire, Tiki Solitaire, Solitaire Grand Harvest); classic Klondike has the downloads.
- **Web portals (HTML5, our medium).** Poki's popular list: Subway Surfers, Chess, four **.io multiplayer** games in the top 30 (Cryzen.io, Paper.io 2, kingsclash.io, Aquapark.io), dress-up / decorating, Blocky Blast, Snake 2048, Stickman Hook, Level Devil, Solitaire, driving. CrazyGames' headline titles: Shell Shockers, Agar.io, Uno Online, Geometry Dash, Moto X3M, Smash Karts, GeoGuessr, Hangman.
- **Casino:** slots lead everywhere; blackjack leads the tables (US); roulette is widely played. **Crash games** are the growth story (≈ 35 % of mobile casino sessions by one estimate; Aviator holds most of it); **instant games** – Chicken Road (Slot of the Year at the G Gate Awards 2025), Plinko, Mines. Bulgaria: online gambling ≈ €0.56–0.82 bn a year, slots first, live dealer growing, players like **classic slot themes and jackpots**.
- **Regional cards and boards:** **Durak** tops Eastern European card charts; **Belot** is strong in Bulgaria and Moldova (bridge-belot is a social phenomenon in Bulgaria); **Okey** (tile rummy) leads Turkey; **Ludo** and **chess** top the board charts.

## Already covered (checked game by game, 23.12.2026)

Martin, after the first version: „предлагаш игри, които ги имаме“. Every suggestion was checked against the `game.json` and the code of all 140 games. These market formats we **already have**:

| market format | our game |
|---|---|
| Block Blast (block puzzle) | Блоков пъзел 10 × 10 |
| Sort (Magic Sort, water / ball sort) | Сортирай течностите |
| Match-3 **with levels and goals** | Скъпоценности (a target and 20 moves per level, each level harder) |
| Merge (Suika) and 2048 | Сливане, Плъзни и слей |
| Mahjong solitaire | Маджонг |
| Subway Surfers (three lanes) | Горски спринт 3D |
| Geometry Dash / one-button runner | Безкрайно бягане, Летящо птиче |
| Moto X3M / physics driving | Камион с товар (6 roads, stars), Екстремен офроуд 3D |
| Uno | Макао |
| Hangman, Wordle | Бесеница, Дума от 5 букви (with a streak) |
| Crash (Aviator) | Полет (up to three planes, on our server) |
| Mines, and the **same math as Chicken Road and Tower** (step by step, the multiplier grows, cash out) | Мини |
| Plinko, Hi-Lo, Keno, Scratch, Wheel | Плинко, По-висока / по-ниска, Кено, Скратч, Колело на късмета |
| A **classic fruit slot** (cherries, lemons, bells) | Слот (5 reels, 10 lines) |
| Online party game in rooms | Съзвучия (3–6, code or link) |

**Wrong in the first version:** „Jewels has no levels“ (it has them; it lacks only special gems and obstacles); the instant-casino row (Chicken Road / Tower = Мини, Limbo = Полет, the classic slot = Слот); „a 2D moto racer“ and „a one-button platformer“ (covered by the games above); hexa sort as a top-10 game (the Sort genre is covered; hexa sort is only another variant of it).

## What we really lack, by priority

Priority = market size × fit with the platform × effort (reuse of what exists). None of these is in the catalog (checked by name, rules and code).

| # | game | why | reuse |
|---|---|---|---|
| 1 | **Бридж-белот** | Bulgaria's own card game, the social one; our strongest local differentiator. We have Белот (2 × 2, to 151) and contract Бридж, not this | Belot's rules, bot, table, online server |
| 2 | **Дурак** | #1 card game in Eastern European charts; simple, quick rounds, 2–4 players | Hand, TrickArea, card kit |
| 3 | **TriPeaks (пасианс „Три върха“)** | the top-grossing solitaire format; we have Klondike, Spider, FreeCell, Pyramid, not TriPeaks | SolitaireTable, Pyramid's rules |
| 4 | **Тройки / tile match** (three alike into a tray of 7) | the strongest mahjong-like trend; our Маджонг takes pairs from a pyramid, not triples into a tray | Mahjong's tiles and board |
| 5 | **Винтчета (screw puzzle)** | fastest-growing puzzle subgenre beside Sort and Block (the two we have) | new component |
| 6 | **Окей (Rummikub)** | Turkey and the Turkish-speaking players in Bulgaria; tile rummy (our Руми is gin rummy with cards) | Rummy rules, a tile rack (Word board's LetterRack) |
| 7 | **An .io territory game** (Paper.io type) on our server | .io multiplayer is a third of the web portals' top lists; our Змия is single-player | server/ (like Flight), PhysicsField |
| 8 | **Генерал / Yahtzee** | the dice game of the app stores; our dice games are casino (Зарове = craps, Сик бо) | Dice component |
| 9 | **Викторина на български** („Стани богат“ format) | trivia is a portal category we lack; our word games are puzzles, not questions | Modal, kit buttons; questions as data |

Smaller, Martin's call: **dress-up / decorating** (big on Poki; outside our current audience – the kids' games are colouring, shapes, puzzles), **Stickman Hook**-type swing game, **hexa sort** as a second sort game.

## Improve what we have (not new games)

- **Скъпоценности:** special gems for 4 and 5 in a row (striped, bomb), obstacles (ice, crates) and a level map – what Royal Match has beyond levels.
- **Маджонг:** only one layout (Пирамида, `mahjong/layouts.ts`); add turtle, fortress, bridge and others.
- **Слот:** a jackpot (Bulgarian players like jackpots), maybe a 3-reel mode.
- **Пасианси / Судоку / Дума от 5 букви:** a board of the day, the same for everyone (Wordle effect); Дума от 5 букви already counts a streak, but its word is random.

## What the winners have and we do not (not games)

1. **Statistics of our own** – no analytics on the site; only rated online games are logged (`platform.matches`). An event per game start / finish / time played, so the next review ranks our games, not the market's.
2. **More online games** – online today: Шах and Белот (with bot-players), Съзвучия, Полет. Not yet: Сантасе, Табла, Бридж, Бридж-белот.
3. **Daily goals** – a daily sudoku / crossword / word / mahjong board with streaks (see above).
4. **Progression** – the building games (Мостостроител, Рампа, Релси, Земетресение, Верижна машина, Камион с товар), Скъпоценности, Цветен квадрат (120 tasks), Стрелки 3D and Бутни сандъците have levels; the big ones (Блоков пъзел, Сортирай течностите, Балончета, Маджонг, Судоку, Падащи блокчета) are endless or by difficulty. Hundreds of levels with stars is what keeps puzzle players.
5. **Tournaments and leaderboards** – none yet; records are kept only on the device. Weekly rankings per game; ratings already exist for the online players.

## Sources

- PocketGamer.biz, [The most downloaded mobile games of 2025](https://www.pocketgamer.biz/the-most-downloaded-mobile-games-of-2025); [puzzle in 2026](https://www.pocketgamer.biz/the-mobile-games-market-in-2026-why-puzzle-is-growing-while-the-market-declines/); [puzzle 44 % of casual earnings](https://www.pocketgamer.biz/puzzle-accounts-for-44-of-casual-mobile-earnings-in-h1-2026/); [solitaire publishers](https://www.pocketgamer.biz/why-are-the-worlds-top-games-publishers-making-solitaire-games-and-has-playtika-already-won)
- games.gg, [Top mobile games of 2025 by downloads](https://games.gg/news/top-mobile-games-of-2025-by-downloads/); Mobidictum, [AppMagic casual games report 2025](https://mobidictum.com/appmagic-casual-games-report-2025-summary/)
- AppMagic, [New Puzzle Order: Sort, Block, Screw](https://appmagic.rocks/blog/new-puzzle-order-sort-block-screw); Naavik, [niche subgenres in puzzle](https://naavik.co/digest/how-niche-subgenres-are-reshaping-the-mobile-puzzle-market/)
- Sensor Tower, [top solitaire games revenue Q3 2025](https://sensortower.com/blog/2025-q3-unified-top-5-solitaire%20games-revenue-us-600abc3f241bc16eb850508a); Appfigures, [Disney Solitaire vs Candy Crush Solitaire](https://appfigures.com/resources/insights/candy-crush-solitaire-vs-disney-solitaire-mobile-market)
- [Poki popular games](https://poki.com/en/popular-games) (read 23.12.2026), [CrazyGames](https://www.crazygames.com)
- Casino: [A Bet A Technology 2025](https://abeta.co.uk/news/most-popular-online-casino-games-2025), [The Plaid Horse: crash and instant games](https://www.theplaidhorse.com/2026/09/18/the-rise-of-crash-and-instant-games-in-online-casinos-2/), [Business of iGaming: US market](https://www.businessofigaming.com/most-popular-games-us-market/), [SiGMA: InOut Games](https://sigma.world/play/games/inout/)
- Bulgaria: [Capital: Bulgaria's gambling industry](https://www.capital.bg/en/business/2026/11/23/4982172_inside_bulgarias_multibillion-euro_gambling_industry/), [Novinite: online casino market](https://www.novinite.com/articles/232874/Putting+the+Online+Casino+Market+in+Bulgaria+under+a+Microscope), [iGamingToday: Bulgaria report](https://www.igamingtoday.com/bulgaria-igaming-market-research-report/)
- Cards / boards: [Apple card charts, Moldova](https://apps.apple.com/md/charts/iphone/card-games/7005), [Apple card charts, Turkey](https://apps.apple.com/tr/iphone/charts/7005), [Pagat: card games in Turkey](https://www.pagat.com/national/turkey.html), [Apple board charts, Bulgaria](https://apps.apple.com/bg/charts/iphone/board-games/7004), [Belot.BG](https://apps.apple.com/us/app/-/id961576733)
