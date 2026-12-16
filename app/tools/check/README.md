# tools/check – проверки без npm

В облачните сесии на Claude npm пакетите не могат да се свалят, но git, Node, Python, Chrome, esbuild и TypeScript ги има. Тези скриптове проверяват проекта само с тях. На компютър с `npm install` същото се прави с `npm run build` и `npm run dev`; тези скриптове пак работят (взимат esbuild и TypeScript от `node_modules`).

```bash
tools/check/setup.sh                 # веднъж: клонира pixi.js, rxjs, xstate в .vendor/ (точните версии от package.json)
tools/check/all.sh                   # всичко по ред: граници, typecheck, симулации, bundle, браузър
```

Или поотделно:

| команда | какво прави |
|---|---|
| `node scripts/check-architecture.mjs` | границите между пакетите |
| `node tools/check/typecheck.mjs` | с `npm ci` (има `app/node_modules`): точно `tsc --noEmit` като в CI; без node_modules: `tsc` срещу изходния код на библиотеките (приближение – грешките в библиотеките не се броят; `CHECK_TYPES=source` го пуска и при инсталирани пакети) |
| `node tools/check/logic.mjs [игра]` | симулации на логиката: сценарии и стотици раздавания с ботове (`logic/*.sim.ts`) |
| `node tools/check/build.mjs` | bundle на трите страници в `.site/` (както Vite, но с esbuild) |
| `python3 tools/check/smoke.py` | отваря игрите, документацията и showcase на 390 × 844; спира при грешка; снимки в `.shots/smoke-*.png` |
| `python3 tools/check/shot.py "<страница>" --tap …` | снимки на една страница след всяко докосване (`.shots/<име>-N.png`); докосване: `x,y`, `text:<текст на бутон>` или `label:<Kind>:<id>` |

Снимките трябва да се **гледат** (с Read на картинката; за детайл се изрязват и увеличават с PIL). Грешка в конзолата не значи, че всичко изглежда наред.

## Как работи

- `paths.mjs`: къде са изходните кодове, шимовете, esbuild и TypeScript.
- Библиотеките се ползват от изходния им код (`.vendor/`), не от npm. Малките пакети, които pixi.js иска (`earcut`, `tiny-lru`, `ismobilejs`, `@pixi/colord`…), са заместени с шимове в `shims/`. `eventemitter3` се взима от `/opt/node-tools` или се клонира.
- `build.mjs` прави каквото прави Vite: виртуалните модули на документацията (`scripts/docs-model.mjs`), CSS импортите (копира CSS файловете и ги слага в страницата), Pixi workers (заместител, който казва „няма ImageBitmap“, за да се зареждат картинките в main thread). `public/asset-packs` се свързва в `.site/`.
- Chrome рисува WebGL софтуерно (SwiftShader), затова е бавен: изчакванията в скриптовете са по няколко секунди.
- Симулациите заместват `components` с `logic/components-stub.ts`, защото логиката на игрите няма нужда от Pixi.

`.vendor/`, `.site/`, `.shots/` и `.cache/` не влизат в git.
