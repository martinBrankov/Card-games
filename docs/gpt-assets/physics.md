# Игри с физика

Седемте игри с физика (поръчани на 7.12.2026): Билярд, Плинко, Аерохокей, Мини голф, Прашка, Сливане, Пинбол. В лобито имат своя секция „Физика“.

**Стил:** „Злато“ ([README.md](README.md) → „Блок за стила“): истински картини, топла светлина отгоре вляво, злато, орех, слонова кост. Всяка игра има свой свят, описан в началото на раздела ѝ. Правилата за прозрачност, „без текст“ и комплекти са същите.

**Важно за физиката:** играта изчислява движението по кръгове и правоъгълници. Затова:

- **топките, шайбите, монетите и пуловете** са съвсем кръгли, гледани отгоре или отпред, и запълват платното (кръг, вписан в квадрата);
- **блоковете** (Прашка) са плоски правоъгълници, гледани право отстрани, без перспектива;
- **пироните, стените, флиперите и препятствията** са отделни картинки, които кодът слага на точно място. Платната и масите отдолу са **само повърхност и рамка, без тях**. Изключение: масите на Билярд и Аерохокей са цели, с джобовете / вратите, а Claude ги премерва.

Заглавията („БИЛЯРД“…) са на табела като при Шашки и Маджонг: тъмен орех, месинг, златни букви, на кирилица точно както е написано, „3:2 широко“ с прозрачен фон.

Всичко отива в `ai-team/data/assets/gpt/<игра>/<име>.png` (кодът без игра + `.png`: `billiards/ball-1` → `ai-team/data/assets/gpt/billiards/ball-1.png`).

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

## Мини голф (`mini-golf`) · пакет `gold` (`gold/games/mini-golf/`) – 🟡 частично: ✅ трева, пясък, вода, борд, дупка, препятствие, заглавие; ❌ още `flag`, `ball`, `tee`, `windmill`, `arrow`, `background` (засега нарисувани)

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

## Прашка (`slingshot`) · пакет `gold` (`gold/games/slingshot/`) – 🟡 почти: ✅ фон, земя, прашка, амфора, 5 блока, заглавие; ❌ още `stone`, `glass-plank`, `jar-gold` (засега нарисувани)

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

## Сливане (`merge`) · пакет `gold` (`gold/games/merge/`) – 🟡 почти: ✅ съкровища 1–9 и 11, сандък, хватка; 🟡 `item-10` (медальонът – временен от Claude, 8.12.2026: златен диск с червен емайл и звезда; да се различава от златната монета); ❌ още `background`, `title` (засега табела с текст). Съкровищата ги ползва и „Плъзни и слей“ ([puzzles.md](puzzles.md))

Свят: съкровища. Пускаш съкровища в сандък; две еднакви се сливат в по-голямото следващо. 11 нива, от малко към голямо. Всяко е **съвсем кръгло**, отпред, запълва платното и има свой цвят.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `merge/item-1` … `merge/item-11` | съкровищата | 1:1 | прозрачен | Round treasures seen from the front, each perfectly round and filling the canvas, glossy, one set (same light): 1 copper coin, 2 silver coin, 3 gold coin, 4 white pearl, 5 amber bead, 6 jade disc, 7 ruby cabochon, 8 sapphire cabochon, 9 emerald cabochon, 10 gold medallion with a laurel wreath, 11 a radiant diamond orb with a small gold crown on top (still round) |
| `merge/chest` | сандъкът | 2:3 (1024 × 1536) | прозрачен вътре | An open-top U-shaped treasure crate seen from the front: thick walnut walls on the left and right and a floor, gold corner fittings. **Everything between the walls is fully transparent** (the treasures are seen there) |
| `merge/dropper` | хватка горе | 1:1 | прозрачен | A golden claw seen from the front, open, hanging from the top edge, ready to release a treasure |
| `merge/background` | фон | 2:3 | цял | A treasure vault for a phone screen: stone arches, gold coins glinting in the dark, warm torch light; the middle calm |
| `merge/title` | заглавие „СЛИВАНЕ“ | 3:2 широко | прозрачен | The title plate with the word „СЛИВАНЕ“ |

## Пинбол (`pinball`) · пакет `gold` (`gold/games/pinball/`) – ✅ готово (7.12.2026; десният флипер е същата картина, обърната отгоре надолу)

Свят: нощно небе и арт деко – тъмносиньо, злато, рубин. Кодът слага стените, бъмперите и флиперите върху полето.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `pinball/playfield` | полето | 2:3 (1024 × 1536) | цял | Pinball playfield art seen from above: deep midnight blue with gold art deco rays and constellations, a softly glowing centre. NO walls, lanes, bumpers, flippers or holes (the game places them); the lower third darker and calmer |
| `pinball/ball` | топче | 1:1 | прозрачен | A chrome steel pinball from above, perfectly round, mirror shine |
| `pinball/bumper` | бъмпер | 1:1 | прозрачен | A round pop bumper from above: gold rim, ruby glass cap with a star, perfectly round |
| `pinball/flipper` | флипер | 3:2 широко | прозрачен | A pinball flipper from above lying horizontally: a tapered bat with a big round end on the left (the pivot) and a small round end on the right, white rubber edge, gold top. The game mirrors it for the right flipper |
| `pinball/kicker` | кикер | 1:1 | прозрачен | A triangular slingshot kicker from above (left one; the game mirrors it): a right triangle with the right angle at the bottom left, white rubber band along the long side, gold body |
| `pinball/target` | мишена | 1:1 | прозрачен | A small drop target from above: a rounded rectangle twice as wide as tall, glossy ruby with a gold edge, centred |
| `pinball/rail` | релса | 3:2 широко | прозрачен | A straight chrome wire rail / wall seen from above, lying horizontally, **the same all along its length** (it is stretched), rounded ends |
| `pinball/plunger` | пружина | 1:1 | прозрачен | The ball launcher from above: a chrome rod with a red knob and a spring, vertical |
| `pinball/background` | фон | 2:3 | цял | A dark arcade around a pinball cabinet for a phone screen: gold art deco lights, blue night; the middle calm |
| `pinball/title` | заглавие „ПИНБОЛ“ | 3:2 широко | прозрачен | The title plate with the word „ПИНБОЛ“ |

## Лобито

Банерите и логата на седемте игри, сцената на шапката и фонът на секцията „Физика“: `lobby/banners/PROMPT.md` (номера 33–39, `header-physics`, `section-physics`). Вкарани на 7.12.2026: всичко за Билярд, Плинко и Прашка, сцената и фонът на секцията; Аерохокей без `square` / `tall`; Мини голф само `wide` + лого; Сливане и Пинбол само `wide` (без лого). Лобито реже най-близката картина за липсващите форми.
