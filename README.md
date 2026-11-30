# Card Games

Мобилни игри с карти (Белот, Сантасе, Блекджек) и дизайн тул за тях. В репото има два проекта, всеки в своя папка:

| папка | какво е | на живо |
|---|---|---|
| [`app/`](app/README.md) | **играта**: PixiJS 8 + TypeScript + RxJS + XState; елементи → компоненти → игри; сайт с документация и showcase | https://martinbrankov.github.io/Card-games/ |
| [`design/`](design/README.md) | **дизайн тулът** (като Figma): всички елементи, компоненти и игри от `app/` на едно платно; местене, редакция, коментари; записва в `design/data/design.json`, а агент пренася промените в `app/` | https://martinbrankov.github.io/Card-games/design/ |

Двата проекта се публикуват заедно при всеки push в `main` (`.github/workflows/deploy.yml`): играта в корена на сайта, дизайн тулът в `/design/`.

Проверки: `./check.sh` (и двата проекта). За агентите: [`AGENTS.md`](AGENTS.md) и `docs/agents/`.
