# Архитектура

## Пакети

Кодът в `src/` е разделен на пакети. Всеки знае само за пакета точно под себе си, а `core` знае за всички:

```
core              ← сглобява приложението: DI, мрежа, услуги, звуци, showcase, пускане на игри
 └ game              ← игрите: фабрика + XState логика; знае само за components
    └ components        ← сглобени части: ръка с карти, лоби, чат, банер, портрет…
       └ elements          ← най-малките части: бутон, текст, поле, карта, чип…; не знае за никого
docs              ← сайтът с документацията (DOM, без Pixi); чете само модули с данни от core
```

| пакет | може да импортира | npm пакети |
|---|---|---|
| `elements` | нищо | `pixi.js`, `rxjs` |
| `components` | `elements` | `pixi.js`, `rxjs`, `three` (само 3D части, зареждани при нужда) |
| `game` | `components` | само `rxjs` и `xstate` (без `pixi.js`) |
| `core` | всички | всички |
| `docs` | модули с данни от `core` (`core/game/catalog.ts`, `core/game/assetPacks.ts`) | само `virtual:docs-model` (моделът, генериран от кода) |
| страници (`src/*.ts`: `play.ts`, `showcase.ts` …) | `core` и помощниците на страниците | нищо; изключения са четирите самостоятелни страници в `STANDALONE` (`carrot`, `sprint`, `wolf`, `samurai-stage`) |

Границите се проверяват от `scripts/check-architecture.mjs` (`npm run check`) при всеки build – и обикновените, и динамичните импорти (`import('…')`). Ако някой файл ги наруши, build-ът спира с името на файла и на забранения импорт.

Защо така: всяка част се сменя и тества сама. Играта не знае как се рисува бутон, компонентът не знае какво е мрежа, а елементът не знае в каква игра е.

## Трите слоя

Всеки елемент, компонент и игра има три слоя:

| слой | какво е | пример |
|---|---|---|
| **вход** (`config`) | настройки при създаване: размери, текстове (`texts`), асети за всяко състояние (`assets`) | `{ texts: { label: 'Играй' }, assets: { active: { pressed: { background: 'btn-down.png' } } } }` |
| **комуникация** (`commands`) | сигнали отвън, които го управляват | `button.commands.emit('setLabel', 'Пас')` |
| **изход** (`output`) | сигнали от него към останалия код | `button.output.on('press').subscribe(…)` |

```ts
const play = create(Button, {
  id: 'play',
  texts: { label: 'Играй' },
  icon: 'play',
  assets: { active: { normal: { background: 'play-normal.png' }, pressed: { background: 'play-down.png' } } },
});
play.output.on('press').subscribe(() => network.send('game:start'));
play.commands.emit('setDisabled', true);
play.configure({ texts: { label: 'Изчакай…' } });   // входът може да се сменя и после
```

Настройките се подават частично (`Settings<Config>` е дълбоко частичен тип) и се сливат с `DEFAULTS` на класа. `configure()` слива нови настройки и рисува наново.

## Сигнален бъс

`SignalBus` (в `elements/base`) е типизиран RxJS поток от сигнали. Елементите и компонентите нямат директни връзки помежду си, говорят само чрез сигнали.

```ts
bus.emit('press');                          // сигнал без данни
bus.emit('change', 42);                     // сигнал с данни
bus.on('change').subscribe((v) => …);       // Observable само за този тип
bus.send({ type: 'setLabel', payload: 'OK', target: 'play' });  // адресиран сигнал
bus.to('play')  /  bus.from('play')         // филтри по получател / подател
```

Приложението има един общ бъс (`APP_BUS`). Всеки елемент, компонент или игра, създадени с `id`, се закачат към него:
- изходът отива в общия бъс с `source: id`;
- сигнал в общия бъс с `target: id` отива в неговите `commands`.

```ts
bus.from('play').subscribe((s) => log(s.type));                 // слушаш бутона, без да го познаваш
bus.send({ type: 'setLabel', payload: 'Пас', target: 'play' });  // управляваш го, без референция
```

Showcase-ът показва всички сигнали от общия бъс в лога си (`◆ play › press`).

## Dependency injection

Всичко се създава през `Injector` (`core/di`). Той подава на всеки елемент контекст: тема, асети, overlay слой, екран и `create()` за децата му.

```ts
injector.value(THEME, myTheme);                         // готова стойност
injector.singleton(NETWORK, () => new NetworkClient()); // създава се веднъж
const chat = injector.create(ChatPanel, { id: 'chat', me: 'Мартин' });
const toasts = injector.get(TOASTS);

const scope = injector.child();    // отделен обхват: свои стойности, иначе пита родителя
scope.dispose();                   // унищожава всичко, създадено в него
```

Токени (`core/di/tokens.ts`): `THEME`, `ASSETS`, `OVERLAY`, `SCREEN`, `APP_BUS`, `STAGE`, `NETWORK`, `SOUND`, `KEYBOARD`, `TOASTS`, `MODALS`.

Всяка история в showcase и всяка игра получава собствен обхват. Играта слага в своя обхват и темата на пакета си с асети, така че останалото приложение не се променя.

## Настолни игри

За вертикалния изглед на 21-те настолни игри `fitBoardColumn` в `game/base/FrameLayout.ts` изчислява отделни мащаби за дъската и управлението. Дъската заема до 99% от ширината, ако височината позволява. Предвидено е място за резервните пулове в „Дама“ и за двете полета в „Морска битка“. В игрите с `PuzzleGame` фабриката включва `maximizeBoard` за първия елемент на `body`.

В „Шах“ под дъската остават името, часовникът и индикаторът за ход. След края на партията на мястото на индикатора се появява „Нова игра“.

В „Манкала“ дъската е вертикална. Играчът избира от лявата колона и събира семената в долния склад.

## Как тръгва една игра

Игралната страница показва всички игри вертикално, включително на компютър и на цял екран. В `src/playControls.css` ширината на играта и навигацията е ограничена до 60% от височината на прозореца и до наличната безопасна ширина. При завъртане на телефона `Stage` измерва отново контейнера. Същото ограничение важи за резервните страници `sprint.html` и `wolf.html`. Лобито и редакторът имат собствено оформление.

В `play.html` модулът `core/SceneControls.ts` рисува бутоните за лоби, меню, звук и цял екран в сцената на Pixi под диалозите. HTML елементите определят позициите и осигуряват имената за екранен четец, клавиатурното управление и действията на браузъра. При отворен `Modal` управлението е блокирано до края на анимацията за затваряне. Фонът на диалога покрива и горния отстъп `topInset`. `ContainerGameHost` държи играта и горното управление в `content`, а `Modal` и `Lobby` са над него. При отворен диалог `popupBlur` размива игровия слой с филтър на Pixi при логическа резолюция. След затваряне премахва само този филтър. Компонентите със собствен диалог размиват фона преди рисуването на прозореца. При диалози, рисувани вътре в самия компонент, свойството `controlsShade` задава цвета и прозрачността на затъмнението над бутоните. Резервните страници без Pixi запазват HTML бутоните и ги затъмняват и блокират при пауза или край на играта.

```
play.html?game=belot&pack=gold
  → src/play.ts → App.play({ game, pack })
      → Stage (Pixi) + Injector (тема, асети, overlay, бъс, звуци)
      → launchGame(id, injector)                      core/game/launch.ts
          → ContainerGameHost(injector)                 свой DI обхват, сцена, зареждане на пакети
          → new BelotGame({ id, assetPack }, host)      game/belot
          → изходите на играта → звуци                  (играта само казва какво е станало)
      → game.start()                                  game/base/Game.ts
          → host.loadPack(factory.assetPack)            pack.json → Pixi Assets; темата → обхвата
          → build(): factory.createComponents(), factory.createLogic(), връзките между тях
          → layout(size) при всяка промяна на размера
          → run(): логиката тръгва
```

Играта не импортира `core`. Тя описва от какво има нужда (`GameHost` в `game/base/GameHost.ts`), а `core` го дава (`ContainerGameHost`). Това е dependency inversion: договорът е в долния пакет, изпълнението в горния.

## Структура на папките

```
src/
  play.ts, showcase.ts        входни точки на play.html и showcase.html
  docs/                       сайтът с документацията (index.html)
  elements/                   base/ (Element, Control, SignalBus, skin, theme, tween, motion, effects) + елементите
  components/                 base/ (Component, decks) + компонентите
  game/
    base/                     Game, GameFactory, GameLogic, GameHost
    skins/                    GoldSkin
    belot/, santase/, blackjack/
  core/
    App.ts, Stage.ts, Sound.ts, UpdateChecker.ts
    di/                       Injector, Token, tokens
    game/                     каталог на игрите, launchGame, ContainerGameHost, пакети с асети
    services/                 KeyboardService, ToastService, ModalService
    net/                      NetworkClient, транспорти, протокол, mock сървър; GameNetworkClient = мрежата за онлайн игри (`GameHost.network`)
    showcase/                 лабораторията и историите
public/asset-packs/           пакетите с асети (вж. „Асети и скинове“)
scripts/                      проверка на архитектурата, модел за документацията, скриптове за картинки
tools/check/                  проверки без npm: typecheck, bundle, браузър, симулации
docs/                         тази документация
```

## Мултиплейър за оператори

При локална разработка `npm.cmd run demo --prefix server/platform` стартира отделни процеси за сесиите, правилата за достъп и сървърите на „Съзвучия“, „Полет“, шах и белот. „Полет“ използва казино услуга за рундовете и отделна финансова услуга за виртуалните чипове. Всяка има собствен PostgreSQL клъстер. Адаптерите преобразуват съобщенията на доставчиците преди запис. Услугата за преглед на рундовете чете историята без право да променя баланси. В локалния бекофис на `http://127.0.0.1:9120/` всяка игра има собствен списък с разрешени оператори. Еднакво име на група отваря общи стаи. Празно име при включен оператор оставя играчите му отделно.

Операторът получава еднократен билет за определена игра. Сървърът проверява достъпа и при повторно свързване. Игрите са в демо режим. Отделните уеб клиенти се компилират с `node app/scripts/standalone.mjs associations` с ключ associations, flight, chess или belot. Стъпките за локално стартиране и браузърните тестове са в `server/platform/README.md`.
