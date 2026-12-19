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

## Небесни мостове (sky-bridges)

3D игра от кубчета, но не с моделите на приключенията: светът е решетка от блокове и всяка страна на блок е плочка от една картинка-атлас. Героят, облаците и фарът са фигури от кутийки в кода (геометрия). Атласът сега е временен, от Claude (`scripts/game-packs/placeholders.py sky-bridges`). Играта го чете по ред и размер на мрежата, затова GPT трябва да спази реда.

| Код | Роля | Форма | Фон | Описание за GPT |
|---|---|---|---|---|
| sky-bridges/blocks | 🟡 `skyBridgesBlocks` (временен от Claude) | 1024 × 1024, мрежа 4 × 4 квадратни плочки по 256 px | Плътен, без рамки и фуги между плочките | A texture atlas for an original blocky world, pixel art: a 4 × 4 grid of square tiles, each tile drawn as 16 × 16 big square pixels (every pixel a 16 × 16 px square), flat front view, no perspective, no shadows outside a tile, every tile seamless so it repeats on neighbouring blocks. Row 1: (1) moss seen from above – green with lighter tufts and a few tiny white and yellow flowers; (2) the side of a moss block – brown soil with a wavy green moss band along the top edge and a few drips; (3) warm brown soil with darker pebbles; (4) blue-grey stone with thin cracks. Row 2: (5) tree bark – dark brown vertical stripes; (6) a cut log – light wood with concentric rings and a bark rim; (7) leaves – dark green with lighter leaves; (8) stone with three glowing cyan crystals set in it. Row 3: (9) warm wooden planks – horizontal boards with seams and small nails; (10) the side of a golden beacon – a gold frame round a glowing lantern window with a cross; (11) the top of the beacon – gold with a glowing sun; (12) dark basalt – dark grey columns. Row 4: empty, fully transparent. Original art, not the textures of any existing game. |
| sky-bridges (банери) | ❌ лоби | wide, tall, square, panorama, tower, logo | Плътен | Виж `lobby/banners/PROMPT.md`, № 123. |

Когато атласът дойде: смали го до 64 × 64 (плочка 16 px) с NEAREST, без размазване, запиши го без загуби (`lossless`) като `gold/games/sky-bridges/blocks.webp` и сложи `sky-bridges/blocks` в `KEEP` на `placeholders.py`.
