# Card Games

Мобилни игри с карти на **PixiJS 8** + **TypeScript** + **Vite**. Комуникацията с бекенда минава през **WebSocket**. Засега се използва mock сървър в паметта.

**На живо:** https://martinbrankov.github.io/Card-games/

## Структура

```
index.html                  toolbar + #stage (Pixi canvas) + лог
src/
  main.ts                   старт: Core → Stage → Showcase
  core/
    Core.ts                 централният клас, държи WebSocket връзката
    Emitter.ts              малък типизиран event emitter
  net/
    protocol.ts             формат на съобщенията (JSON)
    Transport.ts            общ интерфейс за връзка
    WebSocketTransport.ts   истински WebSocket
    MockTransport.ts        фалшив сървър в паметта
  stage/
    Stage.ts                Pixi Application, монтира canvas, следи размера
  components/               Pixi компоненти (всичко се импортира от components/index.ts)
    button/                 Button (без текст), TextButton, skins (стилове за всяко състояние)
    input/                  TextInput, VirtualKeyboard, charset (ограничения на символите)
    cards/                  Hand, CardPile, motion (анимации), TurnTimer, PlayerSeat, Chips, ScoreBoard
    Slider, Toggle, Radio, Checkbox, Stepper, Tabs, Dropdown
    Avatar, Badge, ProgressBar/Spinner, Tooltip, Toast, Modal, ScrollContainer
    ChatPanel, Lobby        готови екрани, вързани към Core (WebSocket)
    effects.ts              confetti, shake, flash, pop, floatText
    layout.ts               stack, grid, anchor
    theme.ts                общи цветове и шрифтове
    interaction.ts          PressTracker: hover/pressed логика за всички контроли
  core/Sound.ts             звукови ефекти чрез Web Audio, без файлове
  net/mockGame.ts           фалшив сървър за чат и лоби
  showcase/                 лаборатория за компоненти (избор от списък)
    stories/                по една „история“ за всеки компонент
  utils/tween.ts            малки анимации върху Pixi ticker-а
```

## Core и WebSocket

```ts
const core = new Core({ mock: true });              // или { url: 'wss://…' }
await core.connect();

core.send('game:move', { card: 'AS' });             // без отговор
const res = await core.request('ping');             // заявка → отговор (по id)
core.subscribe('turn', (payload) => { … });         // съобщения, пратени от сървъра
core.on('state', (s) => { … });                     // idle | connecting | open | reconnecting | closed
```

- Съобщенията, пратени без връзка, чакат на опашка и тръгват при свързване.
- При прекъсване се свързва отново с exponential back-off.
- Заявките, за които още няма отговор, се отхвърлят с `RequestError` (`timeout`, `server` или `disconnected`).

**Формат на съобщенията:** `{ type, payload?, id?, replyTo?, error?, ts }`. Подробности има в `src/net/protocol.ts`.

**Mock сървър.** Логиката на фалшивия сървър се добавя така:

```ts
core.mock?.handle('room:join', (p, { push }) => {
  push('room:update', { players: [p.name] });  // съобщение, пратено от сървъра
  return { roomId: 'r1' };                      // отговор на заявката
});
```

Вградени типове: `ping`, `echo`, `broadcast`.

**Истински бекенд.** Добави `?ws=` към адреса, например `…/Card-games/?ws=wss://example.com/ws`.

## Бутони

`Button` е бутон без текст, за икони. `TextButton` е бутон с надпис. И двата имат еднакви състояния:

| | normal | hover | pressed | disabled |
|---|---|---|---|---|
| **active** (по подразбиране): светнал, избран, „вкл“ | ✓ | ✓ | ✓ | ✓ |
| **inactive**: с контур, неизбран, „изкл“, но може да се натиска | ✓ | ✓ | ✓ | ✓ |

```ts
new TextButton({ text: 'Играй', onPress: () => … });
new TextButton({ text: 'Звук', toggle: true, onToggle: (on) => … }); // всяко натискане сменя active/inactive
new Button({ content: playIcon(22), variant: 'danger' });            // иконата се рисува бяла и се оцветява според състоянието
btn.active = false; btn.disabled = true;
btn.forcedState = 'hover';                                           // показва състояние на сила (за преглед)
```

Варианти: `primary`, `secondary`, `danger`. Може и изцяло свой `skin` (виж `button/skins.ts`).

Hover работи само с мишка. На телефон всички състояния се виждат в Showcase → **Button · всички състояния**.

## Контроли

Всички контроли имат състояния **normal / hover / pressed / disabled**. Hover работи само с мишка.

```ts
new Slider({ min: 0, max: 100, value: 40, onChange, onChangeEnd });  // нормален
new Slider({ min: 0, max: 500, step: 50, format: (v) => `${v} лв` }); // стъпков, с точки
new Toggle({ label: 'Звук', value: true, onChange });
new RadioGroup({ options: [{ value: 'easy', label: 'Лесно' }, …], value: 'easy', direction: 'vertical' });
new Dropdown({ items: [{ value: 'belot', label: 'Белот' }, …], overlay: stage.overlay, onChange });
```

### Текстово поле и клавиатура

```ts
const keyboard = new VirtualKeyboard({ stage });          // закача се най-долу в stage.overlay
new TextInput({ keyboard, charset: 'letters', maxLength: 16, placeholder: 'Име' });
new TextInput({ keyboard, charset: 'digits', maxLength: 6 });
new TextInput({ keyboard, charset: /[A-Z0-9]/ });         // собствено правило; „a“ се превръща в „A“
```

| charset | клавиатура |
|---|---|
| `'all'` | букви (БГ фонетична / EN) + цифри и символи (2 страници) |
| `'letters'` | само букви, без цифри и символи. Интервалът е изключен. |
| `'digits'` | голям цифров панел |
| `RegExp` | всички страници, неразрешените клавиши са изключени |

Shift: едно докосване е главна буква само за следващия символ, две бързи докосвания са Caps Lock. ⌫ трие докато го държиш. ↵ вика `onSubmit` и затваря клавиатурата. Докосване извън полето също я затваря. На компютър работи и истинската клавиатура, със същите ограничения. Курсорът винаги е в края на текста.

## Карти

```ts
const deck = new CardPile({ cards: CardPile.shuffledDeck(['7','8','9','10','J','Q','K','A']), label: 'Тесте' });
const hand = new Hand({ onPlay: (card) => moveTo(card, table, { x: 0, y: 0 }) });
hand.add(deck.draw()!, { flip: true });       // картата лети от тестето към ръката и се обръща
await discard.receive(card);                   // лети към купчината и се слива с нея
seat.setActive(true, 15_000);                  // PlayerSeat с таймер за хода
pot.amount += 100;                             // ChipStack
board.addRound([120, 42, 0, 0]);               // ScoreBoard
```

## Мрежа: чат и лоби

`ChatPanel` и `Lobby` говорят със сървъра през `Core`. В mock режим отговаря `net/mockGame.ts`:

| съобщение | отговор |
|---|---|
| `chat:send {from, text}` | push `chat:message` до всички. Понякога отговаря и бот. |
| `lobby:list` | `Room[]` |
| `room:create {name, game}` | `Room` и push `lobby:update` |
| `room:join {code}` | `Room` или грешка: „Стаята е пълна“ или „Няма стая с код…“ |

Истинският сървър трябва да спазва същия протокол. Типовете са в `net/protocol.ts`.

## Ефекти и звук

```ts
confetti(layer, { x, y });  shake(card);  flash(card);  floatText(layer, '+10', x, y);
sound.play('deal');          // click, deal, flip, chip, win, lose, error, tick, notify
sound.muted = true;          // помни се. Бутонът 🔊 горе го превключва.
```

Всеки бутон прави „click“ чрез `Button.onAnyPress`.

## Showcase: тестване на компоненти

Избираш компонент от падащото меню горе и той се показва на сцената. Бутоните под менюто са действия за конкретния компонент. Логът долу се отваря с докосване и показва целия WebSocket трафик. Избраният компонент се пази в адреса (`#story=playing-card`).

**Нов компонент:**

1. `src/components/MyThing.ts`: клас, който наследява `Container`
2. `src/showcase/stories/my-thing.story.ts`:
   ```ts
   export const myThingStory: Story = {
     id: 'my-thing',
     name: 'MyThing',
     create({ core, log, action }) {
       const view = new MyThing();
       action('Направи нещо', () => log('готово'));
       return { view };            // по желание: layout(w, h), destroy()
     },
   };
   ```
3. Добави го в `src/showcase/stories/index.ts`

## Разработка

```bash
npm install
npm run dev        # http://localhost:5173, с --host е достъпно и от телефона в същата мрежа
npm run build      # typecheck + build в dist/
```

Всеки push в `main` минава през build и се публикува в GitHub Pages чрез `.github/workflows/deploy.yml`.

**Автоматично обновяване.** Build-ът записва `version.json` с commit-а. Отворената страница проверява файла на всеки 15 секунди и при връщане към таба. Щом излезе нова версия, показва „Нова версия · обновявам…“ и се презарежда, като пази `#story=…`. Докато пишеш в текстово поле, изчаква. Текущият build се вижда в лентата на лога долу. При `npm run dev` проверката е изключена.
