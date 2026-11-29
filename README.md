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
  components/               Pixi компоненти (Button, PlayingCard, ConnectionBadge…)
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
