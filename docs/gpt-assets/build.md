# Строителни игри

Осемте строителни игри, поръчани на 8.12.2026: Мостостроител, Земетресение, Рампа, Камион с товар, Кран, Начертай пътя, Верижна машина и Релси. В лобито имат своя секция „Строене“.

**Сега:** ✅ всички картини по-долу са от GPT (8.12.2026), със заглавията; фоновете са 8-те пейзажа за целия екран (`build-fullscreen`, 9.12.2026). Временните на Claude (Pillow, `app/scripts/game-packs/placeholders.py`) бяха заменени по име. Камионът и количката са премерени: арките за колелата са над колелата (`TRUCK_BOX` в `CargoTruckGame`, `CAR_PICTURE` в `RampGame`).

**Стил:** „Злато“ ([README.md](README.md) → „Блок за стила“): истински картини, топла светлина отгоре вляво, злато, орех, слонова кост. Всяка игра има свой свят, описан в началото на раздела ѝ. Правилата за прозрачност, „без текст“ и комплекти са същите.

**Важно за тези игри:**

- **Гледаш отстрани.** Мостовете, кулите, камионите и кранът са в профил, без перспектива. Изключение са Релси (отгоре).
- **Гредите** (път, дърво, стомана, въже) са **дълги ленти, легнали хоризонтално**. Играта ги разпъва по дължината на всяка греда (от 20 до 160 px), затова украсата трябва да е равномерна по цялата дължина: без краища, болтове или надписи само в единия край.
- **Колелата са отделни картинки.** Камионът и количката се рисуват **без колела**: колелата се въртят сами. Оставят се само тъмни арки за тях.
- **Безшевните текстури** (скала, вода, пръст, кутията с частите) трябва да се повтарят без шев. Играта ги реди като плочки.
- **Един пейзаж за целия екран** (от 9.12.2026): `build-fullscreen/<игра>` (8 картини, 1182 × 1986, RGB, от Codex) е фонът на играта; полето е прозрачно върху него – без своя картина и рамка (Мартин: „бекграунд в бекграунда не ми харесва“). Вкарват се с `import.py` в `gold/games/<игра>/background@2x.webp`. Мястото, където играчът строи, трябва да е спокойно и не много тъмно: гредите се виждат върху него.
- **Старите** `<игра>/scene` (полето) и `<игра>/background` (фонът около него) вече **не се ползват** (редовете им в таблиците по-долу са история).

Всичко отива в `ai-team/data/assets/gpt/<игра>/<име>.png`. Кодът без играта плюс `.png`: `build/road` → `ai-team/data/assets/gpt/build/road.png`. Claude ги вкарва с `python3 -I app/scripts/game-packs/import.py` (таблицата `BUILD` там). Те отиват в `app/public/asset-packs/gold/games/<игра>/<име>@2x.webp`, на мястото на временните.

## Общи (`build`) · пакет `gold` (`gold/games/build/`) – ✅ готово (8.12.2026)

Ползват ги Мостостроител, Земетресение и Рампа (гредите, болтовете, скалата, водата, флагът), както и Камион с товар (камионът, колелото, дървото за мостчетата, водата, флагът).

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `build/road` | греда „път“ | 3:2 широко, лента 10:1 | прозрачен | A road deck beam lying horizontally, seen from the side: a dark asphalt top with a faint yellow dashed line, a riveted steel edge below. Even along its whole length (the game stretches it), no ends drawn |
| `build/wood` | греда „дърво“ | 3:2 широко, лента 10:1 | прозрачен | A wooden beam lying horizontally, seen from the side: warm oak with long grain, slightly rounded edges. Even along its whole length, no ends drawn |
| `build/steel` | греда „стомана“ | 3:2 широко, лента 10:1 | прозрачен | A red steel girder lying horizontally, seen from the side: a lattice web with rivets, painted deep red with worn edges. Even along its whole length, no ends drawn |
| `build/cable` | въже | 3:2 широко, лента 30:1 | прозрачен | A thick twisted steel cable lying horizontally, dark grey with a soft highlight. Even along its whole length |
| `build/joint` | болт | 1:1 | прозрачен | A round steel joint plate with a hexagonal bolt in the middle, seen straight on, brass rim |
| `build/anchor` | котва в скалата | 1:1 | прозрачен | A heavier round anchor plate: dark iron with a gold rim and a big bolt, seen straight on |
| `build/rock` | скала (текстура) | 1:1 | цял, безшевен | Seamless tileable texture of layered brown and grey rock seen from the side, no objects |
| `build/water` | вода (текстура) | 1:1 | цял, безшевен | Seamless tileable texture of deep blue river water with gentle ripples, seen from the side |
| `build/flag` | флаг на финала | 1:2 | прозрачен | A small red pennant flag on a thin wooden pole with a gold knob, standing upright |
| `build/truck` | камион с каросерия | 3:2 широко (камионът 2.4:1) | прозрачен | A yellow flatbed truck seen exactly from the side, facing right: the cab at the front (right), an open flat wooden bed at the back with low side boards, a short tailgate at the rear. WITHOUT wheels: only dark wheel arches (the game puts turning wheels there). The bed floor at about two thirds of the height |
| `build/wheel` | колело | 1:1 | прозрачен | A truck wheel seen straight from the side: black tyre, a silver hub with spokes so that its turning shows, perfectly round |

## Мостостроител (`bridge-builder`) · `gold/games/bridge-builder/` – ✅ готово (8.12.2026)

Свят: планински проходи – скали, реки и каньони в златен следобед. Мостът се строи от гредите (общи).

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `bridge-builder/scene` | полето – ❌ не се ползва (9.12.2026: един пейзаж) | 2:3 | цял | A wide mountain landscape for a side-view bridge game: a bright sky with soft clouds in the upper half, distant blue mountains and a hazy valley lower down. NO cliffs, river or bridge in the foreground (the game draws them); the middle calm and light |
| `bridge-builder/background` | фон | 2:3 | цял | The same mountains at dusk for a phone screen around the field; the middle calm and darker |
| `bridge-builder/title` | заглавие „МОСТОСТРОИТЕЛ“ | 3:2 широко | прозрачен | The title plate with the word „МОСТОСТРОИТЕЛ“ |

## Земетресение (`quake`) · `gold/games/quake/` – ✅ готово (8.12.2026)

Свят: строителна площадка в голям град – бетон, прах, небостъргачи в далечината.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `quake/scene` | полето – ❌ не се ползва (9.12.2026: един пейзаж) | 2:3 | цял | A city skyline far away under a light sky, seen from street level; the lower fifth a plain dusty ground line. The middle and the upper part calm (the tower is built there) |
| `quake/tank` | водна кула | 1:1 | прозрачен | A small copper water tank on four short legs with a conical roof, seen from the side; it sits on the top of the tower |
| `quake/slab` | бетонна основа | 3:2 широко, лента 9:1 | прозрачен | A thick concrete foundation slab seen from the side, slightly cracked, with steel anchor plates; even along its length |
| `quake/background` | фон | 2:3 | цял | The city at dusk with dust in the air, for a phone screen; the middle calm and darker |
| `quake/title` | заглавие „ЗЕМЕТРЕСЕНИЕ“ | 3:2 широко | прозрачен | The title plate with the word „ЗЕМЕТРЕСЕНИЕ“ |

## Рампа (`ramp`) · `gold/games/ramp/` – ✅ готово (8.12.2026)

Свят: каньон и реки в топла следобедна светлина. Количката скача от рампата.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `ramp/scene` | полето – ❌ не се ползва (9.12.2026: един пейзаж) | 2:3 | цял | A warm sky with clouds and distant soft hills for a side-view jumping game; no foreground ground or ramps (the game draws them); the middle calm |
| `ramp/car` | количката | 3:2 широко (2:1) | прозрачен | A small red sporty car seen exactly from the side, facing right, WITHOUT wheels (only dark wheel arches) |
| `ramp/background` | фон | 2:3 | цял | The canyon at sunset for a phone screen; the middle calm and darker |
| `ramp/title` | заглавие „РАМПА“ | 3:2 широко | прозрачен | The title plate with the word „РАМПА“ |

## Камион с товар (`cargo-truck`) · `gold/games/cargo-truck/` – ✅ готово (8.12.2026)

Свят: слънчева провинция – поляни, хълмове, дървени мостчета. Камионът, колелото и дървото са общите.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `cargo-truck/scene` | небето зад пътя – ❌ не се ползва (9.12.2026: един пейзаж) | 2:3 | цял | A sunny countryside sky with soft clouds and far green hills along the lower third (the road and the ground in front are drawn by the game); calm |
| `cargo-truck/ground` | пръст под пътя (текстура) | 1:1 | цял, безшевен | Seamless tileable texture of brown soil with small stones and roots, seen from the side |
| `cargo-truck/crate` | кашон | 1:1 | прозрачен | A wooden crate seen straight from the side, square, with a diagonal plank and darker edges |
| `cargo-truck/background` | фон | 2:3 | цял | The countryside at golden hour for a phone screen; the middle calm and darker |
| `cargo-truck/title` | заглавие „КАМИОН С ТОВАР“ | 3:2 широко | прозрачен | The title plate with the words „КАМИОН С ТОВАР“ |

## Кран (`crane`) · `gold/games/crane/` – ✅ готово (8.12.2026)

Свят: над покривите на града – небе, облаци, жълт кулокран.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `crane/scene` | полето – ❌ не се ползва (9.12.2026: един пейзаж) | 2:3 | цял | A tall blue sky with clouds, a low city skyline along the bottom edge; calm (the tower rises in the middle) |
| `crane/block` | етаж | 3:2 широко (2.4:1) | прозрачен | One floor of an apartment block seen straight from the front: warm brick or plaster, four windows in a row, a thin cornice at the top and bottom, flat ends |
| `crane/foundation` | основата | 3:1 | прозрачен | A concrete foundation block on the ground, seen from the front, wider than a floor |
| `crane/arm` | стрелата | лента 30:1 | прозрачен | The yellow lattice jib of a tower crane lying horizontally across the canvas, even along its length |
| `crane/trolley` | количката на куката | 3:2 | прозрачен | The small dark trolley that runs along the jib, with the top of the hook cable below it |
| `crane/background` | фон | 2:3 | цял | The city from high above at dusk for a phone screen; the middle calm and darker |
| `crane/title` | заглавие „КРАН“ | 3:2 широко | прозрачен | The title plate with the word „КРАН“ |

## Начертай пътя (`draw-path`) · `gold/games/draw-path/` – ✅ готово (8.12.2026)

Свят: тетрадка на дървено бюро – хартия на редове, мастило, златна чашка.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `draw-path/scene` | страницата – ❌ не се ползва (9.12.2026: един пейзаж) | 2:3 | цял | A sheet of lined notebook paper seen straight from above, faint blue lines and a red margin on the left, slightly warm, nothing written on it |
| `draw-path/ball` | топката | 1:1 | прозрачен | A glossy red ball, perfectly round, a highlight at the upper left |
| `draw-path/cup` | чашата | 3:2 широко (16:9) | прозрачен | A small golden cup shaped like a U seen from the side: a flat bottom and two short walls, open at the top, the inside empty |
| `draw-path/wall` | рафт / стена | лента 8:1 | прозрачен | A short wooden shelf seen from the side, even along its length |
| `draw-path/spikes` | шипове | лента 12:1 | прозрачен | A strip of grey metal spikes in a row on a dark base, seen from the side, even along its length |
| `draw-path/background` | фон | 2:3 | цял | A walnut desk with a fountain pen and an inkpot at the edges, for a phone screen; the middle calm and darker |
| `draw-path/title` | заглавие „НАЧЕРТАЙ ПЪТЯ“ | 3:2 широко | прозрачен | The title plate with the words „НАЧЕРТАЙ ПЪТЯ“ |

## Верижна машина (`contraption`) · `gold/games/contraption/` – ✅ готово (8.12.2026)

Свят: уютна работилница – дъска с дупки на стената, месинг, дърво, инструменти.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `contraption/scene` | стената на работилницата – ❌ не се ползва (9.12.2026: един пейзаж) | 2:3 | цял | A light pegboard workshop wall seen straight on, warm light, nothing hanging on it in the middle |
| `contraption/basket-front` | предната стена на кошницата (пред топчето) | – | – | ✅ изрязана от `basket` с код (Claude, 9.12.2026): без горния ръб и вътрешността; ако се смени `basket`, изрежи я пак (ред 56 px от 158, без дръжките) |
| `contraption/ball` | топката | 1:1 | прозрачен | A glossy gold ball, perfectly round |
| `contraption/basket` | кошницата | 3:2 широко (5:3) | прозрачен | A wicker basket seen from the side, open at the top, flat bottom, short straight walls |
| `contraption/pipe` | тръбата | 2:3 | прозрачен | A brass pipe coming down from the top, its mouth open at the bottom (the ball drops out of it) |
| `contraption/wall` | стена | лента 10:1 | прозрачен | A grey steel beam seen from the side, even along its length |
| `contraption/plank` | дъска | лента 10:1 | прозрачен | A wooden plank seen from the side, even along its length |
| `contraption/spring` | пружина | 4:1 | прозрачен | A spring trampoline seen from the side: a red pad on top, a zigzag steel spring, a dark base |
| `contraption/fan` | вентилатор | 1:1 | прозрачен | A round blue fan in a square frame seen straight on, a small gold arrow on its RIGHT side (it blows to the right; the game turns it) |
| `contraption/tray` | кутията с частите (текстура) | 1:1 | цял, безшевен | Seamless tileable dark walnut wood texture |
| `contraption/background` | фон | 2:3 | цял | The workshop around the wall, tools on shelves, for a phone screen; the middle calm and darker |
| `contraption/title` | заглавие „ВЕРИЖНА МАШИНА“ | 3:2 широко | прозрачен | The title plate with the words „ВЕРИЖНА МАШИНА“ |

## Релси (`rails`) · `gold/games/rails/` – ✅ готово (8.12.2026)

Свят: поляна, гледана отгоре – плочки с релси, малки гари, парен локомотив. **Всичко отгоре**, като дъска.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `rails/scene` | поляната – ❌ не се ползва (9.12.2026: един пейзаж) | 2:3 | цял | A meadow seen straight from above: short grass with tiny flowers, even, nothing else |
| `rails/straight` | права | 1:1 | цял | A square board tile seen from above: grass with a straight railway track running from the middle of the TOP edge to the middle of the BOTTOM edge (wooden sleepers, two steel rails). The track must meet the edges exactly in the middle |
| `rails/curve` | завой | 1:1 | цял | The same tile with a quarter-circle curve joining the middle of the TOP edge and the middle of the RIGHT edge |
| `rails/cross` | кръстовище | 1:1 | цял | The same tile with two straight tracks crossing: top–bottom and left–right |
| `rails/grass` | празна | 1:1 | цял | The same tile with grass only |
| `rails/rock` | камък | 1:1 | цял | The same tile with a big grey boulder in the middle |
| `rails/bolt` | болт | 1:1 | прозрачен | A small gold bolt head seen from above (marks a tile that cannot turn) |
| `rails/train` | локомотивът | 2:1 | прозрачен | A navy and gold steam locomotive seen straight from above, facing right |
| `rails/station` | гара | 1:2 | прозрачен | A small station building seen from above, its roof, standing upright |
| `rails/background` | фон | 2:3 | цял | Countryside with rail tracks seen from above at dusk, for a phone screen; the middle calm and darker |
| `rails/title` | заглавие „РЕЛСИ“ | 3:2 широко | прозрачен | The title plate with the word „РЕЛСИ“ |

## Преливане към пейзажа (9.12.2026) – ✅ готово (10.12.2026)

Мартин: „елементите в строителните игри да не са с такава рязка граница спрямо бекграунда; добави различни елементи около тях, които да помогнат за плавното преливане, но не рамки“. Вече е направено с код: скалата, пътят, земята и кутията с частите стигат до ръбовете на екрана и надолу зад бутоните, а встрани меко избледняват в пейзажа (`bleed` на `PhysicsField`). Тези 42 картини заглаждат останалите ръбове:

- **ленти** по ръба на скалата и пътя: трева отгоре, напукан ръб на стените;
- **неща, стъпили на тях**: туфи, храсти, камъни, купчини;
- **мъгла** на дъното на пропастта;
- **текстури**, които са в цвета на пейзажа на всяка игра.

Играта ги слага сама. ✅ Всичките 42 са от GPT (10.12.2026), вкарани с `import.py` (`DRESSING`) на мястото на временните на Claude със същите имена. Те вече са в `KEEP` на `placeholders.py` и не се презаписват. Завоят на Релси е със същата форма като стария (кука, но краищата му са точно в средата на ръбовете).

**Важно за тези картини:**

- **Лентите** (`…-top`, `…-side`) са **4:1 широки и безшевни отляво надясно**: играта ги повтаря по целия ръб. Долните **35 %** са плътни, в цвета и текстурата на скалата или земята. Над тях е украсата: стръкове трева, мъх, камъчета или напуканият ръб. Тя излиза нагоре и свършва назъбено върху **прозрачен** фон. Горните 10 % са само прозрачни. Без големи растения, без нещо само в единия край. Лентата за стена (`…-side`) играта завърта изправена: рисува се легнала, назъбеният ръб е горе.
- **Нещата, стъпили на земята** (туфи, храсти, камъни, купчини, дървета, ограда) се гледат **отстрани**, на **прозрачен** фон. **Долният им край е равен**: там стъпват на ръба. Без сянка на земята под тях. Светлината е топла, отгоре вляво, като на пейзажите.
- **Мъглата** е мека ивица. Тя избледнява до напълно прозрачно към **четирите** ръба, без нито една рязка граница.
- **Текстурите** (`rock`, `ground`) са **безшевни** и в цвета на пейзажа на играта (`build-fullscreen/<игра>`). Скалата трябва да изглежда като част от каньона, не като залепен блок.
- Всичко отива в `ai-team/data/assets/gpt/<папка>/<име>.png` по кода. Claude ги вкарва с `import.py` (таблицата `DRESSING`) и добавя ролите в `pack.json`.

### Общи (`build`) · `gold/games/build/` – Мостостроител, а и Рампа / Земетресение, докато нямат свои

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `build/rock-top` | `buildRockTop` | трева по горния ръб на скалата | 4:1 | прозрачен отгоре | A seamless horizontal strip to lay along the top edge of a warm golden sandstone cliff seen from the side: the lower 35 % weathered sandstone, above it a lip of short green grass, moss, a few tiny wildflowers and pebbles growing up, ending in ragged grass blades on transparency. Tiles left-right without a seam, even along its whole length |
| `build/rock-side` | `buildRockSide` | напуканият ръб на стената | 4:1 | прозрачен отгоре | A seamless horizontal strip of a broken, weathered sandstone edge laid horizontally (the face of a cliff, turned): the lower 35 % solid sandstone, above it a ragged chipped edge with small cracks and a few moss spots, ending on transparency. Tiles without a seam |
| `build/tuft-1` | `buildTuft1` | туфа трева | 1:1 | прозрачен | A small tuft of green grass with two tiny yellow wildflowers, side view, flat bottom |
| `build/tuft-2` | `buildTuft2` | туфа трева | 1:1 | прозрачен | A small tuft of grass and clover, side view, flat bottom, a little different from tuft-1 |
| `build/bush-1` | `buildBush1` | храст | 3:2 широко | прозрачен | A round green shrub with small leaves, side view, flat bottom, warm light from top left |
| `build/bush-2` | `buildBush2` | храст | 3:2 широко | прозрачен | A lower, wider bush with a few white flowers, side view, flat bottom |
| `build/stone-1` | `buildStone1` | камъни | 3:2 широко | прозрачен | Two or three rounded sandstone boulders lying together, side view, flat bottom |
| `build/stone-2` | `buildStone2` | камъни | 3:2 широко | прозрачен | A small heap of pebbles and one flat stone, side view, flat bottom |
| `build/mist` | `buildMist` | мъгла на дъното | 4:1 | прозрачен | A soft band of pale blue-white river mist, densest along the middle, fading to fully transparent on all four sides, no hard edges anywhere |

### Мостостроител (`bridge-builder`)

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `bridge-builder/rock` | `bridgeBuilderRock` | скалата (текстура) | 1:1 | цял, безшевен | Seamless tileable texture of warm golden layered sandstone seen from the side, the same rock and light as the canyon of `build-fullscreen/bridge-builder` |

### Рампа (`ramp`) – червен каньон по залез

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `ramp/rock` | `rampRock` | скалата (текстура) | 1:1 | цял, безшевен | Seamless tileable texture of red-orange desert sandstone in sunset light, side view, the rock of `build-fullscreen/ramp` |
| `ramp/rock-top` | `rampRockTop` | суха трева по ръба | 4:1 | прозрачен отгоре | Like `build/rock-top`, but red sandstone below and dry golden grass, a few small cactus pads and pebbles above |
| `ramp/rock-side` | `rampRockSide` | ръбът на стената | 4:1 | прозрачен отгоре | Like `build/rock-side`, in the red sandstone, no moss |
| `ramp/tuft` | `rampTuft` | суха туфа | 1:1 | прозрачен | A tuft of dry golden desert grass, side view, flat bottom |
| `ramp/shrub-1` | `rampShrub1` | храст | 3:2 широко | прозрачен | A grey-green sagebrush, side view, flat bottom, sunset light |
| `ramp/shrub-2` | `rampShrub2` | храст | 3:2 широко | прозрачен | A dry tumbleweed-like shrub with a few tiny orange flowers, side view, flat bottom |

### Земетресение (`quake`) – прашна строителна площадка

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `quake/ground` | `quakeGround` | земята (текстура) | 1:1 | цял, безшевен | Seamless tileable texture of dry packed earth with gravel seen from the side, the dusty ground of `build-fullscreen/quake` |
| `quake/ground-top` | `quakeGroundTop` | ръбът на земята | 4:1 | прозрачен отгоре | A seamless strip: the lower 35 % packed earth, above it gravel, small stones and a few dry weeds, ending on transparency |
| `quake/weeds` | `quakeWeeds` | бурени | 1:1 | прозрачен | A few dry weeds, side view, flat bottom |
| `quake/rubble-1` | `quakeRubble1` | купчина | 3:2 широко | прозрачен | A small pile of broken bricks and concrete chunks, side view, flat bottom |
| `quake/rubble-2` | `quakeRubble2` | купчина | 3:2 широко | прозрачен | A stack of cinder blocks and a few planks, side view, flat bottom |
| `quake/cone` | `quakeCone` | конус | 1:1 | прозрачен | An orange traffic cone with white stripes, side view, flat bottom |
| `quake/barrier` | `quakeBarrier` | преграда | 3:2 широко | прозрачен | A short red-and-white striped construction barrier on two feet, side view, flat bottom |

### Камион с товар (`cargo-truck`) – поляни и хълмове

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `cargo-truck/ground-top` | `cargoTruckGroundTop` | тревата покрай пътя | 4:1 | прозрачен отгоре | A seamless strip along the top of a dirt road seen from the side: the lower 35 % packed brown earth (the same as `cargo-truck/ground`), above it a green grassy verge with tiny flowers, ending in grass blades on transparency |
| `cargo-truck/tree-1` | `cargoTruckTree1` | дърво | 2:3 | прозрачен | A round leafy deciduous tree, side view, its trunk ending flat at the bottom, bright summer green |
| `cargo-truck/tree-2` | `cargoTruckTree2` | дърво | 2:3 | прозрачен | A taller tree with a lighter crown (a poplar or a birch), side view, flat bottom |
| `cargo-truck/fence` | `cargoTruckFence` | ограда | 3:1 | прозрачен | A short rustic wooden fence segment (three posts, two rails), side view, flat bottom |
| `cargo-truck/bush` | `cargoTruckBush` | храст | 3:2 широко | прозрачен | A round green bush, side view, flat bottom |
| `cargo-truck/flowers` | `cargoTruckFlowers` | цветя | 3:2 широко | прозрачен | A small patch of wildflowers (red poppies, white daisies) in grass, side view, flat bottom |
| `cargo-truck/reeds` | `cargoTruckReeds` | тръстика | 1:1 | прозрачен | A clump of reeds and cattails at a pond's edge, side view, flat bottom |

### Кран (`crane`) – строителна площадка

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `crane/ground` | `craneGround` | земята (текстура) | 1:1 | цял, безшевен | Seamless tileable texture of packed construction-site earth with gravel, seen from the side, warm evening light |
| `crane/ground-top` | `craneGroundTop` | ръбът на земята | 4:1 | прозрачен отгоре | A seamless strip: the lower 35 % packed earth, above it gravel, a few stones and short weeds, ending on transparency |
| `crane/bricks` | `craneBricks` | палет тухли | 3:2 широко | прозрачен | A wooden pallet stacked with red bricks, side view, flat bottom |
| `crane/pipes` | `cranePipes` | тръби | 3:2 широко | прозрачен | A neat stack of steel pipes seen from the side (their round ends towards us), flat bottom |
| `crane/barrier` | `craneBarrier` | преграда | 3:2 широко | прозрачен | A red-and-white striped construction barrier on two feet, side view, flat bottom |
| `crane/cone` | `craneCone` | конус | 1:2 | прозрачен | An orange traffic cone, side view, flat bottom |

### Верижна машина (`contraption`)

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `contraption/tray-top` | `contraptionTrayTop` | предният ръб на тезгяха | 4:1 | прозрачен отгоре | A seamless strip: the lower 35 % dark walnut (the same as `contraption/tray`), above it the rounded, lit front edge of an oak workbench top with a few curls of wood shavings, ending on transparency |

### Релси (`rails`) – плочките наново, с прозрачна поляна

Сега всяка плочка носи своя трева: дъската изглежда като кърпена на квадрати върху поляната на фона. Същите кодове и правила, както по-горе (гледани отгоре, релсите стигат точно средата на ръба). Само земята е **прозрачна**, а остават релсите, траверсите и малко чакъл под тях.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `rails/straight` | `railsStraight` | права | 1:1 | прозрачен | The straight track of `rails/straight` (top edge middle to bottom edge middle), sleepers, rails and a little gravel only, on transparency |
| `rails/curve` | `railsCurve` | завой | 1:1 | прозрачен | The curve of `rails/curve` (top middle to right middle), on transparency |
| `rails/cross` | `railsCross` | кръстовище | 1:1 | прозрачен | The crossing of `rails/cross`, on transparency |
| `rails/grass` | `railsGrass` | празна | 1:1 | прозрачен | Two or three tiny tufts of grass and a flower scattered on transparency (an empty tile: the meadow shows through) |
| `rails/rock` | `railsRock` | камък | 1:1 | прозрачен | The big grey boulder of `rails/rock`, on transparency, with a little grass at its foot |

Начертай пътя: нищо (хартията и линиите вече са едно).

## Рамката на плочките в Релси (10.12.2026) – ✅ нарисувано и свързано в Gold на 12.12.2026

Мартин: „рамките на квадратите на релсите трябва да се стилизират“. Около всяка плочка с релси стои рамка (под плочката, отгоре е поляната на фона).

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `rails/frame` | `railsFrame` | рамката на плочка | 1:1 | прозрачен отвътре | A square frame seen straight from above for a tile of a railway puzzle: a thin border (about 6 % of the width) of polished walnut with a fine gold inlay line on its inner edge and a small brass rivet in each corner, the WHOLE inside fully transparent; the frame touches all four edges of the canvas |

## Кулата на крана (10.12.2026) – ✅ нарисувано и свързано в Gold на 12.12.2026

Мартин: „за крана направи от дясната страна основата на крана“. Вдясно на Кран вече стои кула до стрелата: решетка, бетонна основа и кабина. Засега са временни картинки на Claude (`placeholders.py crane-tower`). Стилът е като на стрелата и количката (`crane/arm`, `crane/trolley`): жълта стомана, топла вечерна светлина отгоре вляво, гледано отстрани. Стрелата в играта е обърната и коренът ѝ е вдясно, на кулата.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `crane/mast` | `craneMast` | решетката на кулата | 1:3 висока (1024 × 1536, обектът в средата) | прозрачен | One straight section of a yellow steel lattice tower-crane mast, side view, standing upright: two vertical chords at the left and right edges with horizontal struts and diagonal braces between them (three square bays). It must repeat top to bottom WITHOUT a seam: the top edge continues into the bottom edge. Nothing else: no top, no foot, transparent around and between the steel |
| `crane/base` | `craneBase` | бетонната основа | 2:1 широко | прозрачен | The footing of a tower crane, side view: a wide concrete slab with a raised pedestal and ballast blocks, the mast's yellow foot brackets and bolts sticking up from the middle (the mast stands in them), flat bottom |
| `crane/cab` | `craneCab` | кабината | 4:3 | прозрачен | The operator's cab of a tower crane with its slewing ring under it, side view: a yellow steel cab with a big glass window on its LEFT side (towards the jib), a door, a small railing, flat bottom on the dark slewing ring |

Claude ги вкарва с `import.py` (вече са в таблицата: решетката е изрязана до стоманата и запазва цялата си височина, за да се повтаря; основата и кабината – до това, което се вижда). След това проверява на екран: кабината е 40 × 31 px (`CAB` в `CraneGame`), а основата е широка 60 px.
