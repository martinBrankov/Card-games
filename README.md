# Card Games

Мобилни игри с карти на **PixiJS 8** + **TypeScript** + **Vite** + **RxJS**. Комуникацията с бекенда минава през **WebSocket**. Засега се използва mock сървър в паметта.

**На живо:** https://martinbrankov.github.io/Card-games/

## Архитектура

Кодът е разделен на три пакета. Всеки пакет знае само за пакетите под него:

```
core        ← знае за всички, сглобява приложението (DI, мрежа, услуги, showcase)
 └ components  ← знае само за elements (чат, лоби, ръка с карти, модал…)
    └ elements    ← не знае за никого (бутон, поле, слайдер, карта…)
```

Правилото се проверява при всеки build от `scripts/check-architecture.mjs` (`npm run check`). Ако `elements` импортира нещо от `components` или `core`, build-ът спира.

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

Асетите за състоянията са или рисувани (`{ fill, stroke, radius }`), или картинки (`{ texture, slice, tint }`, с 9-slice). Каквото не е подадено, идва от темата.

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
  main.ts                     App.start(...)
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
    RadioGroup, Stepper, VirtualKeyboard, Modal, Toaster, ChatPanel, Lobby,
    Hand, CardPile, CardTable, PlayerSeat, ChipStack, ScoreBoard, ConnectionStatus
  core/                       знае за всичко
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

Избираш елемент или компонент от менюто горе и той се показва на сцената. Бутоните под менюто са действия. Логът долу показва WebSocket трафика и сигналите в общия бъс (`◆ play › press`). Избраното се пази в адреса (`#story=button`).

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
