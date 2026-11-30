# Card Games

Мобилни игри с карти (Белот, Сантасе, Блекджек) на **PixiJS 8** + **TypeScript** + **Vite** + **RxJS** + **XState 5**. Комуникацията с бекенда минава през **WebSocket**; засега има mock сървър в паметта.

**На живо:** https://martinbrankov.github.io/Card-games/ · дизайн тулът (отделен проект в `../design/`): https://martinbrankov.github.io/Card-games/design/

| страница | какво има |
|---|---|
| [`index.html`](https://martinbrankov.github.io/Card-games/) | документацията: схеми, пакети → клас → код, игри, асети, ръководство |
| [`play.html?game=belot`](https://martinbrankov.github.io/Card-games/play.html?game=belot) | една игра на цял екран (`belot`, `santase`, `blackjack`; `&pack=` сменя асетите) |
| [`showcase.html`](https://martinbrankov.github.io/Card-games/showcase.html) | лаборатория: всеки елемент, компонент и игра на живо |

## Накратко

```
core              ← сглобява приложението: DI, мрежа, услуги, звуци, showcase, пускане на игри
 └ game              ← игрите: фабрика + XState логика + свързване; знае само за components
    └ components        ← сглобени части: ръка, банер, портрет, лоби, чат…
       └ elements          ← бутон, текст, поле, карта, чип…; не знае за никого
```

- Всеки пакет знае само за пакета под себе си; проверява се при всеки build (`npm run check`).
- Всеки елемент, компонент и игра има три слоя: вход (`config`), комуникация (`commands`), изход (`output`), свързани чрез типизирани RxJS сигнали.
- Игрите слагат на сцената само компоненти; поведението им е XState машина над чисти функции.
- Картинките са в пакети с асети (`public/asset-packs/`); пакетът `gold` е скинът „Злато“ (дизайнът от GPT) за всички игри.

## Документация

| глава | |
|---|---|
| [Архитектура](docs/architecture.md) | пакети, слоеве, сигнали, DI, как тръгва игра, папки |
| [Елементи и компоненти](docs/elements-and-components.md) | всички части, скинове на състоянията, 9-slice, тема, нов елемент / компонент |
| [Игри](docs/games.md) | фабрика + логика + игра, `GameHost`, правилата на игрите, нова игра |
| [Асети и скинове](docs/assets-and-skins.md) | пакети, роли, тестета, лица на картите, скин „Злато“, скриптове за картинки |
| [Приложението](docs/app.md) | страници, `App`, услуги, мрежа, showcase, обновяване, сайтът с документацията |
| [Разработка](docs/development.md) | пускане, публикуване, проверки без npm, правила за кода, работа с Claude |

Същите глави са и в сайта, в раздел **Ръководство**.

## Бърз старт

```bash
npm install
npm run dev        # http://localhost:5173 (с --host и от телефона)
npm run build      # проверка на границите + typecheck + build в dist/
```

Всеки push в `main` се публикува в GitHub Pages.
