# Card Games

Мобилни игри с карти на **PixiJS 8** + **TypeScript** + **Vite** + **RxJS** + **XState**. Комуникацията с бекенда минава през **WebSocket**. Засега се използва mock сървър в паметта.

**На живо:** https://martinbrankov.github.io/Card-games/

| страница | какво има |
|---|---|
| [`index.html`](https://martinbrankov.github.io/Card-games/) | **документация**: схеми на архитектурата, пакети → елемент / компонент / игра → клас → код, игри, пакети с асети |
| [`play.html?game=santase&pack=gold`](https://martinbrankov.github.io/Card-games/play.html?game=santase) | една игра на цял екран |
| [`showcase.html`](https://martinbrankov.github.io/Card-games/showcase.html) | лаборатория: всеки елемент и компонент на живо |

## Архитектура

Кодът е разделен на четири пакета. Всеки пакет знае само за пакета точно под него (core знае за всички):

```
core              ← знае за всички, сглобява приложението (DI, мрежа, услуги, showcase)
 └ game              ← знае само за components (блекджек…): компоненти + state machine
    └ components        ← знае само за elements (чат, лоби, ръка с карти, модал…)
       └ elements          ← не знае за никого (бутон, поле, слайдер, карта…)
```

Правилото се проверява при всеки build от `scripts/check-architecture.mjs` (`npm run check`). Проверяват се и npm пакетите: `game` може да ползва само `rxjs` и `xstate`, не и `pixi.js`. Ако някой пакет наруши границите, build-ът спира.

### Трите слоя

Всеки елемент и всеки компонент има три слоя:

| слой | какво е | пример |
|---|---|---|
| **вход** (`config`) | настройки при създаване: размери, **текстове** (`texts`), **асети за всяко състояние** (`assets`) | `{ texts: { label: 'Играй' }, assets: { active: { pressed: { background: 'btn-down.png' } } } }` |
| **комуникация** (`commands`) | сигнали отвън, които управляват елемента | `button.commands.emit('setLabel', 'Пас')` |
| **изход** (`output`) | сигнали от елемента към останалия код | `button.output.on('press').subscribe(…)` |

`commands` и `output` са `SignalBus`, типизирани RxJS потоци. Елементите и компонентите нямат директни връзки помежду си, говорят само чрез сигнали.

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

Асетите за състоянията са или рисувани (`{ fill, stroke, radius }`), или картинки (`{ texture, slice, scale, tint }`, с 9-slice). Каквото не е подадено, идва от темата.

`slice` е в единиците на текстурата (точки: файл `@2x` има наполовина толкова, колкото пиксели) и трябва да хваща целия заоблен ъгъл с рамката. `scale` казва колко голяма е рамката: по подразбиране е размерът на картинката; `'fit'` смалява цялата картинка, докато се побере в елемента, така че рамката запазва формата си и се разтяга само средата. Ползва се за бутони, нарисувани по-големи, отколкото се показват (бутоните на Белот).

### Сигнален бъс

`SignalBus` е базовият механизъм за връзка (в `elements/base`):

```ts
bus.emit('press');                          // сигнал без данни
bus.emit('change', 42);                     // сигнал с данни
bus.on('change').subscribe((v) => …);       // Observable само за този тип
bus.send({ type: 'setLabel', payload: 'OK', target: 'play' });  // адресиран сигнал
bus.to('play')  /  bus.from('play')         // филтри по получател / подател
```

Приложението има един общ бъс (`APP_BUS`). Всеки елемент, създаден с `id`, се закача към него автоматично:
- изходът му отива в общия бъс с `source: id`;
- сигнал в общия бъс с `target: id` отива в неговите `commands`.

```ts
bus.from('play').subscribe((s) => log(s.type));                 // слушаш бутона, без да го познаваш
bus.send({ type: 'setLabel', payload: 'Пас', target: 'play' });  // управляваш го, без референция
```

### Dependency injection

Класовете се създават през `Injector` (в `core/di`). Той подава темата, асетите, overlay слоя и екрана на всеки елемент.

```ts
injector.value(THEME, myTheme);                         // готова стойност
injector.singleton(NETWORK, () => new NetworkClient()); // създава се веднъж
const chat = injector.create(ChatPanel, { id: 'chat', me: 'Мартин' });
const toasts = injector.get(TOASTS);

const scope = injector.child();    // отделен обхват
scope.dispose();                   // унищожава всичко, създадено в него
```

Токени (`core/di/tokens.ts`): `THEME`, `ASSETS`, `OVERLAY`, `SCREEN`, `APP_BUS`, `STAGE`, `NETWORK`, `SOUND`, `KEYBOARD`, `TOASTS`, `MODALS`.

Услуги в `core/services`:
- `KeyboardService`: една виртуална клавиатура за всички текстови полета. Отваря се при фокус, затваря се при Enter или докосване извън полето. `visibility$` казва колко място заема.
- `ToastService`: `toasts.show('Запазено', 'success')`.
- `ModalService`: `const choice = await modals.open({ texts: { title: 'Изход?' }, buttons: [...] })`.

## Структура

```
src/
  showcase.ts                 showcase.html → App.start(...)
  play.ts                     play.html → App.play({ game, pack })
  docs/                       index.html: сайтът с документацията (DOM, без Pixi)
    main.ts, router.ts        страници: #/ · #/packages/<пакет>/<част>/<клас> · #/games · #/assets
    views/                    архитектура (SVG схеми), пакети, игри, асети
    highlight.ts              оцветяване на TypeScript код
  elements/                   НЕ знае за другите пакети
    base/
      Element.ts              базов клас: config + commands + output, connect(bus)
      Control.ts              натискаеми елементи: състояния normal/hover/pressed/disabled
      SignalBus.ts            RxJS бъс за сигнали
      config.ts, context.ts   сливане на настройки, контекст (тема, асети, overlay)
      skin.ts, theme.ts       асети за състоянията, тема
      tween, motion, effects  анимации, полет на карти, конфети/shake/flash
    Button, Label, Icon, Panel, TextInput, Slider, Toggle, Checkbox, RadioButton,
    Dropdown, Tabs, ProgressBar/Spinner, Badge, Avatar, Tooltip, ScrollView,
    PlayingCard, Chip, TurnTimer
  components/                 знае само за elements
    base/Component.ts         make() създава елементи, tell() / listen() ги свързва
    base/decks.ts             тестетата: всички 52, 7 – A (32), 9 – A (24); deckCards(), shuffle()
    RadioGroup, Stepper, VirtualKeyboard, Modal, Toaster, ChatPanel, Lobby,
    Hand, CardPile, CardTable, PlayerSeat, ChipStack, ScoreBoard, ConnectionStatus,
    ActionBar, Banner, Backdrop, Talon, Picture, Portrait, TrickArea, TeamScore
  game/                       знае само за components
    base/
      Game.ts                 базов клас на игра: 3 слоя, start() → зарежда, сглобява, пуска
      GameFactory.ts          създава компонентите и логиката, казва кои асети да се заредят
      GameLogic.ts            обвивка на XState машина: send(), state$, on$()
      GameHost.ts             договор с core: create(), loadPack() → LoadedPack (скин, роли), scene
    skins/
      GoldSkin.ts             скинът „Злато“ за всяка игра: маса в рамка, бутони, табелки, портрети
    blackjack/
      BlackjackGame.ts        свързва компонентите с логиката, подрежда сцената
      BlackjackFactory.ts     компоненти + асети на блекджека
      BlackjackLogic.ts       цялата логика на играта като state machine
      rules.ts, config.ts     точки, изходи, изплащане; текстове, правила, файлове
    belot/
      BelotGame.ts            свързване по дизайна: портрети, ръка, взятка в кръст, бутони за наддаване
      BelotFactory.ts         компоненти от пакета gold (бутони с картинки, 9-slice табелки)
      BelotLogic.ts           state machine: раздаване 5 + 3, наддаване, анонси, взятки, точки до 151
      moves.ts, rules.ts      ходове като чисти функции; бой, коз, качване, цакане
      declarations.ts         терца, кварта, квинта, каре
      scoring.ts, bot.ts      точки (вътре, висяща, капо, контра); стратегия на ботовете
    santase/
      SantaseGame.ts          свързване: двоен тап за изиграване, талон → ръце → маса → взятки
      SantaseFactory.ts       компоненти + асети на сантасето
      SantaseLogic.ts         state machine: раздаване, ходове, взятки, теглене, 66, мач до 11
      moves.ts                всеки ход като чиста функция: контекст → нов контекст + обявления
      rules.ts, bot.ts        правила (бой, коз, 20/40, точки); стратегия на бота
  core/                       знае за всичко
    game/                     каталог на игрите, launchGame(), ContainerGameHost, пакети с асети
    App.ts                    сглобява всичко: DI, услуги, звуци, showcase, обновяване
    di/                       Injector, Token, tokens
    services/                 KeyboardService, ToastService, ModalService
    net/                      NetworkClient, WebSocket/Mock транспорт, протокол, mock сървър
    showcase/                 лаборатория за елементи и компоненти
      stories/                по една история за всеки елемент / компонент
    Stage.ts, Sound.ts, UpdateChecker.ts
```

## Нов елемент

```ts
// src/elements/Coin.ts
export interface CoinConfig { size: number; texts: { value: string }; assets: { face: SkinAsset } }
export interface CoinCommands { setValue: string; spin: void }
export interface CoinOutput { spun: void }

const DEFAULTS: CoinConfig = { size: 40, texts: { value: '' }, assets: { face: { fill: 0xf0b429 } } };

export class Coin extends Element<CoinConfig, CoinCommands, CoinOutput> {
  private readonly face = new SkinView(this.context.assets);
  private readonly text = new Text();

  constructor(settings?: Settings<CoinConfig>, context?: ElementContext) {
    super('Coin', DEFAULTS, settings, context);
    this.addChild(this.face, this.text);
    this.onCommand('setValue', (v) => this.configure({ texts: { value: v } }));
    this.onCommand('spin', () => this.spin());
    this.render();
  }

  protected render(): void { … }                   // рисува по this.config
  private async spin(): Promise<void> { …; this.notify('spun'); }
}
```

Правила: настройките са в `config`, константите са изнесени горе, всеки метод върши едно нещо. Добави го в `elements/index.ts`.

## Нов компонент

Компонентът сглобява елементи с `make()` и ги свързва чрез техните сигнали:

```ts
export class Stepper extends Component<StepperConfig, StepperCommands, StepperOutput> {
  constructor(settings?: Settings<StepperConfig>, context?: ComponentContext) {
    super('Stepper', DEFAULTS, settings, context);
    this.minus = this.make(Button, { icon: this.config.assets.minus, variant: 'secondary' });
    this.plus = this.make(Button, { icon: this.config.assets.plus, variant: 'secondary' });
    this.listen(this.plus.output.on('pressStart'), () => this.nudge(+1));
    this.onCommand('setValue', (v) => this.setValue(v));
    this.render();
  }
}
```

Компонентите не знаят за мрежата. `ChatPanel` пуска `send` и показва каквото получи с `addMessage`. Връзката със сървъра се прави в `core`:

```ts
chat.output.on('send').subscribe((text) => network.send('chat:send', { from: me, text }));
network.messages<ChatMessage>('chat:message').subscribe((m) => chat.commands.emit('addMessage', m));
```

## Игра

Пакетът `game` стои между `core` и `components`. Една игра има три части:

| част | какво прави | пример |
|---|---|---|
| **фабрика** (`GameFactory`) | създава и конфигурира компонентите, казва кои асети да се заредят, създава логиката | `BlackjackFactory` |
| **логика** (`GameLogic`) | цялото поведение на играта като XState машина: състояния, правила, паузи. Не знае за компоненти. | `BlackjackLogic` |
| **игра** (`Game`) | свързва ги: бутони → събития към логиката, обявления от логиката → команди към компонентите | `BlackjackGame` |

Играта работи **само с компоненти**. Ако на сцената трябва да се появи нещо ново, първо се прави компонент за него. Така се появиха `ActionBar`, `Banner` и `Backdrop`.

```ts
// фабриката: роли от пакета с асети + конфигурирани компоненти
protected readonly assetRoles = ['table', 'cardBack', 'opponent'];
createComponents() {
  return {
    backdrop: this.create(Backdrop, { assets: { background: { texture: this.asset('table') } } }),
    playerHand: this.create(Hand, { selectMode: 'none', assets: { back: this.asset('cardBack') } }),
    …
  };
}
```

```ts
// логиката: XState машина
betting:     { on: { DEAL: { guard: 'canAffordBet', target: 'dealing', actions: 'placeBet' } } },
playerTurn:  { on: { HIT: 'playerHitting', STAND: 'dealerTurn', DOUBLE: { guard: 'canDouble', … } } },
dealerTurn:  { initial: 'revealing', states: { … тегли до 17 … } },
```

```ts
// играта: свързване чрез сигнали
this.listen(actions.output.on('action'), (id) => this.logic.send({ type: id }));
this.listen(this.logic.on$('cardDealt'), (e) => this.parts.shoe.commands.emit('draw'));
this.listen(this.logic.state$.pipe(map(phaseOf), distinctUntilChanged()), (phase) => this.showPhase(phase));
```

Бутоните са активни само когато логиката би приела събитието (`snapshot.can({ type: 'DOUBLE' })`).

**Пускане от core.** Играта не импортира `core`. Тя описва от какво има нужда (`GameHost`), а `core` го дава:

```ts
const host = new ContainerGameHost(injector);         // DI обхват + Pixi Assets + сцена
const game = new BlackjackGame({ id: 'blackjack' }, host).connect(bus);
await game.start();                                    // зарежда асетите → сглобява → пуска логиката
game.output.on('roundEnd').subscribe(({ win }) => sound.play(win ? 'win' : 'lose'));
```

**Нова игра:** папка `src/game/<игра>/` с `<Игра>Logic` (машината), `<Игра>Factory` (компоненти + асети) и `<Игра>Game` (свързване). След това история в `core/showcase/stories/`.

### Белот

Белот за четирима: ти и партньор (бот) срещу двама ботове, по дизайна от GPT (пакет `gold`).
- 32 карти; раздават се по 3 и 2, наддава се, после още по 3. Играе се обратно на часовника.
- Наддаване: ♣ < ♦ < ♥ < ♠ < Без коз < Всичко коз; Контра (×2) и Ре-контра (×4). Четири паса → ново раздаване.
- Отговаряш на боя; в коза и във Всичко коз качваш. Нямаш боя: цакаш и надцакваш, освен ако партньорът държи ръката.
- Анонси (автоматично): терца 20, кварта 50, квинта 100, каре 100 / 150 (деветки) / 200 (валета), белот 20. Поредиците се зачитат само на отбора с най-добрата.
- Последна ръка +10, капо +90. Без коз: точките ×2. Който е наддал, трябва да има повече, иначе е „вътре“; при равенство е „висяща“.
- Закръгляне: коз от 6 нагоре, Без коз от 5, Всичко коз от 4. Игра до 151.

Всичките 32 карти са картинки от пакета (`gold/cards/7C.webp` … `AS.webp`, роли `card7C` … `cardAS`), а гърбът е картинката от дизайна. Ако пакетът няма лицата, картите се рисуват от кода (`PlayingCard` с `style: 'classic'`).

### Сантасе

Сантасе (66) срещу бот, с 24 карти (9 – A):
- раздаване 3 + 3, коз, 3 + 3; след всяка взятка печелившият тегли пръв;
- докато талонът е отворен, няма задължение за боя; когато е затворен или свършил, трябва да отговориш на боя и да качиш, иначе да цакаш;
- 20 / 40 се обявяват автоматично, когато водиш с поп или дама от двойка;
- „Смени 9“ разменя деветката коз с картата коз под талона; „Затвори“ затваря талона (ако не стигнеш 66, противникът взима 3 точки);
- последната взятка носи 10 точки; раздаването печели първият с 66; 3 / 2 / 1 игрови точки; мачът е до 11.

Логиката е разделена на три слоя: `SantaseLogic` казва **кога** става нещо (състояния и паузи), `moves.ts` казва **какво** става (чисти функции), а `bot.ts` решава как играе ботът.

## Пакети с асети

Асетите се пазят отделно от кода, в `public/asset-packs/`:

```
asset-packs/
  index.json              списък на пакетите + какво значи всяка роля
  gold/                   скинът „Злато“ (дизайнът от GPT) за всички игри: маса, портрети, бутони, табелки, 52 карти
  green-classic/          pack.json + table.svg, card-back.svg, opponent.svg
  blue-night/
  burgundy-gold/
```

`pack.json` казва коя роля кой файл е: `{ "assets": { "table": "table.svg", "cardBack": "card-back.svg", "opponent": "opponent.svg" } }`. В `extras` са останалите файлове на пакета (оригиналите от дизайна, sprite sheets, картите от GPT), които още не се ползват от игра.

**Тестета.** Има три тестета (`DeckKind` в `components/base/decks.ts`, същите в `index.json` → `decks`):

| Тесте | Карти | Игра |
|---|---|---|
| `full` | 2 – A, 52 | Блекджек |
| `7-A` | 7 – A, 32 | Белот |
| `9-A` | 9 – A, 24 | Сантасе |

`deckCards(kind)` дава картите на тестето, `shuffle(cards)` ги разбърква; правилата на всяка игра теглят оттам.

**Лица на картите.** Роля `card<код>` (`card2C`, `card10H`, `cardAS`…) е лицето на една карта. Пакетът пази по едно лице за всяка от 52-те карти, а всяка игра зарежда само картите на своето тесте. Тези роли са незадължителни (`optionalAssetRoles` във фабриката): зареждат се, ако пакетът ги има, иначе картите се рисуват. Така и Сантасе, и Блекджек с пакета `gold` ползват картите от дизайна. В документацията (`#/assets/gold`) тестетата са в раздел „Тестета“, с бутон за всяко.

Дизайнът имаше само 12 карти. Останалите са направени от тях със `scripts/build-gold-deck.py`: отрязва фалшивия фон, прави празна карта от хартията на аса каро, слага боите от GPT като пипове за 2 – 10, маха индексите в ъглите и ги пише наново еднакво на всички карти, а липсващите фигури са същата фигура с пребоядисана дреха:

```
python3 scripts/build-gold-deck.py public/asset-packs/gold/extras/cards public/asset-packs/gold/cards
```

В документацията `#/assets` показва всички пакети, а `#/assets/<пакет>` показва всеки файл на пакета. Докосваш картинка и я виждаш в цял размер, с размер в пиксели и KB.

Всяка игра избира пакет в настройките си (`assetPack: 'gold'`), а фабриката казва кои роли ползва. Core чете `pack.json` и зарежда файловете под имена `пакет/роля` (`blue-night/table`), които компонентите получават в настройките си. Пакетът се сменя и от адреса: `play.html?game=blackjack&pack=burgundy-gold`.

**Нов пакет:** нова папка с `pack.json` и файловете, после името ѝ в `index.json`.

### Скин и тема

Пакетът може да е и **скин**: `"skin": "gold"` в `pack.json` казва, че картинките му са от един дизайн, и `"theme"` дава цветовете (`"#rrggbb"`) и шрифтовете на игрите, докато пакетът е зареден. Core слага темата в собствения DI scope на играта (`ContainerGameHost`), така че всички компоненти на играта я получават, а приложението не се променя. `loadPack()` връща `LoadedPack` (скин + заредени роли), фабриката го чете с `this.pack` / `hasSkin()`.

`game/skins/GoldSkin.ts` е скинът „Злато“ за всяка игра: дървена рамка с маса (`backdrop()`), тъмни и златни бутони с картинки (`button('dark' | 'gold')`), табелки за имена и резултат, банер, диалози, портрети в рамки (`avatar()`). Ролите му са незадължителни в Сантасе и Блекджек: ако пакетът е от скина и ги има, фабриката строи частите от тях, иначе остава обикновеният вид. Белот е направен само за този скин и ги изисква.

`gold` е пакетът по подразбиране и за трите игри. Старото име `belot-gold` още работи в адресите.

## Документация

`index.html` е сайтът с документацията. Той се генерира от самия код при всеки build: `scripts/docs-model.mjs` чете `src/` с TypeScript компилатора (класове, интерфейси, членове, коментари, код) и го подава като модул `virtual:docs-model`. Нов клас или коментар се появява в документацията сам.

## Мрежа

```ts
const network = injector.get(NETWORK);      // NetworkClient
await network.connect();
network.send('game:move', { card: 'AS' });                 // без отговор
const room = await network.request('room:join', { code }); // заявка → отговор
network.messages('turn').subscribe((payload) => …);        // съобщения от сървъра
network.events.on('state').subscribe((s) => …);            // idle | connecting | open | reconnecting | closed
```

- Съобщенията, пратени без връзка, чакат на опашка.
- При прекъсване се свързва отново с exponential back-off.
- Заявките без отговор се отхвърлят с `RequestError` (`timeout`, `server` или `disconnected`).
- Формат: `{ type, payload?, id?, replyTo?, error?, ts }` (`core/net/protocol.ts`).

**Mock сървър** (`core/net/mockGame.ts`):

```ts
network.mock?.handle('room:join', (p, { push }) => {
  push('room:update', { players: [p.name] });
  return { roomId: 'r1' };
});
```

| съобщение | отговор |
|---|---|
| `chat:send {from, text}` | push `chat:message` до всички, понякога отговаря и бот |
| `lobby:list` | `Room[]` |
| `room:create {name, game}` | `Room` и push `lobby:update` |
| `room:join {code}` | `Room` или грешка: „Стаята е пълна“ / „Няма стая с код…“ |

**Истински бекенд:** добави `?ws=` към адреса, например `…/Card-games/?ws=wss://example.com/ws`.

## Showcase

`showcase.html`: избираш елемент или компонент от менюто горе и той се показва на сцената. Бутоните под менюто са действия. Логът долу показва WebSocket трафика и сигналите в общия бъс (`◆ play › press`). Избраното се пази в адреса (`#story=button`).

Всяка история получава собствен DI обхват. Всичко, създадено през `create`, се унищожава при смяна на историята.

```ts
// src/core/showcase/stories/coin.story.ts
export const coinStory: Story = {
  id: 'coin',
  name: 'Coin',
  group: 'Елементи',
  create({ create, action, log }) {
    const coin = create(Coin, { id: 'coin', texts: { value: '5' } });
    coin.output.on('spun').subscribe(() => log('завъртя се'));
    action('Завърти', () => coin.commands.emit('spin'));
    return { view: coin };          // по желание: layout(w, h), destroy()
  },
};
```

Добави я в `stories/index.ts`.

## Разработка

```bash
npm install
npm run dev        # http://localhost:5173, с --host е достъпно и от телефона в същата мрежа
npm run check      # проверка на границите между пакетите
npm run build      # check + typecheck + build в dist/
```

Всеки push в `main` минава през build и се публикува в GitHub Pages (`.github/workflows/deploy.yml`).

**Автоматично обновяване.** Build-ът записва `version.json` с commit-а. Отворената страница проверява файла на всеки 15 секунди и при връщане към таба. Щом излезе нова версия, се презарежда и пази `#story=…`. Докато пишеш в текстово поле, изчаква. При `npm run dev` проверката е изключена.
