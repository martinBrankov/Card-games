# Игри

Пакетът `game` стои между `core` и `components`. Знае само за компоненти и за `rxjs` / `xstate`, не и за Pixi.

## Трите части на една игра

| част | какво прави | файл |
|---|---|---|
| **фабрика** (`GameFactory`) | казва кои асети да се заредят, създава и конфигурира компонентите (текстове, асети, размери) и логиката | `<Игра>Factory.ts` |
| **логика** (`GameLogic`) | цялото поведение като XState машина: състояния, правила, паузи. Не знае за компоненти. | `<Игра>Logic.ts` + `moves.ts`, `rules.ts`, `bot.ts` |
| **игра** (`Game`) | свързва ги: изходи на компонентите → събития към логиката; обявления и състояние на логиката → команди към компонентите; подрежда сцената | `<Игра>Game.ts` |

Играта работи **само с компоненти**. Ако на сцената трябва да се появи нещо ново, първо се прави компонент.

### Фабрика

```ts
export class SantaseFactory extends GameFactory<SantaseConfig, SantaseComponents, SantaseLogic> {
  protected readonly assetRoles = ['table', 'cardBack', 'opponent'];             // задължителни роли
  protected readonly optionalAssetRoles = [...DECK.map(cardFaceRole), ...GoldSkin.roles]; // ако пакетът ги има

  createComponents(): SantaseComponents {
    const gold = this.gold;                                                     // скинът, ако пакетът е от него
    return {
      backdrop: this.createBackdrop(gold),
      playerHand: this.create(Hand, { cardWidth: 68, assets: this.cardAssets }),
      …
    };
  }
  createLogic() { return new SantaseLogic(); }
}
```

- `this.asset(role)` дава името, под което е зареден файлът (`gold/cardBack`).
- `this.cardFaces(deck)` дава лицата на картите от пакета (`{ '10H': 'gold/card10H', … }`); липсващите се рисуват.
- `this.pack` е `LoadedPack` (скин + заредени роли), `this.hasSkin(GOLD, GoldSkin.roles)` казва дали пакетът е от скина.

### Логика

Логиката е XState 5 машина в клас `GameLogic`. Играта говори с нея само през:
- `send(event)`: какво направи играчът (`{ type: 'PLAY', card }`, `{ type: 'HIT' }`…);
- `state$`: всеки нов snapshot (състояние + контекст);
- `on$(type)`: обявления, пуснати с `emit()` (`cardDealt`, `trickTaken`, `handEnd`…);
- `can(event)`: дали машината би приела събитието (бутоните са активни само тогава).

Правилата са чисти функции в `moves.ts`: контекст → `Step { context, events }` (новият контекст и какво да се обяви). Машината само решава **кога** се случва нещо и прилага стъпката:

```ts
function commit(enqueue, step: Step) {
  enqueue.assign(() => step.context);        // във функция: в обект XState би извикал shuffle като assigner
  for (const event of step.events) enqueue.emit(event);
}
playerPlays: enqueueActions(({ context, enqueue }, params: { card }) => commit(enqueue, playCard(context, 'player', params.card))),
```

Паузите са `delays` от правилата (раздаване, теглене, мислене на бота, пауза след взятка), фазите са тагове (`snapshot.hasTag('bidding')`). Ботовете са в `bot.ts` и също са чисти функции.

### Игра

```ts
// изход на компонент → събитие към логиката
this.listen(actions.output.on('action'), (id) => this.logic.send({ type: id }));
// обявление на логиката → команда към компонент
this.listen(this.logic.on$('cardDealt'), (e) => this.parts.shoe.commands.emit('draw'));
// състояние → изглед
this.listen(this.logic.state$.pipe(map(phaseOf), distinctUntilChanged()), (phase) => this.showPhase(phase));
```

**Подреждане.** Всяка игра има рамка за дизайна (`FRAME`, 400 точки широка): частите се слагат на координати в рамката, а тя се мащабира, за да се побере на екрана. `Backdrop` винаги покрива целия екран.

**Изходи и звуци.** Играта само обявява какво е станало (`cardDealt`, `cardPlayed`, `trickTaken`, `handEnd`…). Как звучи решава `core` (`core/game/launch.ts`).

**Живот:** `start()` → `host.loadPack()` → `build()` → `layout()` при всяка промяна на размера → `run()`. `destroy()` спира всичко. Командата `restart` започва отначало.

## GameHost

Играта не импортира `core`. От какво има нужда описва в `game/base/GameHost.ts`, а `core/game/ContainerGameHost.ts` го дава:

| | какво прави |
|---|---|
| `create(Type, settings)` | създава компонент през DI (тема, асети, overlay) |
| `loadPack(request)` | чете `pack.json`, зарежда ролите през Pixi Assets, слага темата на пакета в обхвата на играта; връща `LoadedPack { pack, skin, roles }` |
| `loadedPack(pack)` | какво е заредено от пакета |
| `scene` | `add()`, `remove()`, `size$` |

```ts
const { host, game } = launchGame('belot', injector, { pack: 'gold' });  // core/game/launch.ts
await game.start();
```

## Белот

Табелата горе вдясно показва спечелените цели игри (НИЕ : ТЕ), под нея точките на текущата игра; докосване показва врътките (точките от всяко раздаване) на текущата игра.

Четирима: ти и партньор (ботове са партньорът и двамата противници). Само в скина „Злато“. Тесте `7-A`.
- Раздават се 5 (3 + 2), наддава се, после още по 3. Играе се обратно на часовника.
- Наддаване: ♣ < ♦ < ♥ < ♠ < Без коз < Всичко коз; Контра (×2) и Ре-контра (×4). Четири паса → ново раздаване.
- Отговаряш на боя; в коза и във Всичко коз качваш. Нямаш боя: цакаш и надцакваш, освен ако партньорът държи ръката.
- Анонси (автоматично): терца 20, кварта 50, квинта 100, каре 100 / 150 (деветки) / 200 (валета), белот 20. Поредиците се зачитат само на отбора с най-добрата.
- Последна ръка +10, капо +90. Без коз: точките ×2. Който е наддал, трябва да има повече, иначе е „вътре“; при равенство е „висяща“.
- Закръгляне: коз от 6 нагоре, Без коз от 5, Всичко коз от 4. Игра до 151.
- Карта се играе с две докосвания.

Файлове: `BelotGame` (портрети, ръка, взятка в кръст, бутони за наддаване, меню), `BelotFactory` (всичко от `GoldSkin`), `BelotLogic`, `moves.ts`, `rules.ts` (ред, стойности, позволени карти), `declarations.ts`, `scoring.ts`, `bot.ts`.

## Сантасе

Срещу бот, тесте `9-A` (24 карти):
- раздаване 3 + 3, коз, 3 + 3; след всяка взятка печелившият тегли пръв;
- докато талонът е отворен, няма задължение за боя; когато е затворен или свършил, отговаряш на боя и качваш, иначе цакаш;
- 20 / 40 се обявяват автоматично, когато водиш с поп или дама от двойка;
- „Смени 9“ разменя деветката коз с картата под талона; „Затвори“ затваря талона (ако не стигнеш 66, противникът взима 3 точки);
- последната взятка носи 10 точки; раздаването печели първият с 66; 3 / 2 / 1 игрови точки; мачът е до 11.

Файлове: `SantaseGame` (двоен тап за изиграване, талон → ръце → маса → взятки), `SantaseFactory` (обикновен вид или скин „Злато“), `SantaseLogic`, `moves.ts`, `rules.ts`, `bot.ts`.

## Блекджек

Срещу крупието, тесте `full` (52 карти, 1 тесте в обувката):
- целта е да си по-близо до 21 от крупието, без да минеш 21;
- блекджек (A + 10) плаща 3 към 2;
- удвояване на първите две карти: още една карта и двоен залог;
- крупието тегли до 16 и спира на 17;
- започваш с 1000, залог от 10 до 500.

Файлове: `BlackjackGame`, `BlackjackFactory` (обикновен вид или скин „Злато“), `BlackjackLogic`, `rules.ts` (стойност на ръка, изход, изплащане).

## Нова игра

1. Папка `src/game/<игра>/`: `types.ts` (контекст, събития, обявления, фази), `rules.ts`, `moves.ts` (чисти функции → `Step`), `bot.ts` ако има бот, `<Игра>Logic.ts` (машината), `config.ts` (текстове, правила, пакет), `<Игра>Factory.ts`, `<Игра>Game.ts`, `index.ts`.
2. Тестето: `deckCards('full' | '7-A' | '9-A')` от `components`, разбъркване с `shuffle()`. Лицата на картите: `optionalAssetRoles = DECK.map(cardFaceRole)` и `faces: this.cardFaces(DECK)`.
3. Скин: добави `...GoldSkin.roles` в незадължителните роли и строй частите от `GoldSkin`, когато `hasSkin(GOLD, GoldSkin.roles)`.
4. Липсва част на сцената? Направи компонент.
5. Експорт в `game/index.ts`, запис в `core/game/catalog.ts` (име, правила, пакет, тесте) и в `createGame()` в `core/game/launch.ts` (и звуците ѝ).
6. Сайтът (`#/games`) и showcase я показват сами от каталога.
7. Провери: `node scripts/check-architecture.mjs`, typecheck, симулации на логиката и снимки в браузъра (вж. [Разработка](development.md)).
