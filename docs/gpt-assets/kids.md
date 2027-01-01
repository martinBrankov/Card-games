# Игри за малки деца: Двойки, Форми, Балони

Три игри за деца на 3–6 години, поръчани на 8.12.2026. В лобито имат своя секция „Деца“.

**Сега:** ✅ всички картини по-долу са от GPT (8.12.2026), със заглавията. Временните на Claude (Pillow, `app/scripts/game-packs/placeholders.py kids pairs shapes balloons`) бяха заменени по име.

**Стил – различен от другите игри:** светъл, весел, детски. Като илюстрация в хубава детска книжка или детско приложение: меки закръглени форми, ярки чисти цветове, мека светлина, без страшни неща и без текст. Златото и орехът на „Злато“ остават само в рамките (гръб на картата, дъската). Животните са **сладки, приятелски, с големи очи**, гледани отпред, всички в **един и същ стил и размер**.

**Важно:**

- **Без текст и без числа** по картините (числата на балоните ги пише играта).
- **Прозрачен фон** за всичко освен фоновете и небето. Нищо не опира в ръба.
- Формите и балоните са **комплект**: еднаква светлина (отгоре вляво), еднакъв размер, всеки със свой ясен цвят.
- **Фонът** (`<игра>/background`) е целият екран около играта (2:3, 1024 × 1536). Средата е спокойна, а горе и долу може да има украса. Светъл е, защото играта е за деца.

Всичко отива в `docs/gpt-assets/delivered/<игра>/<име>.png`. Кодът без играта плюс `.png`: `pairs/animal-1` → `docs/gpt-assets/delivered/pairs/animal-1.png`. Claude ги вкарва с `python3 -I app/scripts/game-packs/import.py` (таблицата `KIDS` там). Те отиват в `app/public/asset-packs/gold/games/<игра>/<име>@2x.webp`, на мястото на временните.

За изданието от 13.12.2026 „Азбука“ използва 25 собствени картинки и котето, жабката и лъвчето от „Двойки“. „Звуци на животни“ добавя крава, овца, пате, конче и петле. „Броене“ и „Лабиринт“ използват общите фигури и животни. За четирите игри широките и квадратните банери идват от `lobby/<id>-cover.png`, вертикалните от `lobby/<id>-portrait.png`, а логата от `<id>/title.png`.

## Общо (`kids`) · пакет `gold` (`gold/games/kids/`) – ✅ готово

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `kids/star` | звездата на брояча | 1:1 | прозрачен | A plump, shiny gold star with soft rounded points, a gentle highlight top-left, cheerful; no face |

## Двойки (`pairs`) · `gold/games/pairs/` – ✅ готово

Игра на памет: квадратни карти с гръб нагоре; под всяка има животно. Животното се рисува **само** (лице или цяло, седнало), **без картата**: играта го слага върху лицето на картата (`pairs/front`).

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `pairs/animal-1` | котка | 1:1 | прозрачен | A cute ginger kitten face, big shiny eyes, pink nose, small smile, round cheeks; children's book style |
| `pairs/animal-2` | куче | 1:1 | прозрачен | A cute puppy face with floppy brown ears, big eyes, black nose, tongue out a little |
| `pairs/animal-3` | мече | 1:1 | прозрачен | A cute brown teddy bear face with round ears and a light muzzle |
| `pairs/animal-4` | жаба | 1:1 | прозрачен | A cute green frog face with big eyes on top and a wide smile |
| `pairs/animal-5` | прасе | 1:1 | прозрачен | A cute pink piglet face with a round snout and little ears |
| `pairs/animal-6` | пиле | 1:1 | прозрачен | A cute round yellow chick with an orange beak and a small tuft |
| `pairs/animal-7` | зайче | 1:1 | прозрачен | A cute white bunny face with long pink-lined ears and two front teeth |
| `pairs/animal-8` | лъв | 1:1 | прозрачен | A cute lion cub face with a fluffy orange mane |
| `pairs/back` | гръб на картата | 1:1 | прозрачен | The back of a square memory card with rounded corners: deep sky blue with a gold border and a big friendly gold star in the middle, tiny stars around; seen straight on |
| `pairs/front` | лице на картата | 1:1 | прозрачен | The face of the same card: plain warm ivory with a soft gold border, empty (the game puts the animal on it) |
| `pairs/background` | фон | 2:3 | цял | A light pastel nursery wall: sky blue fading to soft pink, little clouds, stars and confetti dots; the middle calm |
| `pairs/title` | заглавие „ДВОЙКИ“ | 3:2 широко | прозрачен | The title plate with the word „ДВОЙКИ“ in a playful style |

## Форми (`shapes`) · `gold/games/shapes/` – ✅ готово

Сортер на форми: дървена дъска с дупки и цветни дървени форми. **Дупките играта ги прави сама** от сянката на формата, затова се рисуват само формите и празната дъска.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `shapes/circle` | кръг | 1:1 | прозрачен | A chunky painted wooden toy shape seen from above: a red circle with soft bevelled edges and a little wood grain, glossy paint |
| `shapes/square` | квадрат | 1:1 | прозрачен | The same toy style: a blue square with rounded corners |
| `shapes/triangle` | триъгълник | 1:1 | прозрачен | The same toy style: a green triangle pointing up |
| `shapes/star` | звезда | 1:1 | прозрачен | The same toy style: a yellow five-pointed star |
| `shapes/heart` | сърце | 1:1 | прозрачен | The same toy style: a pink heart |
| `shapes/hexagon` | шестоъгълник | 1:1 | прозрачен | The same toy style: an orange hexagon |
| `shapes/board` | дъската | 36:25 (1440 × 1000) | прозрачен | A light birch-wood toy board seen from straight above, rounded corners, a darker wooden rim; EMPTY – no holes (the game cuts them) |
| `shapes/background` | фон | 2:3 | цял | A bright, cosy playroom: a warm cream wall with colourful polka dots and a light wooden floor at the bottom; the middle calm |
| `shapes/title` | заглавие „ФОРМИ“ | 3:2 широко | прозрачен | The title plate with the word „ФОРМИ“ in a playful style |

## Балони (`balloons`) · `gold/games/balloons/` – ✅ готово

Балоните летят нагоре по небето. Всеки балон е **с конеца**, изправен, а кръглата му част е в горните две трети на картинката. Върху някои балони играта пише число, затова средата на балона трябва да е **гладка, без шарки**.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `balloons/red` | червен балон | 2:3 | прозрачен | A shiny round party balloon, red, with a soft highlight top-left, a little knot and a curly white string hanging below; plain middle (no pattern) |
| `balloons/yellow` | жълт балон | 2:3 | прозрачен | The same balloon, yellow |
| `balloons/green` | зелен балон | 2:3 | прозрачен | The same balloon, green |
| `balloons/blue` | син балон | 2:3 | прозрачен | The same balloon, blue |
| `balloons/purple` | лилав балон | 2:3 | прозрачен | The same balloon, purple |
| `balloons/orange` | оранжев балон | 2:3 | прозрачен | The same balloon, orange |
| `balloons/sky` | небето на полето | 3:4 (768 × 1024) | цял | A bright cartoon sky for children: blue at the top, soft white clouds, a smiling-free simple sun in the top right, rolling green hills along the bottom edge; the middle open sky |
| `balloons/background` | фон | 2:3 | цял | The same sunny sky and hills, softer and a little blurred, for the phone screen around the field |
| `balloons/title` | заглавие „БАЛОНИ“ | 3:2 широко | прозрачен | The title plate with the word „БАЛОНИ“ in a playful style |

## Оцветяване (`colouring`) · `gold/games/colouring/` – ✅ свързано в Gold и лобито на 13.12.2026

Книжка за оцветяване. Самите картинки за оцветяване са от кода (части, които пръстът улучва – геометрия), боите също. От GPT са фонът, заглавието и – по желание – листът под картинката.

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `colouring/background` | фон | 2:3 | цял | A bright, cosy children's art corner: a light wall with a few children's drawings pinned up at the top, crayons and paint pots on a shelf at the bottom; the middle calm and light; no text |
| `colouring/title` | заглавие „ОЦВЕТЯВАНЕ“ | 3:2 широко | прозрачен | The title plate with the word „ОЦВЕТЯВАНЕ“ in a playful style, a few crayons and a paint splash beside it |
| `colouring/paper` | листът | 360 × 340 (@2x 720 × 680) | цял | A sheet of thick cream drawing paper seen straight on, a very soft texture, slightly lighter in the middle, empty (the game draws the picture on it); no frame (the game adds the gold edge) |

## Азбука (`alphabet`) · `gold/games/alphabet/` – ✅ свързано в Gold и лобито на 13.12.2026

Карта с картинка и дума за всяка буква (без Ъ и Ь). Докато картинките ги няма, картата показва знак (емоджи) – той не е наш вид. Всички 28 картинки са **комплект**: един стил, една светлина (отгоре вляво), предметът сам и в средата, без текст и без букви. Думите са в `app/src/game/alphabet/rules.ts` → `WORDS`.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `alphabet/background` | `backgroundAlphabet` | фон | 2:3 | цял | A light, cheerful classroom corner for small children: an alphabet garland of wooden letter blocks at the top, crayons and books at the bottom; the middle calm and light; no readable words |
| `alphabet/title` | `alphabetTitle` | заглавие „АЗБУКА“ | 3:2 широко | прозрачен | The title plate with the word „АЗБУКА“ in a playful style, three wooden letter blocks (А, Б, В) beside it |
| `alphabet/bus` | `alphabetBus` | А – автобус | 1:1 | прозрачен | A friendly yellow city bus seen from the side, alone, centred, children's book style |
| `alphabet/banana` | `alphabetBanana` | Б – банан | 1:1 | прозрачен | A ripe yellow banana, alone, centred, children's book style |
| `alphabet/train` | `alphabetTrain` | В – влак | 1:1 | прозрачен | A small red toy steam train, alone, centred, children's book style |
| `alphabet/mushroom` | `alphabetMushroom` | Г – гъба | 1:1 | прозрачен | A red mushroom with white spots, alone, centred, children's book style |
| `alphabet/watermelon` | `alphabetWatermelon` | Д – диня | 1:1 | прозрачен | A slice of watermelon with black seeds, alone, centred, children's book style |
| `alphabet/fir` | `alphabetFir` | Е – елха | 1:1 | прозрачен | A green fir tree, alone, centred, children's book style |
| `alphabet/frog` | `alphabetFrog` | Ж – жаба | 1:1 | прозрачен | A cute green frog sitting, alone, centred, children's book style |
| `alphabet/bunny` | `alphabetBunny` | З – зайче | 1:1 | прозрачен | A cute white bunny sitting, alone, centred, children's book style |
| `alphabet/toy` | `alphabetToy` | И – играчка | 1:1 | прозрачен | A soft brown teddy bear toy, alone, centred, children's book style |
| `alphabet/yo-yo` | `alphabetYoYo` | Й – йо-йо | 1:1 | прозрачен | A red yo-yo on its string, alone, centred, children's book style |
| `alphabet/cat` | `alphabetCat` | К – котка | 1:1 | прозрачен | A cute ginger cat sitting, alone, centred, children's book style |
| `alphabet/lion` | `alphabetLion` | Л – лъв | 1:1 | прозрачен | A cute lion cub with a fluffy mane, alone, centred, children's book style |
| `alphabet/carrot` | `alphabetCarrot` | М – морков | 1:1 | прозрачен | An orange carrot with green leaves, alone, centred, children's book style |
| `alphabet/scissors` | `alphabetScissors` | Н – ножица | 1:1 | прозрачен | A pair of children's scissors with round blue handles, alone, centred, children's book style |
| `alphabet/cloud` | `alphabetCloud` | О – облак | 1:1 | прозрачен | A soft white fluffy cloud, alone, centred, children's book style |
| `alphabet/chick` | `alphabetChick` | П – пиле | 1:1 | прозрачен | A cute round yellow chick, alone, centred, children's book style |
| `alphabet/fish` | `alphabetFish` | Р – риба | 1:1 | прозрачен | A cute blue fish, alone, centred, children's book style |
| `alphabet/sun` | `alphabetSun` | С – слънце | 1:1 | прозрачен | A bright yellow sun with short rays (no face), alone, centred, children's book style |
| `alphabet/cake` | `alphabetCake` | Т – торта | 1:1 | прозрачен | A birthday cake with candles, alone, centred, children's book style |
| `alphabet/ear` | `alphabetEar` | У – ухо | 1:1 | прозрачен | A child's ear, simple and friendly, alone, centred, children's book style |
| `alphabet/flamingo` | `alphabetFlamingo` | Ф – фламинго | 1:1 | прозрачен | A pink flamingo standing on one leg, alone, centred, children's book style |
| `alphabet/bread` | `alphabetBread` | Х – хляб | 1:1 | прозрачен | A round loaf of bread, alone, centred, children's book style |
| `alphabet/flower` | `alphabetFlower` | Ц – цвете | 1:1 | прозрачен | A pink flower with a green stem, alone, centred, children's book style |
| `alphabet/umbrella` | `alphabetUmbrella` | Ч – чадър | 1:1 | прозрачен | An open red umbrella, alone, centred, children's book style |
| `alphabet/chocolate` | `alphabetChocolate` | Ш – шоколад | 1:1 | прозрачен | A bar of chocolate, a corner unwrapped, alone, centred, children's book style |
| `alphabet/shield` | `alphabetShield` | Щ – щит | 1:1 | прозрачен | A knight's round shield, blue with a gold rim, alone, centred, children's book style |
| `alphabet/iron` | `alphabetIron` | Ю – ютия | 1:1 | прозрачен | A white and turquoise clothes iron with red steam buttons and a silver soleplate, alone, centred, children's book style |
| `alphabet/apple` | `alphabetApple` | Я – ябълка | 1:1 | прозрачен | A shiny red apple with a leaf, alone, centred, children's book style |

## Броене (`counting`) · `gold/games/counting/` – ✅ свързано в Gold и лобито на 13.12.2026

Нещата за броене са готовите картини на Двойки, Балони и Форми. От GPT са само фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `counting/background` | `backgroundCounting` | фон | 2:3 | цял | A light, sunny children's play corner: an abacus with colourful beads and a few toy blocks at the bottom, bunting with dots (no numbers) at the top; the middle calm and light; no text |
| `counting/title` | `countingTitle` | заглавие „БРОЕНЕ“ | 3:2 широко | прозрачен | The title plate with the word „БРОЕНЕ“ in a playful style, three colourful wooden beads beside it |

## Лабиринт (`maze`) · `gold/games/maze/` – ✅ свързано в Gold и лобито на 13.12.2026

Лабиринтът е от кода (геометрия); животинките са готовите на Двойки, целта – звездата `kids/star`. От GPT са само фонът и заглавието.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `maze/background` | `backgroundMaze` | фон | 2:3 | цял | A sunny children's garden: low trimmed hedges and flowers at the bottom, a few butterflies and a soft blue sky at the top; the middle calm and light; no text |
| `maze/title` | `mazeTitle` | заглавие „ЛАБИРИНТ“ | 3:2 широко | прозрачен | The title plate with the word „ЛАБИРИНТ“ in a playful style, a little green hedge and a gold star beside it |

## Звуци на животни (`animal-sounds`) · `gold/games/animal-sounds/` – ✅ свързано в Gold и лобито на 13.12.2026

Котенцето, кученцето, жабката, прасенцето, пиленцето и лъвчето са картините на Двойки. Нужни са още 5 животни **в същия стил като животните на Двойки** (`pairs/animal-*`: лице отпред, големи очи, един размер), докато дойдат – знак (емоджи). Звуците са от кода (синтез).

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `animal-sounds/cow` | `animalSoundsCow` | крава | 1:1 | прозрачен | A cute cow face with black-and-white patches, pink muzzle, little horns; same style and size as the Pairs animals |
| `animal-sounds/sheep` | `animalSoundsSheep` | овца | 1:1 | прозрачен | A cute fluffy white sheep face with a soft dark face and curly wool on top; same style |
| `animal-sounds/duck` | `animalSoundsDuck` | пате | 1:1 | прозрачен | A cute yellow duckling face with an orange bill; same style |
| `animal-sounds/horse` | `animalSoundsHorse` | конче | 1:1 | прозрачен | A cute brown pony face with a light mane; same style |
| `animal-sounds/rooster` | `animalSoundsRooster` | петле | 1:1 | прозрачен | A cute rooster face with a red comb and wattle and a yellow beak; same style |
| `animal-sounds/background` | `backgroundAnimalSounds` | фон | 2:3 | цял | A bright cartoon farmyard: a red barn and a fence at the bottom, a sunny sky with soft clouds at the top; the middle calm and light; no text |
| `animal-sounds/title` | `animalSoundsTitle` | заглавие „ЗВУЦИ НА ЖИВОТНИ“ | 3:2 широко | прозрачен | The title plate with the words „ЗВУЦИ НА ЖИВОТНИ“ in a playful style, a little musical note and a paw print beside it |

## Пъзел от 4–9 парчета (`kids-jigsaw`) · `gold/games/kids-jigsaw/` – ✅ шест оригинални картинки, фон и заглавие в Gold

Шест квадратни картинки за пъзел за малки деца: светли, весели, с ясни големи форми и различни цветове в четирите четвъртини (така и 4 парчета се различават), без текст.

| код | роля | какво | форма | фон | описание |
|---|---|---|---|---|---|
| `kids-jigsaw/picture-1` | `kidsJigsawPicture1` | картинка 1 | 1:1 (1024 × 1024) | цял | A cute cartoon farm: a red barn, a cow and a piglet in front of it, a yellow sun and a blue sky, green grass |
| `kids-jigsaw/picture-2` | `kidsJigsawPicture2` | картинка 2 | 1:1 | цял | A happy hot-air balloon ride: a striped balloon with a teddy bear in the basket over rolling hills and a rainbow |
| `kids-jigsaw/picture-3` | `kidsJigsawPicture3` | картинка 3 | 1:1 | цял | Under the sea: a smiling orange fish, a turtle and a crab among coral and bubbles in blue water |
| `kids-jigsaw/picture-4` | `kidsJigsawPicture4` | картинка 4 | 1:1 | цял | A toy train with three colourful wagons full of toys going over a little bridge in a meadow with flowers |
| `kids-jigsaw/picture-5` | `kidsJigsawPicture5` | картинка 5 | 1:1 | цял | A snowy winter garden: a snowman with a red scarf, a little fox and a fir tree with lights under the evening sky |
| `kids-jigsaw/picture-6` | `kidsJigsawPicture6` | картинка 6 | 1:1 | цял | A rocket with a friendly kitten astronaut flying past a smiling moon and colourful planets among stars |
| `kids-jigsaw/background` | `backgroundKidsJigsaw` | фон | 2:3 | цял | A bright children's playroom: a few big soft puzzle pieces on the floor at the bottom, bunting at the top; the middle calm and light; no text |
| `kids-jigsaw/title` | `kidsJigsawTitle` | заглавие „ПЪЗЕЛ ЗА ДЕЦА“ | 3:2 широко | прозрачен | The title plate with the words „ПЪЗЕЛ ЗА ДЕЦА“ in a playful style, a big colourful puzzle piece beside it |
