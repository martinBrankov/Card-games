# Разработка

## Пускане и build

```bash
npm install
npm run dev        # http://localhost:5173; с --host е достъпно и от телефона в същата мрежа
npm run check      # границите между пакетите (scripts/check-architecture.mjs)
npm run typecheck  # tsc --noEmit
npm run build      # check + typecheck + build в dist/
npm run preview    # пуска dist/
```

Зависимости: `pixi.js` 8.22, `rxjs` 7.8, `xstate` 5.33; за build `typescript` и `vite`.

## Публикуване

Всеки push в `main` минава през GitHub Actions (`.github/workflows/deploy.yml`): `npm install` → `npm run build` → GitHub Pages. Отнема около минута.

```bash
gh run list -R martinBrankov/Card-games -L 1     # дали е минало
```

Сайтът: https://martinbrankov.github.io/Card-games/. След промяна линкът се дава с `?v=<кратък commit>`, за да не се покаже старото от кеша: `…/play.html?game=belot&v=a61e031`. Отворените страници се обновяват и сами (вж. [Приложението](app.md)).

## Проверки без npm (`tools/check`)

В облачните сесии на Claude npm пакетите не могат да се свалят, но GitHub работи. `tools/check` проверява проекта само с git, Node, esbuild, TypeScript, Python и Chrome, които вече са там:

```bash
tools/check/setup.sh                 # клонира pixi.js, rxjs и xstate (същите версии) в tools/check/.vendor
node tools/check/typecheck.mjs       # tsc срещу изходния код на библиотеките
node tools/check/build.mjs           # bundle на play / docs / showcase в tools/check/.site
python3 tools/check/smoke.py         # отваря трите игри, документацията и showcase; грешки + снимки
python3 tools/check/shot.py "play.html?game=blackjack" --tap "text:Раздай"   # снимки след докосване на бутон по текста му
node tools/check/logic.mjs           # симулации: стотици раздавания на всяка игра с ботове
```

Снимките отиват в `tools/check/.shots/` (телефон 390 × 844, мащаб 2). `.vendor`, `.site` и `.shots` не влизат в git. Подробности в `tools/check/README.md`.

С npm (на компютър) същото се проверява с `npm run build` и `npm run dev`.

## Правила за кода

- Границите между пакетите са закон: `npm run check` преди всеки commit.
- Играта слага на сцената само компоненти; липсва ли нещо, първо се прави компонент.
- Всеки клас има три слоя: `config` (с `texts` и `assets`), `commands`, `output`.
- Настройките са в `config` с `DEFAULTS`; константите горе във файла; всеки метод върши едно нещо; коментар над всеки клас и сложен метод (на английски; появяват се в сайта).
- Текстовете за хората са на български и стоят в `config` / `texts` на играта, не в кода на компонентите.
- Логиката на игрите: чисти функции (`moves.ts`, `rules.ts`, `bot.ts`) + XState машина, която решава кога.
- Картинките са в пакети с асети, не в кода; описани в `index.json`, видими в сайта.
- Документацията се пази вярна: промяна в архитектурата, игрите или асетите → съответната глава в `docs/`.

## Работа с Claude и други агенти

- Репото има два проекта: тази игра в `app/` и дизайн тулът в `design/` (вижте `design/README.md`). Командите тук са от папката `app/`; `./check.sh` в корена проверява и двата.
- `AGENTS.md` в корена е входът за всеки агент (на английски): как се започва сесия, как се говори с Мартин, кога задачата е готова, правилата.
- `docs/agents/` е паметта на проекта за агентите: `status.md` (какво има, решения и защо, известни проблеми, дневник), `codebase-map.md` (къде е всичко и API-тата), `recipes.md` (стъпки за честите задачи), `pitfalls.md` (капани, които вече са стрували време).
- `CLAUDE.md` се зарежда сам в Claude Code и внася `AGENTS.md`. Скилът `card-games-dev` (в акаунта) води към същите файлове.
- Всяка сесия завършва с ред в дневника на `docs/agents/status.md`.
- Работният ред: промяна → проверки (`tools/check`) → снимки на телефонен размер → commit в `main` → push → изчакване на deploy → линк с `?v=`.
- Отговорите са на български и кратки; проблемите се съобщават със снимки от телефона, затова всяка поправка се гледа на 390 × 844.

## 3D модел за „Дивият зов“ през Meshy

В [GitHub Actions → Meshy](https://github.com/martinBrankov/Card-games/actions/workflows/meshy.yml) избери **Run workflow** върху `main`. По подразбиране се проверява само достъпът до баланса. Същата проверка се изпълнява автоматично при промяна на интеграцията в `main`. Стойността на баланса и ключът остават скрити. Ключът се задава в GitHub Actions Secrets под името `MESHY_APPY_KEY` или `MESHY_API_KEY`.

Само собственикът може да поръча един текстуриран вълк, като избере `wolf` и отметне потвърждението за изразходване на кредити. Повторно изпълнение на същата задача не поръчва нов модел. Ако задачата прекъсне, провери статуса в Meshy преди нова поръчка.

След успех отвори **Artifacts → wild-wolf**. Файлът `wolf.glb` е публичен в това хранилище. Моделът е за преглед и не заменя автоматично героя в играта. Локалните тестове `node --test tools/meshy/test.mjs` ползват симулирани отговори.
