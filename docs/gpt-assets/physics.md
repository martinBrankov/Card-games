# Игри с физика

Седемте игри с физика (поръчани на 7.12.2026): Билярд, Плинко, Аерохокей, Мини голф, Прашка, Сливане, Пинбол; осмата – Канонада (10.12.2026). В лобито имат своя секция „Физика“ (Плинко е в „Казино“).

**Стил:** „Злато“ ([README.md](README.md) → „Блок за стила“): истински картини, топла светлина отгоре вляво, злато, орех, слонова кост. Всяка игра има свой свят, описан в началото на раздела ѝ. Правилата за прозрачност, „без текст“ и комплекти са същите.

**Важно за физиката:** играта изчислява движението по кръгове и правоъгълници. Затова:

- **топките, шайбите, монетите и пуловете** са съвсем кръгли, гледани отгоре или отпред, и запълват платното (кръг, вписан в квадрата);
- **блоковете** (Прашка) са плоски правоъгълници, гледани право отстрани, без перспектива;
- **пироните, стените, флиперите и препятствията** са отделни картинки, които кодът слага на точно място. Платната и масите отдолу са **само повърхност и рамка, без тях**. Изключение: масите на Билярд и Аерохокей са цели, с джобовете / вратите, а Claude ги премерва.

Заглавията („БИЛЯРД“…) са на табела като при Шашки и Маджонг: тъмен орех, месинг, златни букви, на кирилица точно както е написано, „3:2 широко“ с прозрачен фон.

Всичко отива в `docs/gpt-assets/delivered/<игра>/<име>.png` (кодът без игра + `.png`: `billiards/ball-1` → `docs/gpt-assets/delivered/billiards/ball-1.png`).

**Къде отиват в играта (Claude):** игрите стоят на екрана на пъзелите в скина „Злато“, затова картините им влизат в пакета `gold` като незадължителни роли – в `app/public/asset-packs/gold/games/<игра>/`, ролите `<игра><Име>` (`plinko/peg` → `plinkoPeg`, `plinko/slot-high` → `plinkoSlotHigh`), фонът – `background<Игра>`. Докато ги няма, полето рисува всичко само. Заглавията засега са табелите на „Злато“ с текста.

## Билярд (`billiards`) · пакет `gold` (`gold/games/billiards/`) – ✅ готово (7.12.2026)

Свят: клубна билярдна зала нощем – зелено сукно, полиран орех, месинг, лампи със зелени абажури. Масата е за „осмица“ (15 топки + бяла).

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `billiards/table` | масата | 2:3 (1024 × 1536) | прозрачен около масата | A pool table seen straight from above, portrait (long sides left and right). Emerald-green cloth, polished walnut rails with small mother-of-pearl diamond sights, dark green rubber cushions, six pockets: four in the corners and two in the middle of the long sides, with black leather nets. Geometry: the green playing surface between the cushion noses is a rectangle exactly twice as tall as wide (1 : 2), centred; the whole table fills the height of the canvas; around it transparent. No balls, no cue, no chalk, no text |
| `billiards/ball-cue` | бялата топка | 1:1 | прозрачен | A pool cue ball seen straight from above: glossy ivory white, perfectly round, filling the canvas, a soft highlight at the upper left |
| `billiards/ball-1` … `billiards/ball-7` | плътните топки | 1:1 | прозрачен | Solid pool ball from above, perfectly round, glossy, with a small plain white circle in the middle (NO number – the game writes it). Colours: 1 yellow, 2 blue, 3 red, 4 purple, 5 orange, 6 green, 7 maroon. Same light, size and highlight for all |
| `billiards/ball-8` | осмицата | 1:1 | прозрачен | The same ball in glossy black with the plain white circle |
| `billiards/ball-9` … `billiards/ball-15` | топките с ивица | 1:1 | прозрачен | Striped pool ball from above: ivory white with a broad coloured band across the middle and the plain white circle in the middle. Colours: 9 yellow, 10 blue, 11 red, 12 purple, 13 orange, 14 green, 15 maroon |
| `billiards/cue` | щеката | 3:2 широко | прозрачен | A pool cue lying horizontally across the canvas, tip to the right: blue chalked leather tip, ivory ferrule, maple shaft, ebony butt with gold and mother-of-pearl inlays. Thin and long, straight |
| `billiards/background` | фон | 2:3 (1024 × 1536) | цял | A dim billiard club room for a phone screen: green-shaded brass lamps glowing at the top, walnut panelling, a cue rack on the wall, warm bokeh; the middle is calm and darker (the table lies there) |
| `billiards/title` | заглавие „БИЛЯРД“ | 3:2 широко | прозрачен | The title plate with the word „БИЛЯРД“ |

## Снукър (`snooker`) · пакет `gold` (`gold/games/snooker/`) – ✅ готово (19.12.2026)

Свят: зала за снукър на голям турнир нощем – яркозелено сукно под дълъг правоъгълен абажур, махагон, тъмна зала с публика, тишина. Масата е за снукър: 15 червени (или 6), шест цветни на местата си, бяла. Бялата топка и щеката са тези на Билярд (`billiards/ball-cue`, `billiards/cue` – ✅, не се рисуват отново). Масата е без вградена маркировка. Играта я нанася според физиката.

Роли в пакета: `snookerTable`, `snookerBallRed` … `snookerBallBlack`, `backgroundSnooker`, `snookerTitle`. Областта на сукното е 32…288 × 32…544 от 320 × 576. Изрязването е в `BOXES` на `app/scripts/game-packs/import.py`.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `snooker/table` | масата | 2:3 (1024 × 1536) | прозрачен около масата | A full-size snooker table seen straight from above, portrait (long sides left and right). Bright tournament-green cloth, polished dark mahogany rails, green rubber cushions, six pockets with narrow rounded mouths (four cut into the corners, two in the middle of the long sides) and black leather nets. The markings in thin white chalk: the baulk line across the table at 20.6 % of the cloth's length from the bottom cushion; the D – a half circle below the middle of the baulk line, its radius 16.4 % of the cloth's width; six small spots – three on the baulk line (its middle and the two ends of the D), one in the exact centre of the cloth, one halfway between the centre and the top cushion, one at 9 % of the length below the top cushion. Geometry: the green playing surface between the cushion noses is a rectangle exactly twice as tall as wide (1 : 2), centred; the whole table fills the height of the canvas; transparent around. No balls, no cue, no triangle, no text |
| `snooker/ball-red` | червената топка | 1:1 | прозрачен | A snooker ball seen straight from above: glossy deep red, perfectly round, filling the canvas, plain (no number, no circle, no spot), a soft highlight at the upper left |
| `snooker/ball-yellow`, `snooker/ball-green`, `snooker/ball-brown`, `snooker/ball-blue`, `snooker/ball-pink`, `snooker/ball-black` | шестте цветни топки | 1:1 | прозрачен | The same plain snooker ball in yellow, green, brown, blue, pink and black. Same light, size and highlight as the red for all seven; the green clearly lighter than the cloth, the black glossy with a visible highlight |
| `snooker/background` | фон | 2:3 (1024 × 1536) | цял | A snooker championship hall at night for a phone screen: a dark arena, a long rectangular lamp canopy glowing at the top, mahogany panelling, blurred rows of spectators in the dark, a soft glow of a scoreboard without numbers; the middle is calm and darker (the table lies there) |
| `snooker/title` | заглавие „СНУКЪР“ | 3:2 широко | прозрачен | The title plate with the word „СНУКЪР“ |

## Плинко (`plinko`) · пакет `gold` (`gold/games/plinko/`) – ✅ готово (7.12.2026)

Свят: казино – бордо кадифе, злато, арт деко. Топчето пада през пироните в слотове с множители (кодът пише числата и слага пироните).

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `plinko/board` | таблото | 2:3 (1024 × 1536) | цял | An upright plinko board seen from the front: a tall panel of deep burgundy velvet inside an art deco frame of gold and walnut. Inside the frame the panel is plain and even – NO pegs, no slots, no lines (the game places them) |
| `plinko/peg` | пирон | 1:1 | прозрачен | A small polished brass pin head seen from the front: perfectly round, glossy, one bright highlight |
| `plinko/ball` | топче | 1:1 | прозрачен | A glossy gold ball with a warm inner glow, perfectly round |
| `plinko/slot-low` | слот (малка печалба) | 1:1 | прозрачен | A prize slot at the bottom of a plinko board seen from the front: a small open-top cup in emerald enamel with a gold rim; plain front where the game writes the multiplier |
| `plinko/slot-mid` | слот (средна) | 1:1 | прозрачен | The same cup in amber enamel |
| `plinko/slot-high` | слот (голяма) | 1:1 | прозрачен | The same cup in ruby enamel, a little glow |
| `plinko/dropper` | улей горе | 1:1 | прозрачен | A small gold funnel / chute seen from the front, from which the ball drops into the board |
| `plinko/background` | фон | 2:3 | цял | A casino hall for a phone screen: crimson velvet, gold chandeliers, blurred tables; the middle calm |
| `plinko/title` | заглавие „ПЛИНКО“ | 3:2 широко | прозрачен | The title plate with the word „ПЛИНКО“ |

## Аерохокей (`air-hockey`) · пакет `gold` (`gold/games/air-hockey/`) – ✅ готово (7.12.2026; вратата на играта е сложена по процепа на масата – 87 px)

Свят: луксозна игрална зала – бяла лъскава маса, хром, червено и синьо, мека неонова светлина.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `air-hockey/table` | масата | 2:3 (1024 × 1536) | прозрачен около масата | An air hockey table seen straight from above, portrait: glossy ice-white playing surface with a fine grid of tiny air holes, a red centre line with a circle, a blue goal crease (half circle) at the top and at the bottom, goal slots in the middle of the top and bottom rails, chrome and black rails around. The table fills the canvas height; around it transparent. No puck, no mallets, no text |
| `air-hockey/puck` | шайба | 1:1 | прозрачен | An air hockey puck from above: perfectly round, glossy red with a white ring |
| `air-hockey/mallet-player` | бухалка (ти) | 1:1 | прозрачен | An air hockey mallet (striker) from above: perfectly round, red with a raised round handle in the middle |
| `air-hockey/mallet-bot` | бухалка (бот) | 1:1 | прозрачен | The same mallet in blue |
| `air-hockey/background` | фон | 2:3 | цял | A night game room for a phone screen: soft red and blue neon glows, dark walls, chrome; the middle calm |
| `air-hockey/title` | заглавие „АЕРОХОКЕЙ“ | 3:2 широко | прозрачен | The title plate with the word „АЕРОХОКЕЙ“ |

## Мини голф (`mini-golf`) · пакет `gold` (`gold/games/mini-golf/`) – ✅ готово (последните 6 – флагче, топка, старт, мелница, стрелка, фон – на 8.12.2026)

Свят: слънчева градина. Кодът чертае 9-те дупки от тези картини (тревата, пясъкът и водата се повтарят като плочки).

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `mini-golf/grass` | трева | 1:1 | цял, **безшевна** | Seamless tileable texture of a short, even putting green seen from above (repeats on all four sides without a seam), fine grass, soft light, no shadows of objects |
| `mini-golf/sand` | пясък | 1:1 | цял, безшевна | Seamless tileable texture of fine golden bunker sand from above, soft ripples |
| `mini-golf/water` | вода | 1:1 | цял, безшевна | Seamless tileable texture of clear blue pond water from above, gentle ripples and sparkles |
| `mini-golf/wall` | борд | 3:2 широко | прозрачен | A straight wooden border rail seen from above, lying horizontally: a long thin plank of varnished oak with a brass cap at each end. The plank is **the same all along its length** (it is stretched), decoration only at the two ends |
| `mini-golf/hole` | дупка | 1:1 | прозрачен | A golf cup seen straight from above: a round dark hole with a white rim, perfectly round |
| `mini-golf/flag` | флагче | 1:1 | прозрачен | A short flagstick with a red triangular pennant, seen from slightly above, the foot of the pole in the middle of the bottom edge |
| `mini-golf/ball` | топка | 1:1 | прозрачен | A white golf ball with fine dimples from above, perfectly round |
| `mini-golf/tee` | старт | 1:1 | прозрачен | A small rectangular tee mat of darker artificial turf from above, with a white edge |
| `mini-golf/bumper` | препятствие | 1:1 | прозрачен | A round stone post with a brass cap seen from above, perfectly round |
| `mini-golf/windmill` | вятърна мелница | 1:1 | прозрачен | The four sails of a small windmill seen from above as a cross (the game turns it), wood and white canvas, centre hub in the middle |
| `mini-golf/arrow` | стрелка за наклон | 1:1 | прозрачен | A white chevron arrow painted on grass, pointing right, soft edges |
| `mini-golf/background` | фон | 2:3 | цял | A sunny garden around a mini golf course for a phone screen: hedges, flowers, a small pond, stone paths; the middle calm (the course lies there) |
| `mini-golf/title` | заглавие „МИНИ ГОЛФ“ | 3:2 широко | прозрачен | The title plate with the words „МИНИ ГОЛФ“ |

## Прашка (`slingshot`) · пакет `gold` (`gold/games/slingshot/`) – ✅ готово (камъкът и стъклената плоча на 8.12.2026). `jar-gold` е дадена (в `docs/gpt-assets/delivered/slingshot/`), но не е вкарана: играта още няма златна амфора

Свят: тракийски хълмове по залез. С прашка събаряш кули от дърво, камък и стъкло и чупиш керамичните амфори по тях. Всичко е **отстрани**, без перспектива.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `slingshot/background` | фон | 2:3 | цял | Side view of Thracian hills at golden hour for a phone screen: layered hills, a distant stone fortress, a warm sky with clouds; the lower fifth is flat ground |
| `slingshot/ground` | земя | 3:2 широко | прозрачен над нея | A strip of earth with grass on top, side view, lying across the canvas; **seamless left to right** (it repeats) |
| `slingshot/sling` | прашката | 1:1 | прозрачен | A wooden Y-shaped slingshot fork, side view, standing upright, leather wrapping on the handle, no band (the game draws it) |
| `slingshot/stone` | камък | 1:1 | прозрачен | A round smooth river stone, perfectly round silhouette, grey with warm light |
| `slingshot/wood-square` | дървен блок | 1:1 | прозрачен | A square wooden crate block seen straight from the side, flat, filling the canvas, plank texture and a darker frame |
| `slingshot/wood-plank` | дървена греда | 3:2 широко | прозрачен | A long wooden beam seen from the side, exactly **4 times as long as tall**, lying across the canvas |
| `slingshot/stone-square` | каменен блок | 1:1 | прозрачен | A square block of carved grey stone seen from the side, flat |
| `slingshot/stone-plank` | каменна плоча | 3:2 широко | прозрачен | A long stone slab, 4 times as long as tall, side view |
| `slingshot/glass-square` | стъклен блок | 1:1 | прозрачен | A square block of thick blue-green glass seen from the side, see-through look with highlights (still an opaque picture) |
| `slingshot/glass-plank` | стъклена плоча | 3:2 широко | прозрачен | A long glass slab, 4 times as long as tall |
| `slingshot/jar` | амфора | 1:1 | прозрачен | A Thracian ceramic amphora seen from the side, terracotta with black painted ornaments, standing upright, filling the canvas height |
| `slingshot/jar-gold` | златна амфора | 1:1 | прозрачен | The same amphora in gold with engraved ornaments (bonus) |
| `slingshot/title` | заглавие „ПРАШКА“ | 3:2 широко | прозрачен | The title plate with the word „ПРАШКА“ |

## Сливане (`merge`) · пакет `gold` (`gold/games/merge/`) – ✅ готово (медальонът `item-10`, фонът и заглавието на 8.12.2026). Съкровищата ги ползва и „Плъзни и слей“ ([puzzles.md](puzzles.md))

Свят: съкровища. Пускаш съкровища в сандък; две еднакви се сливат в по-голямото следващо. 11 нива, от малко към голямо. Всяко е **съвсем кръгло**, отпред, запълва платното и има свой цвят.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `merge/item-1` … `merge/item-11` | съкровищата | 1:1 | прозрачен | Round treasures seen from the front, each perfectly round and filling the canvas, glossy, one set (same light): 1 copper coin, 2 silver coin, 3 gold coin, 4 white pearl, 5 amber bead, 6 jade disc, 7 ruby cabochon, 8 sapphire cabochon, 9 emerald cabochon, 10 gold medallion with a laurel wreath, 11 a radiant diamond orb with a small gold crown on top (still round) |
| `merge/chest` | сандъкът | 2:3 (1024 × 1536) | прозрачен вътре | An open-top U-shaped treasure crate seen from the front: thick walnut walls on the left and right and a floor, gold corner fittings. **Everything between the walls is fully transparent** (the treasures are seen there) |
| `merge/dropper` | хватка горе | 1:1 | прозрачен | A golden claw seen from the front, open, hanging from the top edge, ready to release a treasure |
| `merge/background` | фон | 2:3 | цял | A treasure vault for a phone screen: stone arches, gold coins glinting in the dark, warm torch light; the middle calm |
| `merge/title` | заглавие „СЛИВАНЕ“ | 3:2 широко | прозрачен | The title plate with the word „СЛИВАНЕ“ |

## Пинбол (`pinball`) · пакет `gold` (`gold/games/pinball/`) – ✅ готово (7.12.2026; десният флипер е същата картина, обърната отгоре надолу)

Класическа машина с дървен корпус. Полето следва координатите 300 × 540 на физическата маса. Кодът слага стените, бъмперите и флиперите върху полето.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `pinball/playfield` | полето | 9:16 | цял | Dark teal enamel, winged star, inserts and apron |
| `pinball/ball` | топче | 1:1 | прозрачен | Chrome steel ball |
| `pinball/bumper` | бъмпер | 1:1 | прозрачен | Red cap, ivory insert and 100 points |
| `pinball/flipper` | флипер | широк | прозрачен | Ivory bat, red rubber and a steel pivot |
| `pinball/kicker` | кикер | 1:1 | прозрачен | Cream rubber over a red triangular plate |
| `pinball/target` | мишена | широка | прозрачен | Amber lamp |
| `pinball/rail` | релса | широка | прозрачен | Polished steel rail |
| `pinball/plunger` | пружина | вертикална | прозрачен | Steel spring with a red cap |
| `pinball/background` | фон | 2:3 | цял | Dark walnut grain |
| `pinball/title` | заглавие „ПИНБОЛ“ | 3:1 | прозрачен | Cream Cyrillic lettering and gold stars |
| `pinball/panel` | табло | широко | прозрачен | Black score window with a chrome rim |

## Търкалящите се топки на Билярд (10.12.2026) – ✅ нарисувано и свързано в Gold на 12.12.2026

Мартин: „симулирай въртене на топките“. Всяка номерирана топка вече се търкаля: плоската ѝ кожа тече под кръгла маска, докато топката се движи, а отгоре стои светлината на топка. Засега кожите и светлината бяха временни на Claude (`placeholders.py billiards-roll`, цветовете взети от топките на GPT). Цветовете са като на топките `billiards/ball-1 … 15`: 1 и 9 жълто, 2 и 10 синьо, 3 и 11 червено, 4 и 12 лилаво, 5 и 13 оранжево, 6 и 14 зелено, 7 и 15 тъмночервено, 8 черно.

**Важно:** кожите са **плоски** (без сянка, отблясък и топка) и се повтарят **във всички посоки без шев**. Играта показва около 2/3 от квадрата под кръгла маска и слага светлината отгоре. Цифрите тук са разрешени: това е номерът на топката.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `billiards/skin-1` | `billiardsSkin1` | кожата на топка 1 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of billiard ball 1: plain glossy-free colour of ball 1 filling the square, one ivory-white circle (diameter 23 % of the square) exactly in the middle with the black number „1“ in a heavy serif. No shading, no highlight, no sphere: flat, like the ball's skin unrolled |
| `billiards/skin-2` | `billiardsSkin2` | кожата на топка 2 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of billiard ball 2: plain glossy-free colour of ball 2 filling the square, one ivory-white circle (diameter 23 % of the square) exactly in the middle with the black number „2“ in a heavy serif. No shading, no highlight, no sphere: flat, like the ball's skin unrolled |
| `billiards/skin-3` | `billiardsSkin3` | кожата на топка 3 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of billiard ball 3: plain glossy-free colour of ball 3 filling the square, one ivory-white circle (diameter 23 % of the square) exactly in the middle with the black number „3“ in a heavy serif. No shading, no highlight, no sphere: flat, like the ball's skin unrolled |
| `billiards/skin-4` | `billiardsSkin4` | кожата на топка 4 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of billiard ball 4: plain glossy-free colour of ball 4 filling the square, one ivory-white circle (diameter 23 % of the square) exactly in the middle with the black number „4“ in a heavy serif. No shading, no highlight, no sphere: flat, like the ball's skin unrolled |
| `billiards/skin-5` | `billiardsSkin5` | кожата на топка 5 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of billiard ball 5: plain glossy-free colour of ball 5 filling the square, one ivory-white circle (diameter 23 % of the square) exactly in the middle with the black number „5“ in a heavy serif. No shading, no highlight, no sphere: flat, like the ball's skin unrolled |
| `billiards/skin-6` | `billiardsSkin6` | кожата на топка 6 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of billiard ball 6: plain glossy-free colour of ball 6 filling the square, one ivory-white circle (diameter 23 % of the square) exactly in the middle with the black number „6“ in a heavy serif. No shading, no highlight, no sphere: flat, like the ball's skin unrolled |
| `billiards/skin-7` | `billiardsSkin7` | кожата на топка 7 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of billiard ball 7: plain glossy-free colour of ball 7 filling the square, one ivory-white circle (diameter 23 % of the square) exactly in the middle with the black number „7“ in a heavy serif. No shading, no highlight, no sphere: flat, like the ball's skin unrolled |
| `billiards/skin-8` | `billiardsSkin8` | кожата на топка 8 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of billiard ball 8: plain glossy-free colour of ball 8 filling the square, one ivory-white circle (diameter 23 % of the square) exactly in the middle with the black number „8“ in a heavy serif. No shading, no highlight, no sphere: flat, like the ball's skin unrolled |
| `billiards/skin-9` | `billiardsSkin9` | кожата на топка 9 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of striped billiard ball 9: ivory white, one horizontal band in the colour of ball 9 across the middle (32 % of the height) from edge to edge, one ivory-white circle (diameter 23 % of the square) in the middle of the band with the black number „9“ in a heavy serif. No shading, no highlight: flat |
| `billiards/skin-10` | `billiardsSkin10` | кожата на топка 10 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of striped billiard ball 10: ivory white, one horizontal band in the colour of ball 10 across the middle (32 % of the height) from edge to edge, one ivory-white circle (diameter 23 % of the square) in the middle of the band with the black number „10“ in a heavy serif. No shading, no highlight: flat |
| `billiards/skin-11` | `billiardsSkin11` | кожата на топка 11 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of striped billiard ball 11: ivory white, one horizontal band in the colour of ball 11 across the middle (32 % of the height) from edge to edge, one ivory-white circle (diameter 23 % of the square) in the middle of the band with the black number „11“ in a heavy serif. No shading, no highlight: flat |
| `billiards/skin-12` | `billiardsSkin12` | кожата на топка 12 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of striped billiard ball 12: ivory white, one horizontal band in the colour of ball 12 across the middle (32 % of the height) from edge to edge, one ivory-white circle (diameter 23 % of the square) in the middle of the band with the black number „12“ in a heavy serif. No shading, no highlight: flat |
| `billiards/skin-13` | `billiardsSkin13` | кожата на топка 13 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of striped billiard ball 13: ivory white, one horizontal band in the colour of ball 13 across the middle (32 % of the height) from edge to edge, one ivory-white circle (diameter 23 % of the square) in the middle of the band with the black number „13“ in a heavy serif. No shading, no highlight: flat |
| `billiards/skin-14` | `billiardsSkin14` | кожата на топка 14 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of striped billiard ball 14: ivory white, one horizontal band in the colour of ball 14 across the middle (32 % of the height) from edge to edge, one ivory-white circle (diameter 23 % of the square) in the middle of the band with the black number „14“ in a heavy serif. No shading, no highlight: flat |
| `billiards/skin-15` | `billiardsSkin15` | кожата на топка 15 | 1:1 | цял, безшевен | Flat seamless texture (tiles left-right AND top-bottom) of the surface of striped billiard ball 15: ivory white, one horizontal band in the colour of ball 15 across the middle (32 % of the height) from edge to edge, one ivory-white circle (diameter 23 % of the square) in the middle of the band with the black number „15“ in a heavy serif. No shading, no highlight: flat |
| `billiards/ball-shade` | `billiardsBallShade` | светлината на топка | 1:1 | прозрачен | Only the light and shade of a glossy billiard ball, seen from above, to lay OVER a flat coloured skin: a soft white highlight up left (semi-transparent white), the lower right and the rim darker (semi-transparent black, darkest at the very rim), fully transparent in between where the skin's own colour shows. A perfect circle filling the square, nothing outside it |

## Прашка – пръстта под земята (10.12.2026) – ✅ нарисувано и свързано в Gold на 12.12.2026

Полето на Прашка вече е прозрачно върху единия фон. Земята стига до ръбовете и надолу зад бутона: отгоре е ивицата `slingshot/ground`, а под нея – пръстта.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `slingshot/earth` | `slingshotEarth` | пръстта | 1:1 | цял, безшевен | Seamless tileable texture of the reddish-brown soil with small stones and a few roots seen in cross-section, exactly like the lower half of `slingshot/ground` (same colours and light), so it continues under that strip |

## Канонада (`cannons`) · пакет `gold` (`gold/games/cannons/`) – ✅ всичко от GPT (11.12.2026)

Свят: зелени хълмове по ясен следобед, гледани **отстрани**, без перспектива. Две старинни оръдия стрелят едно по друго; гюлетата изравят дупки в земята. Играта рисува земята сама от двете безшевни картини (тревата и пръстта), а оръдието е от две части: лафетът и цевта, която се върти около оста си.

**Сега:** ✅ всичките 10 са от GPT (`import.py cannons/`). Лафетът е изрязан така, че главината на колелото да е на оста на цевта (52 % отляво, 14 от 32 px отгоре); тревата е без празното небе над нея, а пръстта ѝ избледнява надолу в `cannons/earth`.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `cannons/background` | `backgroundCannons` | фон | 2:3 | цял | Side view of rolling green hills on a clear afternoon for a phone screen: a pale blue sky with a few soft clouds over most of the picture, layers of distant blue-green hills low down, a faint old fortress on a far hill; the lower third is only far hills (the game draws the near ground) |
| `cannons/ground` | `cannonsGround` | тревата по ръба | 3:2 широко | прозрачен над нея | A strip of earth with short green grass on top, side view, lying across the canvas; the grass in the upper third, brown soil below it; **seamless left to right** (it repeats) |
| `cannons/earth` | `cannonsEarth` | пръстта | 1:1 | цял, безшевен | Seamless tileable texture of brown soil with small stones in cross-section, the same colours as the soil of `cannons/ground`, tiles left-right AND top-bottom |
| `cannons/carriage` | `cannonsCarriage` | лафетът | 3:2 широко | прозрачен | An old wooden gun carriage seen exactly from the side, facing right, WITHOUT the barrel: a sloping trail beam down to the left, a cheek plate, one big spoked wooden wheel with an iron rim; the wheel's hub at the middle of the width and a little above the middle of the height, the wheel's bottom at the bottom edge |
| `cannons/barrel` | `cannonsBarrel` | цевта | 3:1 широко | прозрачен | A bronze cannon barrel seen exactly from the side, lying flat, muzzle to the right: the breech with a round knob on the left, decorative rings, a flared muzzle on the right, the round trunnion (where it turns) at 24 % from the left edge |
| `cannons/shell` | `cannonsShell` | гюлето | 1:1 | прозрачен | A black iron cannonball, perfectly round, filling the canvas, a soft highlight up left |
| `cannons/blast` | `cannonsBlast` | взривът | 1:1 | прозрачен | A round burst of an explosion: bright yellow-orange fire in the middle, dark brown smoke and flying earth around it, roughly round, fading out at the edges |
| `cannons/flag-gold` | `cannonsFlagGold` | твоето флагче | 1:2 високо | прозрачен | A small pennant on a thin wooden pole: the pole near the left edge from top to bottom with a gold knob, a gold triangular pennant with a dark gold edge flying to the right from the top of the pole |
| `cannons/flag-red` | `cannonsFlagRed` | флагчето на Георги | 1:2 високо | прозрачен | The same pennant in crimson red with a dark red edge |
| `cannons/title` | `cannonsTitle` | заглавие „КАНОНАДА“ | 3:2 широко | прозрачен | The title plate with the word „КАНОНАДА“ |

## Змия (`snake`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Полето, змията, ябълките и камъните са от кода (наш вид); от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `snake/background` | `backgroundSnake` | фон | 2:3 | цял | A sunny garden seen from above for a phone screen: neat green hedges at the edges, a few red apples on the grass, a stone path corner, soft morning light; calm in the middle (the field goes there), no readable words, not the look of any known game |
| `snake/title` | `snakeTitle` | заглавие „ЗМИЯ“ | 3:2 широко | прозрачен | The title plate with the word „ЗМИЯ“ in the gold style of the other titles, a small friendly green snake curling round its side |

## Тухлички (`bricks`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Тухлите, хилката, топката и капсулите са от кода (геометрия); от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `bricks/background` | `backgroundBricks` | фон | 2:3 | цял | An old brick courtyard at night for a phone screen: worn brick walls at the edges with a few glowing lanterns, cobblestones, a warm glow; calm and dark in the middle (the field goes there), no readable words, not the look of any known game |
| `bricks/title` | `bricksTitle` | заглавие „ТУХЛИЧКИ“ | 3:2 широко | прозрачен | The title plate with the word „ТУХЛИЧКИ“ in the gold style of the other titles, a few small coloured bricks breaking apart beside it |

## Тенис на маса (`table-tennis`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Масата, линиите, хилките и топката са от кода; от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `table-tennis/background` | `backgroundTableTennis` | фон | 2:3 | цял | A cosy sports hall floor seen from above for a phone screen: warm wooden parquet, a few spare balls and a towel at the edges, soft spotlights; calm in the middle (the table goes there), no readable words, no brands |
| `table-tennis/title` | `tableTennisTitle` | заглавие „ТЕНИС НА МАСА“ | 3:2 широко | прозрачен | The title plate with the words „ТЕНИС НА МАСА“ in the gold style of the other titles, a small red paddle and an orange ball on its side |

## Боулинг (`bowling`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Пистата, кеглите и топката са от кода; от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `bowling/background` | `backgroundBowling` | фон | 2:3 | цял | A retro bowling hall at night for a phone screen: glowing neon stripes on dark walls at the edges, a ball return with coloured balls in a corner, warm lights; calm and dark in the middle (the lane goes there), no readable words, no brands |
| `bowling/title` | `bowlingTitle` | заглавие „БОУЛИНГ“ | 3:2 широко | прозрачен | The title plate with the word „БОУЛИНГ“ in the gold style of the other titles, a small blue ball and two white pins with red stripes on its side |

## Дартс (`darts`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Мишената и стрелите са от кода (геометрия); от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `darts/background` | `backgroundDarts` | фон | 2:3 | цял | A cosy pub wall at night for a phone screen: dark green panelling, brass lamps, a chalk score board and a shelf with mugs at the edges; calm in the middle (the board goes there), no readable words, no brands |
| `darts/title` | `dartsTitle` | заглавие „ДАРТС“ | 3:2 широко | прозрачен | The title plate with the word „ДАРТС“ in the gold style of the other titles, a small dart with a red flight stuck in its corner |

## Баскетбол (`basketball`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Игрището, кошът и топката са от кода; от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `basketball/background` | `backgroundBasketball` | фон | 2:3 | цял | An empty indoor basketball hall at night for a phone screen: dark blue walls, rows of seats fading into shadow at the edges, a few spotlights, a glossy wooden floor at the bottom; calm and dark in the middle (the court goes there), no readable words, no brands, no people |
| `basketball/title` | `basketballTitle` | заглавие „БАСКЕТБОЛ“ | 3:2 широко | прозрачен | The title plate with the word „БАСКЕТБОЛ“ in the gold style of the other titles, a small orange ball dropping through a hoop on its side |

## Дузпи (`penalties`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Теренът и вратата са от кода; от GPT са фонът, заглавието и трите фигури (ще заменят нарисуваните).

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `penalties/background` | `backgroundPenalties` | фон | 2:3 | цял | A football stadium at night seen from the stands for a phone screen: floodlights, a dark crowd as soft blurred dots, a dark sky; calm and dark in the middle (the pitch goes there), no readable words, no brands, no club colours |
| `penalties/keeper` | `penaltiesKeeper` | вратарят | 1:2 високо | прозрачен | A friendly goalkeeper seen from the front in a plain yellow jersey with green gloves, arms up and wide, ready; our own character, no numbers, no brands |
| `penalties/shooter` | `penaltiesShooter` | изпълнителят | 1:2 високо | прозрачен | A footballer seen from behind in a plain red shirt and white shorts, about to run up; our own character, no numbers, no names, no brands |
| `penalties/ball` | `penaltiesBall` | топката | 1:1 | прозрачен | A classic white football with dark pentagons, softly lit, no brand marks |
| `penalties/title` | `penaltiesTitle` | заглавие „ДУЗПИ“ | 3:2 широко | прозрачен | The title plate with the word „ДУЗПИ“ in the gold style of the other titles, a small football hitting the net on its side |

## Кърлинг (`curling`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Полето, къщата и камъните са от кода; от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `curling/background` | `backgroundCurling` | фон | 2:3 | цял | An indoor ice rink in a cosy wooden hall at night for a phone screen: frosty ice at the edges, warm lamps, a few spare stones and brooms by the boards; calm in the middle (the sheet goes there), no readable words, no brands, no people |
| `curling/title` | `curlingTitle` | заглавие „КЪРЛИНГ“ | 3:2 широко | прозрачен | The title plate with the word „КЪРЛИНГ“ in the gold style of the other titles, a small red granite stone with a handle on its side |

## Стрелба с лък (`archery`) · пакет `gold` – ✅ доставено и вкарано (12.12.2026)

Стрелбището и мишената са от кода; от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `archery/background` | `backgroundArchery` | фон | 2:3 | цял | A quiet archery meadow by a forest at golden hour for a phone screen: tall pines at the edges, a wooden rack with bows, soft light; calm in the middle (the range goes there), no readable words, no brands, no people |
| `archery/title` | `archeryTitle` | заглавие „СТРЕЛБА С ЛЪК“ | 3:2 широко | прозрачен | The title plate with the words „СТРЕЛБА С ЛЪК“ in the gold style of the other titles, a small arrow with red fletching in a gold ring on its side |

## Риболов (`fishing`) · пакет `gold` – ✅ нарисувано и свързано в Gold на 12.12.2026

Езерото, лодката и рибите са от кода; от GPT са фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `fishing/background` | `backgroundFishing` | фон | 2:3 | цял | A calm mountain lake at dawn for a phone screen: misty pines and reeds at the edges, a wooden jetty in a corner, soft pink light on the water; calm in the middle (the lake view goes there), no readable words, no brands, no people |
| `fishing/title` | `fishingTitle` | заглавие „РИБОЛОВ“ | 3:2 широко | прозрачен | The title plate with the word „РИБОЛОВ“ in the gold style of the other titles, a small red-and-white float and a jumping fish on its side |

## Летящо птиче (`flappy`) · пакет `gold` – ✅ нарисувано и свързано в Gold на 12.12.2026

В Gold монетата се върти в отвора между колоните. Оригиналът на `flappy/coin` е в `gpt-originals` (5fcc81c4).

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `flappy/coin` | `flappyCoin` | златна монета | 1:1 | прозрачен | Gold coin with an embossed flying swallow and a polished rim |
| `flappy/background` | `backgroundFlappy` | фон | 2:3 | цял | Ruins of an old hilltop fortress at dusk for a phone screen: broken stone columns and walls at the edges, swallows far away, a warm orange-blue sky; calm in the middle (the sky field goes there), no readable words, not the look of any known game |
| `flappy/title` | `flappyTitle` | заглавие „ЛЕТЯЩО ПТИЧЕ“ | 3:2 широко | прозрачен | The title plate with the words „ЛЕТЯЩО ПТИЧЕ“ in the gold style of the other titles, a small swallow in flight on its side |

## Танкова стража (tank-guard) · пакет gold – ✅

- `tankGuardSky` в `gold/games/tank-guard/sky@2x.webp` е панорама на планински залез от GPT за 3D изгледа. Танковете, стените и миникартата в този режим са геометрия.

- `tankGuardUnits` в `gold/games/tank-guard/tanks@2x.webp` е атлас от GPT с три танка в изглед отгоре. Цевите сочат надясно по терена. Редът с танковете от стария атлас вече не се използва.

- `tankGuardAtlas` в `gold/games/tank-guard/atlas@2x.webp` е прозрачен атлас от GPT, 1254 × 1254 px. Трите реда съдържат златен, червен и брониран танк, тухли, стомана и дървета, радиостанция, взрив и щит. Координатите за изрязване са в TankArena.ts.
- Двата банера на GPT са в lobby/banners/tank-guard-{square,panorama}.webp. Решетката, прицелът и контролите са геометрия.

## Космически стрелец (`space-shooter`) · пакет `gold` – ✅ свързано в Gold и лобито на 13.12.2026

Допълнителните изображения в Gold са `spaceShooterSector1` до `spaceShooterSector10` (портретни фонове), `spaceShooterLaser`, `spaceShooterPlasma`, `spaceShooterFire` (снаряди) и `spaceShooterTwin`, `spaceShooterShield`, `spaceShooterLife` (прозрачни медальони със златен ръб).

Полето, корабът и враговете засега са от кода (наш вид); от GPT са фонът, заглавието и – по желание – картините на полето (без тях то рисува своите).

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `space-shooter/background` | `backgroundSpaceShooter` | фон | 2:3 | цял | A quiet corner of deep space for a phone screen: a violet-blue nebula, far stars, a ringed planet half hidden at one edge, a gold-trimmed space station's arm at the other; calm in the middle (the playing field goes there), no readable words, not the look of any known game |
| `space-shooter/title` | `spaceShooterTitle` | заглавие „КОСМИЧЕСКИ СТРЕЛЕЦ“ | 3:2 широко | прозрачен | The title plate with the words „КОСМИЧЕСКИ СТРЕЛЕЦ“ in the gold style of the other titles, a small gold-edged ship and a trail of stars on its side |
| `space-shooter/space` | `spaceShooterSpace` | космосът зад полето | 360 × 520 (@2x 720 × 1040) | цял | Deep space seen straight on, dark navy to violet with a faint nebula and scattered small stars, darker in the middle; no planets in the middle third, nothing bright where the ship flies (bottom), no words |
| `space-shooter/cannon` | `spaceShooterCannon` | плазмена цев | 96 × 320 | прозрачен | Gold and navy plasma cannon with cyan muzzle. |
| `space-shooter/blast` | `spaceShooterBlast` | взрив | 384 × 384 | прозрачен | Golden starship fireball with molten shards. |
| `space-shooter/ship` | `spaceShooterShip` | корабът на играча | 48 × 44 (@2x 96 × 88) | прозрачен | The player's small fighter from straight above, nose up: a swallow-tailed dart, dark navy hull with a polished gold edge, a cyan glass cockpit, two engine nozzles at the back (no flames – the game adds them); our own design, not any known ship |
| `space-shooter/probe` | `spaceShooterProbe` | кристална сонда | 1:1 (@2x 72 × 72) | прозрачен | An alien crystal probe from above: a violet six-sided crystal with a glowing pink core and two thin feelers, light from the top left |
| `space-shooter/rock` | `spaceShooterRock` | метеор | 1:1 (@2x 96 × 96) | прозрачен | A lumpy grey-brown meteor seen from above with three craters, round enough to turn in place (the game spins it) |
| `space-shooter/warden` | `spaceShooterWarden` | стражът | 88 × 56 (@2x 176 × 112) | прозрачен | A big wide armoured guardian ship from above, front down: deep teal plates with gold edges, one red glowing eye in the middle, two amber side pods, three short guns pointing down |

## Безкрайно бягане (`runner`) · пакет `gold` – ✅ свързано в Gold и лобито на 13.12.2026

Пистата, лисичката и препятствията засега са от кода (наш вид); от GPT са фонът, заглавието и – по желание – картините на пистата (без тях тя рисува своите).

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `runner/background` | `backgroundRunner` | фон | 2:3 | цял | An autumn forest edge at dusk for a phone screen: tall trees with red and gold leaves at the sides, a warm low sun, falling leaves; calm in the middle (the track goes there), no readable words, not the look of any known game |
| `runner/title` | `runnerTitle` | заглавие „БЕЗКРАЙНО БЯГАНЕ“ | 3:2 широко | прозрачен | The title plate with the words „БЕЗКРАЙНО БЯГАНЕ“ in the gold style of the other titles, a small running fox and a few autumn leaves on its side |
| `runner/forest` | `runnerForest` | гората зад пистата | 360 × 350 (@2x 720 × 700) | цял | Side view of an autumn forest at dusk, layered: an orange-violet sky with a low sun, far violet hills, dark firs, near trees with red and gold crowns; the bottom edge is the line where the path begins (no path in the picture), seamless left to right |
| `runner/fox` | `runnerFox` | лисичката | 62 × 46 (@2x 124 × 92) | прозрачен | A young red fox seen from the side running to the right, mid-stride, white chest and tail tip, dark legs; a friendly look of our own |
| `runner/stump` | `runnerStump` | пън | 36 × 38 (@2x 72 × 76) | прозрачен | A short cut tree stump from the side with rings on top and a bit of moss |
| `runner/logs` | `runnerLogs` | купчина дънери | 66 × 34 (@2x 132 × 68) | прозрачен | A small pile of cut logs from the side (three below, two above), light round ends |
| `runner/rock` | `runnerRock` | камък | 40 × 54 (@2x 80 × 108) | прозрачен | A tall grey boulder from the side with moss on top |
| `runner/branch` | `runnerBranch` | нисък клон | 84 × 326 (@2x 168 × 652) | прозрачен | A dark tree trunk on the right reaching from the top edge down, and a low thick branch going left from its foot with red and gold leaves hanging under it; the bottom 10 % is the leaves' edge, empty below |

## Лобито

Банерите и логата на седемте игри, сцената на шапката и фонът на секцията „Физика“: `lobby/banners/PROMPT.md` (номера 33–39, `header-physics`, `section-physics`). Към 8.12.2026 са вкарани и петте формата (`wide`, `tall`, `square`, `panorama`, `tower`) и логото за всяка от седемте игри, двата слоя на шапката и фонът на секцията. Оригиналните PNG файлове са описани в `docs/gpt-assets/delivered/lobby/README.md` (папката с доставките на GPT е само на компютъра на Мартин, не е в git).
