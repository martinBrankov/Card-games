# The queue of new games (Martin, 11.12.2026)

Martin: „Започвай да ги правиш всички под ред; след всяка почивай по 15 мин и продължи със следващата.“
The list is the one Claude gave him on 11.12.2026 (games we did not have), in its order. Work on **one game at a time**:
build it completely (the recipe „Add a game“: logic + sim, factory, game, placeholders + GPT order, lobby, docs),
commit, push, wait for the deploy, reply to Martin in the reply format with the four links, mark it ✅ here, then
schedule the next one **15 minutes later** (a one-shot `CronCreate` with the prompt
„Продължи със следващата игра от docs/agents/game-queue.md“). A new session that finds this file: continue with the
first ⏳ line.

Rules for all of them: original games of a genre – no names, characters, art or look of a specific existing game
(the names below are the genre's own or Bulgarian generic names); every picture is a placeholder by Claude, ordered
from GPT (`docs/gpt-assets/`); reuse a component when one fits, write a general one when it does not (a solitaire
table serves Клондайк, Паяк, Свободна клетка, Пирамида).

⚡ = most parts exist already.

## Карти
1. ✅ ⚡ Пасианс „Клондайк“ (`klondike`) – 11.12.2026, new component `SolitaireTable`
2. ✅ ⚡ Паяк (`spider`) – 11.12.2026
3. ✅ ⚡ Свободна клетка (`freecell`) – 11.12.2026
4. ✅ ⚡ Пирамида (`pyramid`) – 11.12.2026
5. ✅ ⚡ Свара (`svara`) – 11.12.2026 (one clear version of the folk rules)
6. ✅ Сърца (Дама пика) (`hearts`) – 11.12.2026
7. ✅ Пика (`spades`) – 11.12.2026
8. ✅ Руми / Джин руми (`rummy`) – 11.12.2026 (gin rummy for two)
9. ✅ Макао (`macao`) – 11.12.2026 (one clear version of the folk rules)
10. ✅ Канаста (`canasta`) – 11.12.2026 (for two, the twos wild; new component `MeldRow`)

## Казино
11. ✅ ⚡ Видео покер (`video-poker`) – 11.12.2026
12. ✅ ⚡ Карибски покер (`caribbean-poker`) – 11.12.2026
13. ✅ ⚡ По-висока / по-ниска карта (`hi-lo`) – 11.12.2026
14. ✅ ⚡ Мини (`mines`) – 11.12.2026
15. ✅ Зарове (`craps`) – 11.12.2026 (pass, don't pass, field)
16. ✅ Сик бо (`sic-bo`) – 11.12.2026 (small / big, numbers, any triple)
17. ✅ Лото 6 от 49 (`lotto`) – 11.12.2026 (6 balls + a bonus, prizes 2–6)

## Настолни
18. ✅ ⚡ Морски шах (`tic-tac-toe`) – 11.12.2026 (vs Мира, minimax; `StoneBoard` gained `shadow` and square glow in cells)
19. ✅ ⚡ Четири в редица (`connect-four`) – 11.12.2026 (vs Георги, negamax; new component `DropBoard`)
20. ✅ ⚡ Бикове и крави (`bulls-cows`) – 11.12.2026 (3 / 4 / 5 digits)
21. ✅ Домино (`dominoes`) – 11.12.2026 (draw game to 100; new components `DominoLine`, `DominoHand`)
22. ✅ Китайска дама (`halma`) – 11.12.2026 (for two; new component `PegBoard`)
23. ✅ Китайски шах (`xiangqi`) – 11.12.2026 (perft-checked rules, alpha-beta bot; new component `PointBoard`)
24. ✅ Шоги (`shogi`) – 11.12.2026 (perft-checked incl. drops; `PointBoard` cells + pentagons)
25. ✅ Игра с имоти (`estates`) – 11.12.2026 (our own 24-space track; new component `TrackBoard`)
26. ✅ Думи на дъска (`word-board`) – 11.12.2026 (our own board, letters and ~1400-word dictionary; new components `LetterGrid`, `LetterRack`)

## Пъзели
27. ✅ ⚡ Убийствено судоку (`killer-sudoku`) – 11.12.2026 (cages in `CellGrid`, a sum solver)
28. ✅ ⚡ Какуро (`kakuro`) – 11.12.2026 (clue cells in `CellGrid`, generated unique puzzles)
29. ✅ ⚡ Изгаси светлините (`lights-out`) – 11.12.2026 (exact GF(2) solver for the hint)
30. ✅ ⚡ Търсене на думи (`word-search`) – 11.12.2026 (`CellGrid` sweep / swipe; Бесеница's themes)
31. ✅ Японски кръстословици (`nonogram`) – 12.12.2026 (our pictures + line-solvable patterns; new component `NonogramBoard`)
32. ✅ Кръстословица (`crossword`) – 12.12.2026 (our clue list; generated grids)
33. ✅ Дума от 5 букви (`five-letters`) – 12.12.2026 (our look and lists; `LetterPicker` near / pickTried)
34. ✅ Бутни сандъците (`crates`) – 12.12.2026 (our 12 solver-checked rooms; new component `RoomBoard`)
35. ✅ Свържи цветовете (`connect-colours`) – 12.12.2026 (a new puzzle every time from a random path through every square; new component `LineBoard`)
36. ✅ Сортирай течностите (`liquid-sort`) – 12.12.2026 (random deals kept when the solver solves them; new component `TubeRack`)
37. ✅ Пъзел с парчета (`jigsaw`) – 12.12.2026 (real tabbed pieces cut by masks; 8 pictures – lobby banners on loan until GPT draws its own; new component `JigsawTable`)
38. ✅ Танграм (`tangram`) – 12.12.2026 (pieces on a lattice, quarter turns; generated figures checked by quarter-cells; new component `TangramBoard`)
39. ✅ Мостове между острови (`islands`) – 12.12.2026 (grown networks kept when the solver finds one solution; new component `IslandBoard`)
40. ✅ Падащи блокчета (`falling-blocks`) – 12.12.2026 (our own well 9 × 16 and pieces of 3–5 squares; new component `BlockWell`)
41. ✅ Блоков пъзел 10 × 10 (`block-puzzle`) – 12.12.2026 (our pieces and look; deals with one piece that fits; new component `BlockGrid`)
42. ✅ Балончета (`bubbles`) – 12.12.2026 (our look; the flight traced in the pure rules; new component `BubbleField`)

## Аркадни и физика
43. ✅ ⚡ Змия (`snake`) – 12.12.2026 (our look; wrap / walls / stones; new component `SnakeField`)
44. ✅ ⚡ Тухлички (`bricks`) – 12.12.2026 (our 8 stages; own pure physics shown on `PhysicsField`)
45. ✅ ⚡ Тенис на маса (`table-tennis`) – 12.12.2026 (top-down, the ball's height as a lift over its shadow; own pure flight on `PhysicsField`)
46. ✅ Боулинг (`bowling`) – 12.12.2026 (pins in the shared physics `World`; pure scoring with the tenth frame)
47. ✅ Дартс (`darts`) – 12.12.2026 (301 / 501, double out, a shaking aim; new component `DartBoard`)
48. ✅ Баскетбол (`basketball`) – 12.12.2026 (a 60 s shoot-out; the slingshot throw in the shared physics `World`)
49. ✅ Дузпи (`penalties`) – 12.12.2026 (shoot and keep against Ники; metres on the goal plane; new component `PenaltyGoal`)
50. ✅ Кърлинг (`curling`) – 12.12.2026 (stones in the shared physics `World`, curl and sweeping; a bot that searches its throw)
51. ✅ Стрелба с лък (`archery`) – 12.12.2026 (hold to draw, a swaying sight, wind; new component `ArcheryRange`)
52. ✅ Риболов (`fishing`) – 12.12.2026 (cast, strike in the bite's window, a tension fight; new component `FishingLake`)
53. ✅ Летящо птиче (`flappy`) – 12.12.2026 (our swallow and fortress columns, coins, moving gaps; new component `FlyerField`)
54. ✅ Космически стрелец (`space-shooter`) – 12.12.2026 (our gold-edged ship, crystal probes, meteors, a warden every fifth wave, pickups; new component `ShooterField`)
55. ✅ Безкрайно бягане (`runner`) – 12.12.2026 (a fox in an autumn forest: jump, air jump, duck under branches, acorns and gold leaves; new component `RunnerTrack`)

## За деца
56. ✅ Оцветяване (`colouring`) – 12.12.2026 (8 pictures of tappable areas, 10 paints, like a sample for the big ones; new component `ColouringBoard`)
57. ✅ Азбука (`alphabet`) – 12.12.2026 (28 words with pictures; same letter / missing letter / first letter by the picture; new component `AlphabetCard`)
58. ✅ Броене (`counting`) – 12.12.2026 (the pictures of Двойки, Балони, Форми to count; tap-to-number; one kind among two for the big ones; new component `CountingMat`)
59. ✅ Лабиринт (`maze`) – 12.12.2026 (perfect garden mazes 4×5 / 6×7 / 8×10, Двойки's animals to the kids' star; new component `MazeBoard`)
60. ✅ Звуци на животни (`animal-sounds`) – 12.12.2026 (11 animals with synthesized cartoon voices in core `Sound`; 2 / 3 / 4 cards; new component `AnimalCards`)
61. ✅ Пъзел от 4–9 парчета (`kids-jigsaw`) – 12.12.2026 (2×2 / 3×3 on the table of Пъзел с парчета, the faint picture for the small ones; 6 pictures ordered)
