# 3D приключения

Илюстрации от GPT за 12 игри и панорама за фона на раздела. Всяка корица има пет формата в `lobby/banners/` — `wide`, `panorama`, `square`, `tall` и `tower`. Копията с половин размер са в `small/`. Имената на игрите се изписват от лобито.

| Код | Роля | Форма | Фон | Описание за GPT |
|---|---|---|---|---|
| section-adventures-panorama | ✅ Раздел | 2:1, 2048 × 1024 | Плътен | Cinematic painterly mountain valley at dawn, a red dragon banking over distant castles, clear space in the middle. |
| dragon-rider | ✅ Повелителят на драконите | 5 формата | Плътен | Crimson dragon with gold spines soaring over blue-roofed castles, original painterly art, centered subject with clear margins. |
| dino-valley | ✅ Праисторическата долина | 5 формата | Плътен | Green dinosaur with a gold eye in a volcanic palm forest, original painterly art, centered subject with clear margins. |
| reef-hunter | ✅ Господарят на океана | 5 формата | Плътен | Blue shark chasing orange fish among coral and purple jellyfish, original painterly art, centered subject with clear margins. |
| lost-island | ✅ Изгубеният остров | 5 формата | Плътен | Explorer in a blue jacket with a backpack on a tropical shore, original painterly art, centered subject with clear margins. |
| pirate-seas | ✅ Пиратски морета | 5 формата | Плътен | Wooden ship with red and cream striped sails in a turquoise archipelago, original painterly art, centered subject with clear margins. |
| my-kingdom | ✅ Моето кралство | 5 формата | Плътен | Crowned ruler in a crimson cape overlooking a colourful village, original painterly art, centered subject with clear margins. |
| ridge-rally | ✅ Екстремен офроуд | 5 формата | Плътен | Red off-road SUV approaching a striped checkpoint in a red canyon, original painterly art, centered subject with clear margins. |
| eagle-flight | ✅ Полетът на орела | 5 формата | Плътен | Bald eagle above a mountain lake, outstretched feathered wings, original painterly art, centered subject with clear margins. |
| last-light | ✅ Последният оцелял | 5 формата | Плътен | Survivor in an orange jacket carrying a flashlight through a violet twilight city, original painterly art, centered subject with clear margins. |
| star-voyage | ✅ Космическа одисея | 5 формата | Плътен | Ivory and red spacecraft with cyan engines flying past a ringed planet, original painterly art, centered subject with clear margins. |
| wild-west | ✅ Дивият запад | 5 формата | Плътен | Cowboy on a chestnut horse riding with wild mustangs, original painterly art, centered subject with clear margins. |
| savanna | ✅ Царят на саваната | 5 формата | Плътен | Golden lion with a chestnut mane by an acacia watering hole, original painterly art, centered subject with clear margins. |

## Сцени на приключенията

Файловете са в `app/public/asset-packs/adventures/`. В „Асети“ в пакета Gold има преглед на всеки нов модел и на графиките. Всички маршрути използват панорамите от orbit. Старите панорами и неизползваните части от depth остават в каталога.

| Файлове | Съдържание |
|---|---|
| lion, west, space, city, eagle, jeep, kingdom, island, shark, dino, dragon | ✅ 11 герои и превозни средства от Meshy (.glb) и съответните панорами от GPT (art/*.webp) |
| fort, acacia, cactus, palm, pine | ✅ Крепост и четири вида растителност от Meshy (.glb) |
| dry, dust, meadow, moss, reef, road, sand, trail | ✅ Осем текстури на терена от GPT (art/*.webp) |
| art/orbit/ · lion, west, space, city, eagle, jeep, kingdom, island, shark, dino, dragon, pirate | ✅ 12 панорами от GPT за пълен кръг, всяка от четири различни сектора, WebP 5632 × 232 |
| art/depth/ · plateau, grove, mesa, arch, ruins, factory | ✅ Шест отделни прозрачни пейзажа за саваната, каньоните и града |
| art/depth/ · falls, lake, palace, hamlet, alpine, tower | ✅ Шест отделни прозрачни пейзажа за езерото, кралството и дракона |
| art/depth/ · karst, palms, volcano, ferns, shelf, coral | ✅ Шест отделни прозрачни пейзажа за островите, джунглата и рифа |
| art/depth/nebula.webp | ✅ Звездна карта за „Космическа одисея“ под панорамата orbit/space.webp |
| art/edges.webp | ✅ Прозрачен атлас с треви, листа, корали, камъни и отломки |
| art/icons.webp | ✅ Прозрачен атлас с 16 златни икони за целите и действията |

## Небесни мостове (sky-bridges)

3D игра от кубчета, но не с моделите на приключенията: светът е решетка от блокове и всяка страна на блок е плочка от една картинка-атлас. Героят, облаците и фарът са фигури от кутийки в кода (геометрия). Атласът е готов и следва реда по-долу.

| Код | Роля | Форма | Фон | Описание за GPT |
|---|---|---|---|---|
| sky-bridges/blocks | ✅ `skyBridgesBlocks` | 1024 × 1024, мрежа 4 × 4 квадратни плочки по 256 px | Плътен, без рамки и фуги между плочките | A texture atlas for an original blocky world, pixel art: a 4 × 4 grid of square tiles, each tile drawn as 16 × 16 big square pixels (every pixel a 16 × 16 px square), flat front view, no perspective, no shadows outside a tile, every tile seamless so it repeats on neighbouring blocks. Row 1: (1) moss seen from above – green with lighter tufts and a few tiny white and yellow flowers; (2) the side of a moss block – brown soil with a wavy green moss band along the top edge and a few drips; (3) warm brown soil with darker pebbles; (4) blue-grey stone with thin cracks. Row 2: (5) tree bark – dark brown vertical stripes; (6) a cut log – light wood with concentric rings and a bark rim; (7) leaves – dark green with lighter leaves; (8) stone with three glowing cyan crystals set in it. Row 3: (9) warm wooden planks – horizontal boards with seams and small nails; (10) the side of a golden beacon – a gold frame round a glowing lantern window with a cross; (11) the top of the beacon – gold with a glowing sun; (12) dark basalt – dark grey columns. Row 4: empty, fully transparent. Original art, not the textures of any existing game. |
| sky-bridges (банери) | ✅ лоби | wide, tall, square, panorama, tower, logo | Плътен | Виж `lobby/banners/PROMPT.md`, № 123. |

Атласът е записан без загуби в `gold/games/sky-bridges/blocks.webp` (64 × 64 px, филтър NEAREST в играта).

## Супер Заек (super-rabbit)

В основното ниво 2 опората `amberPillar` е от кленови корени и заоблени камъни със златиста трева. Питите остават в „Меден лабиринт“.

В `RabbitRegions.ts` всеки маршрут има своя двойка декори в `TRAIL_PLANES`. За нива 2–5 GPT генерира прозрачни изображения за опорите `Beam`, веригите `Rope`, стълбите `Climb`, декорите `Scene` и `Bank`, плочите `Step4/5` и стените `Wall`. Подводната шахта използва `Depth`, а `Pool` с водна линия се вижда само отвъд преградата при изплуване. Фоновете са с оригиналните цветове.

В пакета gold са прерисувани `log` и `ledge` за гората и четирите моста `Arch`. В нива 2–5 късите плочи `Pad` и дългите участъци `Shelf` са отделни рисунки с еднакъв вид камък за всеки свят. В тематичните поднива плочите `Step` се повтарят по дължината на терена.

В пакета gold новите версии на `Pillar` за четирите региона са без вградено въже. Веригата се движи отделно върху опората. Обновени са и `Crag` и `Pool`. При гмуркане се виждат осемте риби `reefFish0–7`, водораслите `kelp0–3` и скалистото дъно `reefFloor`. Двойките `Spire` и `Bank` за `clockwork`, `snowCastle`, `shipwreck` и `pearl` са предназначени за тематичните бонус помещения.

В поднивата `TRAIL_PLANES` избира декори за всяко от 30-те помещения. Новите прозрачни WebP файлове в `gold/games/super-rabbit` са по двойки с имена `basalt`, `hollow`, `iceberg`, `obelisk`, `sandstone` и `fanCoral`. Вариантите `Spire` са високи обекти зад пътеката, а `Bank` са ниски групи за преден план. Далечният фон се движи с най-много 22% от скоростта на камерата, следващите слоеве с 62%, 100% и 124%.

Външните сцени на нива 2–5 използват осем прозрачни WebP файла в пакета gold. За всяка от темите `amber`, `glacier`, `lagoon` и `tempest` вариантът `Grove` (384×620) е зад пътеката, а `Thicket` (384×310) се използва и на преден план. Двата слоя се движат с 62% и 124% от скоростта на камерата.

За нива 2–5 са предвидени двойките наземен и летящ противник `boar.glb` и `wasp.glb`, `golem.glb` и `owl.glb`, `crab.glb` и `pufferfish.glb`, `knight.glb` и `eye.glb`. Моделите още не са генерирани. След добавяне в пакета и регистрация в `app/src/components/rabbit-models.json` играта ги зарежда при среща с противника. Докато файлът липсва или се зарежда, остава видим сегашният противник.

Картинките на играта са готови и са в `gold/games/super-rabbit/`; 3D моделите на заека, горските врагове и петте пазители са в `super-rabbit/`. Горските врагове са направени в Meshy по картинките `ogre` и `bat`. По тайните пътеки рогатото чудовище и прилепът сменят окраската си. Предишните пет пазители остават в архива на пакета. Петте банера са в лобито.

| Код | Роля | Форма | Фон | Описание за GPT |
|---|---|---|---|---|
| super-rabbit/hero.glb | ✅ 3D заек | 11 клипа | GLB | Клякането и пълзенето са адаптирани от запазения клип за клякане от Meshy. Крилото е част от модела в Three.js. Плуването е пренесено от Meshy Swim Forward (569). За climb, swing и glide са адаптирани съответно ходене, скок и покой от Meshy с допълнителни пози на гръбнака, лапите и краката. |
| super-rabbit/shield, open-chest | ✅ `rabbitShield`, `rabbitOpenChest` | до 256×256 | прозрачни | Щитът в раницата и на бутона, отворен магически сандък. |
| super-rabbit/dormant, goldenLeaves | ✅ `rabbitDormant`, `rabbitGoldenLeaves` | 1024×1536, ширина 512 | плътен фон и прозрачна шума | Изсъхналият Златен дъб и листата на първия съживен клон. |
| super-rabbit/{amber,glacier,lagoon,tempest}Portrait, PortraitPath0–3, PortraitPool, PortraitDive | ✅ | 502×758 | плътен | Вертикални фонове за нива 2–5, петте пътеки и стаите с акваланг. |
| super-rabbit/{amber,glacier,lagoon,tempest}Path0–3, Pool, Depth | ✅ | различни | плътен | Тайни пътеки, басейни и дълбочини за нива 2–5. |
| super-rabbit/{amber,glacier,lagoon,tempest}Step0–3, Door, Exit, Cluster, Crag, Rungs, Arch, Pillar, Chain | ✅ | различни | прозрачен | Собствен терен, декор, портали и препятствия за всеки свят. |
| super-rabbit/amber, glacier, lagoon, tempest | ✅ | 623×623 | плътен | Панорами за кехлибарената гора, ледника, кораловите острови и крепостта. |
| super-rabbit/amberShelf, glacierShelf, lagoonShelf, tempestShelf | ✅ | 1254×232–256 | прозрачен | Платформи и скални пластове за нива 2–5. |
| super-rabbit/map | ✅ `rabbitMap` | 1024×1536 | плътен | Карта на Слънчевата гора с древния дъб и настъпващата сянка. |
| super-rabbit/forest, ground, ledge, tree, bush, carrot, gem, heart, ogre, bat, gate | ✅ `rabbitForest` … `rabbitGate` | различни | forest плътен, другите прозрачни | Слънчева гора, земя, платформа, дърво, храст, морков, кристал, сърце, двама врагове и портата. |
| super-rabbit/door, coin, key, acorn, feather, moon, sun | ✅ тайни пътеки | квадрат | прозрачен | Врата, монета и петте реликви. |
| super-rabbit/ember, moss, frost, shade, scarab | ✅ пет свята | 2:1 | плътен | Всеки има и платформа (`-ledge`) и архивна картинка на предишния пазител (`-guard`). |
| super-rabbit/energy-arc | ✅ магия | 1:2 | прозрачен | Синя енергийна дъга от дланите. |
| super-rabbit/lavaDoor, groveDoor, iceDoor, moonDoor, sunDoor, reefDoor | ✅ входове | квадрат | прозрачен | Пет тематични портала и коралова пещера. |
| super-rabbit/wood-{bag,bomb,grenade,sling,blaster,glider}, bolt | ✅ арсенал | квадрат | прозрачен | Горска екипировка и делтапланер. |
| super-rabbit/chest, flag, wings, mask, tank | ✅ терен и екипировка | различни | прозрачен | Катерене, плуване, летене, запазване. |
| super-rabbit/lake, oak, log, sprig, stones, meadow | ✅ гора | различни | прозрачен | Езеро с брегове, клон за лианата, кух дънер, листа и скала. Скалите и полянките прикриват ръбовете. |
| super-rabbit/rootLadder, livingVine, vineCrown, vineStrip | ✅ катерене | различни | прозрачен | Стълба от корени, лиана с анимирана текстура и разклонение. |
| super-rabbit/passage | ✅ `rabbitPassage` | 1536×1024 | плътен | Подводен тунел с два отвора, вътрешен басейн и сух бряг. Рибите, водораслите и светлината се анимират в играта. |
| super-rabbit/valley, shaft, deepbank | ✅ гора и подводни проходи | различни | плътен | Долина с мелница, подводен проход и суха пещера. |
| super-rabbit/abyss, grotto | ✅ пейзажи | широк | плътен | Пропаст с водопади и пещера с акваланг. |
| super-rabbit (банери) | ✅ лоби | wide, panorama, square, tall, tower | Плътен | Виж `lobby/banners/PROMPT.md`, № 124. |

## Пиратски морета · 3D сцена

Файловете за самата игра са в `app/public/asset-packs/gold/games/pirate-seas/`. Панорамата е от GPT. За петте модела от Meshy има WebP миниатюри в „Асети“ на пакет „Злато“. Пристанището ползва съществуващия `adventures/dock.glb`.

| Файл | Роля | Източник |
|---|---|---|
| `horizon.webp` | Хоризонт, 2172 × 724, плътен фон | GPT · Tropical ocean horizon with sunlit cliffs, a natural arch, distant blue peaks and cumulus clouds. |
| `schooner.glb` | Шхуна на играча | Meshy |
| `sloop.glb` | Пиратски ветроходи с червени платна | Meshy |
| `dinghy.glb` | Гребни лодки | Meshy |
| `island.glb` | Пясъчни острови с палми | Meshy |
| `chest.glb` | Сандъци със златен обков | Meshy |
