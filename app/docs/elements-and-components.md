# Елементи и компоненти

**Елементите** (`src/elements`) са най-малките части: рисуват се сами с Pixi и не знаят за нищо друго. **Компонентите** (`src/components`) сглобяват елементи в по-големи части (ръка с карти, лоби, банер). Игрите слагат на сцената само компоненти.

Всеки клас има три слоя: вход (`config`), комуникация (`commands`) и изход (`output`), вж. [Архитектура](architecture.md). В сайта (`#/packages`) се вижда всеки клас с полетата и кода му, а в `showcase.html` всеки работи на живо.

## Елементи

| елемент | какво е |
|---|---|
| `Button` | бутон с текст, икона или и двете; варианти `primary`, `secondary`, `danger`; състояния normal / hover / pressed / disabled в активен и неактивен вид; смалява текста, ако не се побира |
| `Label` | текст; шрифт `ui`, `mono` или `serif`, максимална ширина, котва |
| `Icon` | вградена векторна икона (`play`, `pause`, `plus`, `minus`, `close`, `send`, `check`, `refresh`…) или картинка |
| `Panel` | правоъгълен фон (рисуван или картинка); може да спира докосванията |
| `TextInput` | поле за текст; не отваря клавиатура сам, а праща `focus { charset }` и получава `insert` / `backspace` / `submit` |
| `Slider` | плъзгач, непрекъснат или на стъпки |
| `Toggle`, `Checkbox`, `RadioButton` | превключвател, отметка, радио бутон (групира ги `RadioGroup`) |
| `Dropdown` | падащ списък; отваря се надолу или нагоре, дългите списъци се скролират |
| `Tabs` | сегментирани табове с плъзгаща се маркировка |
| `ProgressBar`, `Spinner` | лента за напредък и въртящ се индикатор |
| `Badge` | малка табелка с число или кратък текст |
| `Avatar` | кръгъл аватар: снимка или инициали, рамка, точка за статус |
| `Tooltip` | подсказка над елемент (hover или дълго натискане) |
| `ScrollView` | вертикален скрол с инерция и „гумен“ край |
| `PlayingCard` | карта за игра: рисувана (`simple` или `classic`) или картинки (`assets.back`, `assets.faces`); обръща се около средата |
| `Chip` | един казино чип |
| `TurnTimer` | кръгъл таймер за ход; жълтее, червенее и пулсира накрая |

`elements/base` има и общите части: `Element` и `Control` (базови класове), `SignalBus`, `skin.ts` (асети на състоянията), `theme.ts` (тема), `tween`, `motion` (полет на карти), `effects` (конфети, разклащане, проблясване), `focus`, `charset`, `layout`.

## Компоненти

| компонент | какво е |
|---|---|
| `ActionBar` | ред бутони, които делят ширината поравно; показва само позволените (`showOnly`), включва / изключва (`setEnabled`) |
| `Backdrop` | фон на цял екран: сукно или картинка на маса върху рамка, с текст върху масата; `boardFit: 'cover'` – картината покрива целия екран, без разтягане (фонът на шаха); `boardWide` / `backgroundWide` – картини за широк екран (компютър), ползват се от `wideRatio` (1,15) нагоре |
| `Banner` | голямо съобщение в средата („Печелиш!“); тонове info / success / warning / danger |
| `Hand` | ръката на играча във ветрило: избиране (една или няколко карти, `setSelectMode`), местене, изиграване; затъмнява картите, които не могат да се играят |
| `CardPile` | тесте (обърнато) или купчина (с лицето нагоре), с брояч |
| `CardTable` | средата на масата, където падат изиграните карти |
| `TrickArea` | картите на текущата взятка, по едно място за всеки играч около центъра |
| `Talon` | талонът на Сантасе / Белот: тесте с обърнат коз под него |
| `PlayerSeat` | играч на масата: аватар с таймер, име (по желание върху табелка), брой карти, точки, статус |
| `Portrait` | играч на масата: портрет в рамка, табелка с име, светене на ход, балончета, знак (раздаващ) |
| `BackgammonBoard` | дъска за табла: картина на дъската, пулове, бар, избран пул, къде може да отиде, лента за изнасяне; докосване дава полето |
| `Dice` | зарове: лица от картинки, търкаляне, изиграните избледняват |
| `ChessBoard` | шахматна дъска: картина на дъската, фигурите като картинки, избрано поле, ходовете (точки / пръстени), последен ход, шах; докосване дава номера на полето |
| `TileBoard` | плочки на етажи (маджонг): лица от картинки върху празна плочка, всеки етаж изместен нагоре-наляво със сянка; избрана плочка, пулсираща подсказка, затъмнени затворени плочки, махане / връщане / обръщане на лицата; докосване дава горната плочка (`tap`) |
| `BattleshipBoard` | морска карта 10 × 10 за „Морска битка“: златна рамка, море, решетка, координати (А–К, 1–10) като отделни части, кораби (хоризонтални или вертикални, потопените – по-тъмни), попадения / пропуски и златен мерник; докосване дава номера на клетката (`tapCell`), `setInteractive` го включва / изключва |
| `TextPlate` | табела с един ред текст и картинка пред него (име, часовник, „Твой ход“) |
| `DrawRow` | ред скрити гърбове за теглене (Черен Петър): получава брой карти и дали е активен, връща индекса на натиснатата; зоните са поне 44 px и се заключват след избора |
| `CapturedTray` | табела с пленените фигури: със заглавие и „картинка × брой“, или само картинки (`show: 'pieces'` – портретът на притежателя и всяка фигура) |
| `TeamScore` | табела на два отбора: „НИЕ 72 : 58 ТЕ“ на един ред или НИЕ / ТЕ горе с резултатите отдолу (`layout: 'stacked'`); с `expandable` под табелата има ред (`texts.rounds`: `{n}`, `{left}`, `{right}`), а докосване отваря колона с точките от всяка врътка (`addRound`, `clearRounds`, `setRoundsTotal`) |
| `ChipStack` | сума като купчинки чипове + числото |
| `Stepper` | [−] стойност [+]; задържане повтаря |
| `ScoreBoard` | точки по рундове с общ сбор |
| `Picture` | картинка от асетите (заглавие, емблема), без играта да пипа елементи |
| `Modal` | диалог върху затъмнен екран: заглавие, текст, бутони |
| `Toaster` | кратки съобщения отгоре, които изчезват сами |
| `ChatPanel` | чат: списък, поле, бутон; не знае за мрежата |
| `Lobby` | стаи: списък, нова стая, влизане с код |
| `ConnectionStatus` | състояние на връзката и закъснение |
| `AssociationGrid` | маса с илюстровани карти (3 × 2): избор 1 / 2 с номер и контур, уголемяване с лупа, разкриване с верните карти и кой какво е избрал |
| `TextFields` | няколко текстови полета с надпис едно под друго (име, две подсказки) |
| `RadioGroup` | радио бутони, от които точно един е избран |
| `VirtualKeyboard` | екранна клавиатура в Pixi (цифри, BG / EN букви, символи) |

`components/base` има `Component` (базовият клас) и `decks.ts` (тестетата `full`, `7-A`, `9-A`, `deckCards()`, `shuffle()`).

## Вид: асети на състоянията, 9-slice, тема

Всяко състояние се рисува с `SkinAsset`:
- **рисуван**: `{ fill, fillAlpha?, border?, borderWidth?, radius?, shadow? }`;
- **картинка**: `{ texture, slice?, scale?, tint? }` или само името на асета (разтегната картинка).

```ts
// бутон с картинка за всяко състояние
assets: { active: { normal: { background: { texture: 'gold/buttonDark', slice: [22, 22, 22, 22], scale: 'fit' }, content: 0xf3e6c4 } } }
```

**9-slice.** `slice: [ляво, горе, дясно, долу]` е в единиците на текстурата: точки (файл `@2x` има наполовина толкова точки, колкото пиксели). Ъглите трябва да хващат целия заоблен ъгъл с рамката, иначе при смаляване краищата стават остри. `scale` казва колко голяма е рамката:
- по подразбиране: размерът на картинката (Pixi смалява ъглите само ако не се побират);
- число: картинката се рисува в този мащаб;
- `'fit'`: цялата картинка се смалява, докато се побере в елемента; рамката пази формата си и се разтяга само средата. Ползва се за бутони и табелки, нарисувани по-големи, отколкото се показват.

**Тема.** `Theme` (`elements/base/theme.ts`) дава шрифтовете (`font`, `mono`, `serif`) и цветовете (`bg`, `panel`, `border`, `text`, `muted`, `accent`, `info`, `danger`…). Каквото не е подадено в асетите, идва от темата. Пакетът с асети може да носи своя тема (вж. [Асети и скинове](assets-and-skins.md)).

## Нов елемент

```ts
// src/elements/Coin.ts
export interface CoinConfig { size: number; texts: { value: string }; assets: { face: SkinAsset } }
export interface CoinCommands { setValue: string; spin: void }
export interface CoinOutput { spun: void }

const DEFAULTS: CoinConfig = { size: 40, texts: { value: '' }, assets: { face: { fill: 0xf0b429 } } };

/** One coin. Origin = center. */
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

1. Файл в `src/elements/`, експорт в `elements/index.ts`.
2. Настройките са в `config`, константите горе във файла, всеки метод върши едно нещо, коментар над класа (появява се в сайта).
3. История в `core/showcase/stories/` и запис в `stories/index.ts`.

## Нов компонент

Компонентът сглобява елементи с `make()` и ги свързва чрез сигналите им:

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

- `make(Type, settings)` създава елемент със същия контекст; `tell(el, command, payload)` му праща команда; `listen(obs, fn)` се абонира и се отписва сам при унищожаване; `notify(type, payload)` пуска изход.
- Компонентите не знаят за мрежата. `ChatPanel` пуска `send` и показва каквото получи с `addMessage`; връзката със сървъра е в `core`.
- Ако играта има нужда да покаже нещо ново, първо се прави компонент за него (така се появиха `ActionBar`, `Banner`, `Backdrop`, `Portrait`, `TrickArea`, `TeamScore`).
- Експорт в `components/index.ts` и история в showcase.
