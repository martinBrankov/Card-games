# Card Games

142 игри за телефон и компютър (карти, настолни, пъзели, казино, 3D, за деца), с лоби, бекофис и собствен сървър за игра с други хора. На живо: [gamuko.com](https://gamuko.com/). Всяка част е в своя папка:

| папка | какво е | на живо |
|---|---|---|
| [`app/`](app/README.md) | **играта**: PixiJS 8 + TypeScript + RxJS + XState; елементи → компоненти → игри; сайт с документация и showcase | https://martinbrankov.github.io/Card-games/ |
| [`lobby/`](lobby/README.md) | **лобито**: всички игри като банери, вход и профил | https://martinbrankov.github.io/Card-games/lobby/ |
| `backoffice/` | **бекофисът**: лоби, флагове, скинове, оператори, ботове, сървъри (глава [Лоби](app/docs/lobby.md)) | https://admin.gamuko.com/ |
| `server/` | **сървърите**: [`platform/`](server/platform/README.md) (онлайн игрите), [`associations/`](server/associations/README.md), [`flight/`](server/flight/README.md), [`lobby-auth/`](server/lobby-auth/README.md); настройка на машината в [`deploy/`](server/deploy/README.md) | `api.gamuko.com` |
| [`mobile/`](mobile/README.md) | **приложението** за Android и iPhone | – |
| [`site/`](site/README.md) | **страниците за игрите** с описание и правила | https://gamuko.com/igri/ |
| [`design/`](design/README.md) | **редакторът** (като Figma): всички елементи, компоненти и игри от `app/` на едно платно; записва в `design/data/design.json`, а агент пренася промените в `app/` | https://martinbrankov.github.io/Card-games/design/ |
| [`mcp/`](mcp/README.md) | **MCP сървърът** за агентите: промени и сцени от редактора, живите настройки и позиции на всяка част, асети | – (пуска се в сесията на агента) |
| `shared/` | общият код и данни на горните: профили, приятели, флагове, правила | – |
| [`docs/`](docs/gpt-assets/README.md) | поръчките на картини към GPT (`gpt-assets/`) и паметта на агентите (`agents/`) | – |

Сайтът се публикува цял при всеки push в `main` (`.github/workflows/deploy.yml` и Vercel).

Проверки: `./check.sh`. За агентите: [`AGENTS.md`](AGENTS.md) и `docs/agents/`.
