# Приложението (core)

`core` е единственият пакет, който знае за всички останали. Той сглобява приложението: Pixi сцената, DI, услугите, мрежата, звуците, пускането на игри и showcase-а.

## Страници

| страница | вход | какво прави |
|---|---|---|
| `index.html` | `src/docs/main.ts` | сайтът с документацията (DOM, без Pixi) |
| `play.html?game=<id>&pack=<пакет>` | `src/play.ts` → `App.play()` | Фонът запълва екрана. Квадратните бутони са на един ред. Вляво са къщичката за лобито и менюто на играта, ако има такова, а вдясно са звукът и целият екран. На iPhone има подсказка за добавяне към началния екран. Нова игра се започва от самата игра. |
| `showcase.html` | `src/showcase.ts` → `App.start()` | лабораторията: всеки елемент, компонент и игра на живо |

Vite ги строи като три отделни страници (`vite.config.ts`).

## App

`core/App.ts`:
- `App.start(options)`: showcase-ът (сцена, лента с истории, действия, лог, мрежа);
- `App.play({ stageHost, game, pack })`: една игра; връща `{ app, game }`.

И двете правят `Stage` (Pixi `Application`, оразмерява се по елемента-домакин), `Injector` с тема, асети, overlay, екран, общ бъс, звуци и услуги.

## Услуги

| | какво прави |
|---|---|
| `KeyboardService` | една екранна клавиатура за всички текстови полета: отваря се при фокус, затваря се при Enter или докосване извън полето; `visibility$` казва колко място заема |
| `ToastService` | `toasts.show('Запазено', 'success')` |
| `ModalService` | `const choice = await modals.open({ texts: { title: 'Изход?' }, buttons: [...] })` |
| `Sound` | Бутонът с говорител включва и изключва ефектите и фона. Изборът се запазва между посещенията. Звукът започва след докосване или натискане на клавиш. |

### Звук в игрите

Играта съобщава какво се е случило. Файлът `entry.ts` свързва събитията със звуци чрез `core/game/launch.ts`. При взятка в Белот например звъни монета. Раздаването и обръщането на картите, воят и гласовете на животните се синтезират с Web Audio.

`core/SoundBank.ts` зарежда при нужда 28 MP3 файла от `asset-packs/sfx/`. За всяка настилка се редуват четири стъпки. В „Горски спринт 3D“ скокът, плъзгането и приземяването имат отделни звуци. Вятърът и дъждът са тих фон само в избрани игри. Фонът спира при пауза, край или скриване на страницата.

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
- Транспорти: `WebSocketTransport` (истински сървър) и `MockTransport` (в паметта, със закъснение и JSON на всяко съобщение).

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

**Истински бекенд:** добави `?ws=` към адреса, например `…/Card-games/showcase.html?ws=wss://example.com/ws`.

## Showcase

`showcase.html`: избираш история от менюто горе и тя се показва на сцената. Бутоните под менюто са действия. Логът долу показва WebSocket трафика и сигналите в общия бъс (`◆ play › press`). Избраното се пази в адреса (`#story=button`). Историята „Игри“ пуска всяка игра и сменя пакетите с асети.

Всяка история получава собствен DI обхват; всичко, създадено през `create`, се унищожава при смяна.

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

## Автоматично обновяване

Build-ът записва `version.json` с commit-а. Отворената страница го проверява на всеки 15 секунди, при връщане към таба и при връщане на интернета. Щом излезе нова версия, се презарежда и пази `#story=…`. Докато пишеш в текстово поле, изчаква. При `npm run dev` проверката е изключена.

Адресите с `?v=<commit>` (линковете след всяка промяна) само заобикалят кеша на браузъра.

## Сайтът с документацията

`index.html` се генерира от самия код при всеки build: `scripts/docs-model.mjs` чете `src/` с TypeScript компилатора (класове, интерфейси, членове, коментари, код) и `docs/*.md` и ги подава като модул `virtual:docs-model`. Нов клас, коментар или глава тук се появява в сайта сам.

| адрес | какво има |
|---|---|
| `#/` | схеми на архитектурата: пакети, слоеве, как тръгва игра, асети |
| `#/packages[/<пакет>[/<част>[/<клас>]]]` | пакет → елемент / компонент / игра → клас → кода му, с оцветяване и връзки |
| `#/games` | игрите: правила, избор на пакет, „Играй“, тесте |
| `#/assets[/<пакет>]` | пакетите с асети: всеки файл, тестетата, скинът и темата |
| `#/guide[/<глава>]` | тази документация |

Файлове: `src/docs/main.ts`, `router.ts`, `model.ts`, `dom.ts`, `highlight.ts`, `diagram.ts`, `markdown.ts`, `links.ts`, `docs.css`, `views/` (overview, packages, games, assets, guide).
