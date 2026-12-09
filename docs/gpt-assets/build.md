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
