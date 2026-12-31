import {
    ActionBar, ArrowCubeView, VoxelView, Backdrop, BackgammonBoard, BattleshipBoard, Banner, PhysicsField, PowerMeter, SpinPicker, SlotReels, SpinWheel, BetTable, NumberBoard, BallTray, ScratchCard, FlightSky, RosterPanel, CapturedTray, CellGrid, SlidingBoard, GemBoard, MergeGrid, LevelChain, PairGrid, ShapeSorter, BalloonSky, LetterPicker, Gallows, StoneBoard, DropBoard, DominoLine, DominoHand, PegBoard, PointBoard, TrackBoard, LetterGrid, LetterRack, NonogramBoard, RoomBoard, LineBoard, TubeRack, JigsawTable, TangramBoard, IslandBoard, BlockWell, BlockGrid, BubbleField, SnakeField, DartBoard, PenaltyGoal, ArcheryRange, FishingLake, FlyerField, ShooterField, TankArena, RabbitView, RunnerTrack, ColouringBoard, AlphabetCard, CountingMat, MazeBoard, AnimalCards, MancalaBoard, LadderBoard, DotsBoard, Dice, DefenseField, DefenseHud, DefenseShop, TowerMenu, CardPile, ChessBoard, DrawRow, TextPlate, TileBoard, SolitaireTable, MeldRow, CardTable, ChatPanel, ChipStack, CommunityCards, ConnectionStatus, Hand, Lobby, Modal, Picture, PlayerSeat, PlayerScore, Portrait, RadioGroup, ScoreBoard, Stepper, Talon, TeamScore, Toaster, TrickArea, TrickHistory, VirtualKeyboard, AssociationGrid, TextFields, PictureHand, PicturePile,
    type PictureCardData,
    deckCards, type CardData,
} from '@app/components';
import { skyBridgesSample, DEFAULT_SKY_BRIDGES_CONFIG, SKY_BRIDGES_PALETTE, arrowCubeSample, DEFAULT_ARROW_CUBE_CONFIG, ASSOCIATION_CARDS, associationCardRole, BATTLESHIP_FRAME, faceRole, RUNE_COLORS, NORMAL_SYMBOLS, SPECIAL_SYMBOLS, faceOf, runeFaceRole, ROULETTE_WHEEL, rouletteSpots, ROULETTE_TABLE } from '@app/game';
import { column, fixed, row, type Sample } from './samples';
import type { BuildContext, LibraryEntry } from './types';

type Samples = (ctx: BuildContext) => Sample[];

/** A component entry: its samples laid out in a column. */
function component(name: string, samples: Samples, minWidth?: number): LibraryEntry {
    return { id: `components/${name.toLowerCase()}`, level: 'components', name, file: `app/src/components/${name}.ts`, build: (ctx) => column(samples(ctx), minWidth) };
}

const HAND: CardData[] = [
    { rank: '7', suit: 'S' }, { rank: 'J', suit: 'H' }, { rank: '9', suit: 'H' }, { rank: 'A', suit: 'D' }, { rank: '10', suit: 'C' }, { rank: 'K', suit: 'C' }, { rank: 'Q', suit: 'S' }, { rank: 'A', suit: 'S' },
];

/** Every component of `app/src/components`, plain look and (when loaded) the gold skin. */
/** Mahjong faces the TileBoard samples show (main.ts loads them from the `mahjong` pack). */
export const MAHJONG_SAMPLE_FACES = ['d1', 'b5', 'c3', 'c7', 'wE', 'rR', 'f2'];

/** „Руни“ cards for the picture-card samples (main.ts loads their roles from the `runes` pack). */
export const RUNE_SAMPLE_FACES = RUNE_COLORS.flatMap((color) => [...NORMAL_SYMBOLS, ...SPECIAL_SYMBOLS].map((symbol) => ({ color, symbol })));
export const RUNE_SAMPLE_ROLES = RUNE_SAMPLE_FACES.map((f) => runeFaceRole(f.color, f.symbol));
/** GPT pictures of the gold puzzles / board games, for the samples „с картините“ (aliases gold/<role>). */
const KID_SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'hexagon'];
const KID_BALLOONS = ['red', 'yellow', 'green', 'blue', 'purple', 'orange'];
export const GOLD_BOARD_SAMPLE_ROLES = [
    'tankGuardAtlas', 'tankGuardUnits', 'tankGuardSky', 'rabbitForest', 'rabbitGround', 'rabbitLedge', 'rabbitTree', 'rabbitBush', 'rabbitCarrot', 'rabbitGem', 'rabbitHeart', 'rabbitOgre', 'rabbitBat', 'rabbitGate',
    'sudokuBoard', 'minesTray', 'minesTile', 'minesTileOpen', 'minesFlag', 'minesMine',
    'jewelsTray', 'jewelRuby', 'jewelEmerald', 'jewelSapphire', 'jewelTopaz', 'jewelAmethyst', 'jewelStar', 'jewelsSelected',
    'fifteenTray', 'fifteenTile', 'fifteenTileHome', 'hangmanKey', 'hangmanKeyHit', 'hangmanKeyMiss', 'hangmanStage3', 'hangmanWon',
    'goBoard', 'goStoneBlack', 'goStoneWhite', 'reversiBoard', 'reversiDiscBlack', 'reversiDiscWhite', 'reversiDiscFlip',
    'mancalaBoard', ...[1, 2, 3, 4, 5, 6].map((n) => `mancalaSeed${n}`),
    'dotsBoard', 'dotsDot', 'dotsLineRed', 'dotsLineBlue', 'dotsBoxRed', 'dotsBoxBlue', 'laddersBoard', 'laddersPawnRed', 'laddersPawnBlue',
    // the casino games
    'slotsCabinet', 'slotsCherry', 'slotsLemon', 'slotsBell', 'slotsStar', 'slotsDiamond', 'slotsCrown',
    'wheelOfFortuneWheel', 'wheelOfFortuneHub', 'wheelOfFortunePointer', 'rouletteWheel', 'rouletteBall', 'rouletteFelt', 'rouletteChip', 'rouletteDolly',
    'kenoFrame', 'kenoBall', 'kenoTileIdle', 'kenoTileSelected', 'kenoTileHit', 'bingoFrame', 'bingoBall', 'bingoCell', 'bingoDaub', 'bingoWin',
    'scratchTicket', 'scratchFoil', 'scratchCoin', 'scratchClover', 'scratchStar', 'scratchGem',
    'flightPlayer', 'flightRivalBlue', 'flightRivalIvory', 'flightContrail', 'flightCloud', 'flightPanel', 'backgroundFlight',
    // „Плъзни и слей“: the tray, an empty place and the eleven treasures of „Сливане“
    'slideMergeTray', 'slideMergeCell', ...Array.from({ length: 11 }, (_, i) => `mergeItem${i + 1}`),
    // the games for small children
    'pairsBack', 'pairsFront', ...Array.from({ length: 8 }, (_, i) => `pairsAnimal${i + 1}`),
    'shapesBoard', ...KID_SHAPES.map((k) => `shapes${k[0].toUpperCase()}${k.slice(1)}`),
    'balloonsSky', ...KID_BALLOONS.map((c) => `balloons${c[0].toUpperCase()}${c.slice(1)}`),
];
const art = (role: string) => `gold/${role}`;
/** Back and faces of „Руни“ as picture-card assets (aliases runes/<role>). */
export function runeAssets() {
    return { back: 'runes/cardBack', faces: Object.fromEntries(RUNE_SAMPLE_FACES.map((f) => [faceOf(f), `runes/${runeFaceRole(f.color, f.symbol)}`])) };
}
/** `n` sample cards with unique ids, colours and symbols mixed. */
export function runeCards(n: number, from = 0): PictureCardData[] {
    return Array.from({ length: n }, (_, i) => {
        const f = RUNE_SAMPLE_FACES[(from + i * 7) % RUNE_SAMPLE_FACES.length];
        return { id: `${faceOf(f)}-${i}`, face: faceOf(f) };
    });
}

export const COMPONENTS: LibraryEntry[] = [
    component('ArrowCubeView', ({ create }) => {
        const cube = create(ArrowCubeView, { texts: DEFAULT_ARROW_CUBE_CONFIG.texts });
        cube.commands.emit('resize', { width: 350, height: 680 });
        cube.commands.emit('frame', arrowCubeSample(1));
        return [{ caption: 'Стрелки 3D', part: cube }];
    }),
    component('VoxelView', ({ create }) => {
        const { dig, place, unavailable } = DEFAULT_SKY_BRIDGES_CONFIG.texts;
        const world = create(VoxelView, { texts: { dig, place, unavailable }, assets: { atlas: null }, palette: SKY_BRIDGES_PALETTE });
        world.commands.emit('resize', { width: 350, height: 680 });
        world.commands.emit('frame', skyBridgesSample());
        return [{ caption: 'Небесни мостове: кубичен свят (цветове без атласа)', part: world }];
    }),
    component('Backdrop', ({ create, gold }) => [
        { caption: 'обикновен', part: create(Backdrop, { width: 300, height: 180, texts: { title: 'Блекджек плаща 3 към 2', subtitle: 'Текст на масата' } }) },
        ...(gold ? [{ caption: 'златен скин', part: gold.create(Backdrop, { width: 300, height: 180, ...gold.skin.backdrop() }) }] : []),
    ]),
    component('DefenseField', ({ create }) => [
        {
            caption: 'карта с кули и противници',
            part: (() => {
                const field = create(DefenseField, { width: 240, models: 'asset-packs/laurel-pass/', pads: [{ x: 231, y: 62 }, { x: 397, y: 219 }, { x: 276, y: 268 }] });
                field.commands.emit('setPads', ['taken', 'open', 'blocked']);
                field.commands.emit('setTowers', [{ pad: 0, kind: 'bolt' }]);
                field.commands.emit('setEnemies', [{ id: 1, kind: 'scout', x: 64, y: 90, ratio: 0.5, slowed: false }]);
                field.commands.emit('showRange', { pad: 1, radius: 145 });
                return field;
            })(),
        },
        {
            caption: 'ниво II с войници · ударена · превзета · строител и отряд',
            part: (() => {
                const field = create(DefenseField, { width: 240, models: 'asset-packs/laurel-pass/', unitCrowd: { squad: 3 }, pads: [{ x: 150, y: 150 }, { x: 330, y: 230 }, { x: 480, y: 420 }] });
                field.commands.emit('setPads', ['taken', 'taken', 'taken']);
                field.commands.emit('setTowers', [
                    { pad: 0, kind: 'bolt', level: 2, soldiers: { now: 5, max: 6 }, building: 1 },
                    { pad: 1, kind: 'pulse', level: 1, soldiers: { now: 1, max: 4 }, building: 0.4, work: 0.6 },
                    { pad: 2, kind: 'bolt', level: 1, taken: true, soldiers: { now: 0, max: 4 }, building: 1 },
                ]);
                field.commands.emit('setUnits', [
                    { id: 1, kind: 'builder', x: 300, y: 240, ratio: 1, working: true },
                    { id: 2, kind: 'squad', x: 420, y: 560, ratio: 0.7, working: false },
                ]);
                return field;
            })(),
        },
    ]),
    component('DefenseHud', ({ create }) => [{ caption: 'База · Запас · Вълна · пауза', part: create(DefenseHud, { width: 360 }) }]),
    component('TowerMenu', ({ create }) => {
        const actions = (taken: boolean) => [
            { id: 'reinforce', label: 'Войска', price: 30, enabled: true, affordable: true },
            { id: 'repair', label: 'Ремонт', price: 20, enabled: !taken, affordable: true, note: taken ? 'у келтите' : null },
            { id: 'upgrade', label: 'Ниво II', price: 70, enabled: !taken, affordable: false, note: taken ? 'у келтите' : null },
            { id: 'sell', label: 'Събори', price: 30, gain: true, enabled: !taken, affordable: true, note: taken ? 'у келтите' : null },
        ];
        const own = create(TowerMenu, {});
        own.commands.emit('show', { title: 'Стрелци · I', soldiers: { now: 3, max: 4 }, building: { now: 60, max: 100 }, status: null, actions: actions(false) });
        const taken = create(TowerMenu, {});
        taken.commands.emit('show', { title: 'Балиста · II', soldiers: { now: 0, max: 6 }, building: { now: 160, max: 160 }, status: 'Келтите държат кулата – прати войска', actions: actions(true) });
        return [
            { caption: 'своя кула · червена цена = не стига', part: own },
            { caption: 'превзета кула: само „Войска“', part: taken },
        ];
    }),
    component('DefenseShop', ({ create }) => {
        const items = [
            { id: 'bolt', name: 'Стрелци', price: 60, picture: null },
            { id: 'pulse', name: 'Балиста', price: 80, picture: null },
        ];
        const chosen = create(DefenseShop, { items });
        chosen.commands.emit('setChosen', 'bolt');
        chosen.commands.emit('setAffordable', ['bolt']);
        return [
            { caption: 'избрана кула · недостъпна (червена цена)', part: chosen },
            { caption: 'изключено (пауза)', part: (() => {
                const off = create(DefenseShop, { items });
                off.commands.emit('setEnabled', false);
                return off;
            })() },
        ];
    }),
    component('Hand', ({ create, gold }) => {
        const plain = create(Hand, { cardWidth: 64, maxWidth: 320 });
        plain.commands.emit('setCards', HAND);
        const samples: Sample[] = [{ caption: 'ветрило', part: fixed(plain, 340, 130, 0.5 - 160 / 340, 0.15) }];
        if (gold) {
            const golden = gold.create(Hand, { cardWidth: 64, maxWidth: 320, assets: gold.cards });
            golden.commands.emit('setCards', HAND);
            samples.push({ caption: 'златен скин', part: fixed(golden, 340, 130, 0.5 - 160 / 340, 0.15) });
        }
        return samples;
    }, 360),
    component('CardPile', ({ create, gold }) => [
        { caption: 'тесте', part: fixed(create(CardPile, { cards: deckCards('7-A'), cardWidth: 70, texts: { label: 'Тесте' } }), 120, 150, 0.5, 0.42) },
        ...(gold ? [{ caption: 'златен скин', part: fixed(gold.create(CardPile, { cards: deckCards('9-A'), cardWidth: 70, assets: gold.cards }), 120, 130, 0.5, 0.5) }] : []),
    ]),
    component('SolitaireTable', ({ create, gold }) => {
        const make = gold ? gold.create : create;
        const card = (code: string, faceUp = true) => ({ id: code, card: { rank: code.slice(0, -1) as CardData['rank'], suit: code.slice(-1) as CardData['suit'] }, faceUp });
        const table = make(SolitaireTable, { width: 228, height: 220, cardWidth: 52, assets: { cards: gold?.cards ?? {} } });
        table.commands.emit('setPiles', [
            { id: 'stock', x: 0, y: 0, mark: '↻', cards: [card('2C', false), card('9D', false)] },
            { id: 'waste', x: 58, y: 0, mark: null, fan: 'right', spread: 3, topOnly: true, cards: [card('4S'), card('JH'), card('7C')] },
            { id: 'f0', x: 176, y: 0, mark: 'A', topOnly: true, cards: [] },
            { id: 't0', x: 0, y: 86, fan: 'down', mark: 'K', cards: [card('5D', false), card('QS', false), card('9C'), card('8H'), card('7S')] },
            { id: 't1', x: 58, y: 86, fan: 'down', mark: 'K', cards: [card('KH')] },
            { id: 't2', x: 116, y: 86, fan: 'down', mark: 'K', cards: [] },
        ]);
        table.commands.emit('setHint', { from: { pile: 't0', index: 2 }, to: 't1' });
        return [{ caption: 'тесте, обърнати по три, място за асо · колони (затворени, открити, празна) · подсказка', part: fixed(table, 228, 220, 0, 0) }];
    }),
    component('MeldRow', ({ create, gold }) => {
        const make = gold ? gold.create : create;
        const card = (code: string) => ({ rank: code.slice(0, -1) as CardData['rank'], suit: code.slice(-1) as CardData['suit'] });
        const row = make(MeldRow, { width: 300, cardWidth: 34, step: 10, rows: 2, assets: gold?.cards ?? {} });
        row.commands.emit('setMelds', [
            { id: 'red', cards: [card('3H')], label: '+100' },
            { id: 'k', cards: ['KH', 'KS', 'KD', 'KC', 'KH', 'KS', 'KD'].map(card), closed: 'natural', label: '500' },
            { id: '7', cards: ['7H', '7S', '2D'].map(card), label: '30' },
            { id: '9', cards: ['9H', '9S', '9D', '9C', '2C'].map(card), label: '60' },
        ]);
        row.commands.emit('setHighlight', ['7']);
        return [{ caption: 'червена тройка · чиста канаста · комбинации с жокер · светеща може да вземе избраните', part: fixed(row, 300, 140, 0, 0) }];
    }),
    component('CardTable', ({ create }) => {
        const table = create(CardTable, { width: 280, height: 170, cardWidth: 70, texts: { hint: 'Плъзни карта нагоре' } });
        return [{ caption: 'маса за взятка', part: fixed(table, 280, 170, 0.5, 0.5) }];
    }),
    component('TrickHistory', ({ create, gold }) => {
        const make = gold ? gold.create : create;
        const history = make(TrickHistory, {
            assets: gold?.cards ?? {},
            texts: { title: 'Моите взятки', empty: 'Няма взятки', total: 'Общо', points: 'т.' },
        });
        history.commands.emit('add', { cards: [{ rank: 'A', suit: 'H' }, { rank: '10', suit: 'H' }], points: 21 });
        history.commands.emit('open');
        return [{ caption: 'Сантасе · спечелена взятка', part: history }];
    }),
    component('TrickArea', ({ create, gold }) => {
        const make = gold ? gold.create : create;
        const trick = make(TrickArea, { cardWidth: 58, assets: gold?.cards ?? {} });
        const cards: [string, CardData][] = [['south', { rank: 'A', suit: 'H' }], ['east', { rank: '10', suit: 'H' }], ['north', { rank: 'K', suit: 'H' }], ['west', { rank: '7', suit: 'S' }]];
        for (const [slot, card] of cards) trick.commands.emit('place', { slot, card });
        return [{ caption: 'взятка · 4 места', part: fixed(trick, 260, 230, 0.5, 0.5) }];
    }),
    component('CommunityCards', ({ create, gold }) => {
        const make = gold ? gold.create : create;
        const board = make(CommunityCards, { cardWidth: 52, assets: gold?.cards ?? {} });
        board.commands.emit('setCards', [{ rank: 'A', suit: 'S' }, { rank: '8', suit: 'D' }, { rank: '3', suit: 'C' }]);
        return [{ caption: 'флоп · 5 места', part: fixed(board, 320, 100, 0.5, 0.5) }];
    }),
    component('Talon', ({ create, gold }) => {
        const make = gold ? gold.create : create;
        const talon = make(Talon, { cardWidth: 60, assets: gold?.cards ?? {} });
        talon.commands.emit('setCards', { stock: deckCards('9-A').slice(0, 10), trump: { rank: 'J', suit: 'D' } });
        return [{ caption: 'тесте + коз', part: fixed(talon, 160, 140, 0.4, 0.5) }];
    }),
    component('PlayerSeat', ({ create, gold }) => [
        { caption: 'обикновен', part: row([create(PlayerSeat, { texts: { name: 'Иван', status: 'Пас' }, cardCount: 8, score: 42, online: true }), create(PlayerSeat, { texts: { name: 'Мария' }, cardCount: 5 })], 24) },
        ...(gold ? [{ caption: 'златен скин', part: gold.create(PlayerSeat, { texts: { name: 'Партньор' }, image: gold.skin.avatar('partner'), assets: { namePlate: gold.skin.namePlate(), glow: gold.skin.glow } }) }] : []),
    ]),
    component('PlayerScore', ({ create, gold }) => {
        const make = gold ? gold.create : create;
        const player = (side: 'left' | 'right', who: 'player' | 'left', name: string, score: string, color: number) => make(PlayerScore, { side, image: gold?.skin.avatar(who) ?? null, texts: { name, score }, color });
        const [you, other] = [player('left', 'player', 'ТИ', '46', 0xd9534f), player('right', 'left', 'ГЕОРГИ', '58', 0x4a90d9)];
        you.commands.emit('setActive', true);
        return [{ caption: 'двамата играчи с резултатите си', part: row([you, other], 8) }];
    }),
    component('Portrait', ({ create, gold }) => {
        const make = gold ? gold.create : create;
        const portrait = make(Portrait, { size: 84, image: gold?.skin.avatar('left') ?? null, texts: { name: 'Ляв играч' }, ...(gold ? { assets: { label: gold.skin.namePlate() } } : {}) });
        portrait.commands.emit('setMark', 'Р');
        return [{ caption: 'портрет с табела и знак „раздава“', part: fixed(portrait, 160, 150, 0.5, 0.4) }];
    }),
    component('TeamScore', ({ create, gold }) => {
        const plain = create(TeamScore, { texts: { detail: 'Купа · контра' } });
        plain.commands.emit('setScore', { left: 72, right: 58 });
        const samples: Sample[] = [{ caption: 'на един ред', part: plain }];
        const make = gold ? gold.create : create;
        const stacked = (open: boolean) => {
            const score = make(TeamScore, { width: 100, height: 44, layout: 'stacked', expandable: true, texts: { rounds: '{left} : {right}' }, ...(gold ? { assets: { background: gold.skin.scorePlate() } } : {}) });
            score.commands.emit('setScore', { left: 2, right: 0 });
            for (const round of [{ left: 26, right: 0 }, { left: 0, right: 42 }, { left: 46, right: 16 }]) score.commands.emit('addRound', round);
            score.commands.emit('setCurrent', { left: 9, right: 4 });
            score.commands.emit('setExpanded', open);
            return score;
        };
        samples.push({ caption: 'затворена: игри, под тях раздаването', part: fixed(stacked(false), 120, 70, 0.08, 0.05) });
        samples.push({ caption: 'отворена: врътките и точките на текущата игра', part: fixed(stacked(true), 120, 140, 0.08, 0.03) });
        return samples;
    }),
    component('ScoreBoard', ({ create }) => {
        const board = create(ScoreBoard, { players: ['Мартин', 'Иван', 'Мария', 'Георги'], texts: { title: 'Белот – точки' }, width: 320 });
        board.commands.emit('addRound', [12, 4, 0, 26]);
        board.commands.emit('addRound', [30, 0, 8, 2]);
        return [{ caption: 'две раздавания', part: board }];
    }),
    component('ChipStack', ({ create }) => [{ caption: '1000', part: create(ChipStack, { amount: 1000 }) }]),
    component('Stepper', ({ create }) => [{ caption: 'залог', part: create(Stepper, { min: 0, max: 1000, step: 25, value: 100, valueWidth: 110 }) }]),
    component('ActionBar', ({ create, gold }) => [
        { caption: 'обикновен', part: create(ActionBar, { actions: [{ id: 'hit', label: 'Още', icon: 'plus' }, { id: 'stand', label: 'Стоп', variant: 'secondary' }, { id: 'double', label: 'Удвои', variant: 'secondary' }] }) },
        ...(gold
            ? [{ caption: 'златен скин', part: gold.create(ActionBar, { font: 'serif', actions: [{ id: 'pass', label: 'ПАС', assets: gold.skin.button('dark') }, { id: 'clubs', label: '♣', assets: gold.skin.button('dark') }, { id: 'all', label: 'ВСИЧКО КОЗ', assets: gold.skin.button('gold') }] }) }]
            : []),
    ]),
    component('Banner', ({ create, gold }) => {
        const plain = create(Banner, {});
        plain.commands.emit('show', { title: 'Печелиш!', subtitle: '+150', tone: 'success' });
        const samples: Sample[] = [{ caption: 'обикновен', part: fixed(plain, 320, 92, 0.5, 0.5) }];
        if (gold) {
            const golden = gold.create(Banner, gold.skin.banner());
            golden.commands.emit('show', { title: 'Коз ♥', subtitle: 'Игра Иван' });
            samples.push({ caption: 'златен скин', part: fixed(golden, 320, 92, 0.5, 0.5) });
        }
        return samples;
    }),
    component('Picture', ({ create, gold }) => [{ caption: gold ? 'картинка от пакета' : 'без картинка', part: create(Picture, { image: gold ? 'gold/avatarPlayer' : null, width: 120 }) }]),
    component('RadioGroup', ({ create }) => [
        { caption: 'вертикално', part: create(RadioGroup, { value: 'normal', options: [{ value: 'easy', label: 'Лесно' }, { value: 'normal', label: 'Нормално' }, { value: 'hard', label: 'Трудно' }] }) },
    ]),
    component('Modal', ({ create }) => {
        const modal = create(Modal, { texts: { title: 'Нова игра?', message: 'Текущата игра ще се загуби.' }, width: 280, buttons: [{ label: 'Не', value: 'no', secondary: true }, { label: 'Да', value: 'yes' }] });
        modal.commands.emit('setScreen', { width: 320, height: 260 });
        return [{ caption: 'диалог', part: fixed(modal, 320, 260) }];
    }, 340),
    component('Toaster', ({ create }) => {
        const toaster = create(Toaster, { maxWidth: 300 });
        toaster.commands.emit('setScreen', { width: 320, height: 120 });
        toaster.commands.emit('show', { message: 'Запазено', type: 'success', duration: 0 });
        toaster.commands.emit('show', { message: 'Няма връзка', type: 'error', duration: 0 });
        return [{ caption: 'съобщения', part: fixed(toaster, 320, 120) }];
    }, 340),
    component('VirtualKeyboard', ({ create }) => {
        const keyboard = create(VirtualKeyboard, {});
        keyboard.commands.emit('setScreen', { width: 360, height: 280 });
        keyboard.commands.emit('open', { charset: 'all' });
        return [{ caption: 'клавиатура в приложението', part: fixed(keyboard, 360, 280) }];
    }, 380),
    component('ChatPanel', ({ create }) => {
        const chat = create(ChatPanel, { me: 'Мартин', width: 320, height: 300 });
        chat.commands.emit('addSystem', 'Иван влезе в стаята');
        chat.commands.emit('addMessage', { from: 'Иван', text: 'Здрасти! Готов ли си?' });
        chat.commands.emit('addMessage', { from: 'Мартин', text: 'Да, раздавай.' });
        return [{ caption: 'чат', part: fixed(chat, 320, 300) }];
    }, 340),
    component('AssociationGrid', ({ create }) => {
        const cards = Object.fromEntries(ASSOCIATION_CARDS.map((c) => [c, `associations/${associationCardRole(c)}`]));
        const choosing = create(AssociationGrid, { cardWidth: 96, cards: ASSOCIATION_CARDS.slice(0, 6), assets: { cards } });
        choosing.commands.emit('setPick', [ASSOCIATION_CARDS[1], ASSOCIATION_CARDS[3]]);
        const revealed = create(AssociationGrid, { cardWidth: 96, cards: ASSOCIATION_CARDS.slice(6, 12), assets: { cards } });
        revealed.commands.emit('setReveal', { target: [ASSOCIATION_CARDS[7], ASSOCIATION_CARDS[10]], notes: { [ASSOCIATION_CARDS[7]]: '1: Ива, Бо', [ASSOCIATION_CARDS[8]]: '2: Ива', [ASSOCIATION_CARDS[10]]: '2: Бо' } });
        return [
            { caption: 'избор: 1 и 2', part: choosing },
            { caption: 'разкриване', part: revealed },
        ];
    }, 320),
    component('PictureHand', ({ create }) => {
        const assets = runeAssets();
        const five = create(PictureHand, { maxWidth: 320, cardWidth: 64, assets });
        five.commands.emit('setCards', runeCards(5));
        five.commands.emit('setPlayable', [runeCards(5)[1].id, runeCards(5)[3].id]);
        const twelve = create(PictureHand, { maxWidth: 320, cardWidth: 64, assets });
        twelve.commands.emit('setCards', runeCards(12, 3));
        twelve.commands.emit('setPlayable', null);
        const locked = create(PictureHand, { maxWidth: 320, cardWidth: 64, disabled: true, assets });
        locked.commands.emit('setCards', runeCards(4, 9));
        return [
            { caption: '5 карти · разрешените с контур и повдигнати', part: five },
            { caption: '12 карти · превърта се настрани (лентата отдолу)', part: twelve },
            { caption: 'заключена (ход на бот / отворен диалог)', part: locked },
        ];
    }, 340),
    component('PicturePile', ({ create }) => {
        const assets = runeAssets();
        const open = create(PicturePile, { faceUp: true, cardWidth: 90, texts: { label: 'Открита' }, assets });
        open.commands.emit('setCards', runeCards(3, 2));
        const deck = create(PicturePile, { faceUp: false, cardWidth: 90, texts: { label: 'Тесте' }, highlight: 0xf5c15c, assets });
        deck.commands.emit('setCount', 19);
        return [{ caption: 'открита купчина · тесте за теглене (19, с контур „тегли“)', part: row([fixed(open, 104, 164, 0.5, 0.45), fixed(deck, 104, 164, 0.5, 0.45)], 24) }];
    }, 260),
    component('TextFields', ({ create }) => [
        { caption: 'две подсказки', part: create(TextFields, { width: 300, fields: [1, 2].map((n) => ({ label: `${n} · Подсказка за карта ${n}`, placeholder: 'дума или кратка фраза', maxLength: 60 })) }) },
    ]),
    component('Lobby', ({ create }) => {
        const lobby = create(Lobby, { width: 320, height: 360, games: [{ value: 'belot', label: 'Белот' }, { value: 'santase', label: 'Сантасе' }] });
        lobby.commands.emit('setRooms', [
            { code: 'AB12', name: 'Вечерен белот', game: 'belot', players: 3, maxPlayers: 4 },
            { code: 'CD34', name: 'Сантасе до 11', game: 'santase', players: 1, maxPlayers: 2 },
        ]);
        return [{ caption: 'стаи', part: fixed(lobby, 320, 360) }];
    }, 340),
    component('ChessBoard', ({ create }) => {
        const pieces = Object.fromEntries(['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'].map((p) => [p, `chess/piece${p[0].toUpperCase()}${p[1]}`]));
        const picture = create(ChessBoard, { size: 300, inner: { x: 74 / 1254, y: 71 / 1254, size: 1108 / 1254 }, assets: { board: 'chess/chessBoard', pieces } });
        const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
        const start = Array.from({ length: 64 }, (_, sq) => (sq < 8 ? `w${back[sq]}` : sq < 16 ? 'wP' : sq >= 56 ? `b${back[sq - 56]}` : sq >= 48 ? 'bP' : null));
        picture.commands.emit('setPosition', start);
        picture.commands.emit('setSelected', 6);
        picture.commands.emit('setTargets', [21, 23]);
        const drawn = create(ChessBoard, { size: 200 });
        drawn.commands.emit('setPosition', start);
        return [
            { caption: 'дъската от дизайна · избран кон и ходовете му', part: picture },
            { caption: 'без картинки: само полетата (фигурите идват от пакета)', part: drawn },
        ];
    }, 340),
    component('BackgammonBoard', ({ create }) => {
        const start = Array(26).fill(0);
        for (const [p, n] of [[24, 2], [13, 5], [8, 3], [6, 5]]) {
            start[p] = n;
            start[25 - p] = -n;
        }
        const board = create(BackgammonBoard, {
            width: 300,
            height: 430,
            geometry: { left: [43 / 747, 351 / 747], right: [416 / 747, 709 / 747], bar: 384 / 747, top: 30 / 567, bottom: 537 / 567 },
            assets: { board: 'tabla/tablaBoard', checkers: { w: 'tabla/checkerWhite', b: 'tabla/checkerBlack' } },
        });
        board.commands.emit('setPosition', { points: start, bar: { w: 0, b: 0 }, off: { w: 0, b: 0 } });
        board.commands.emit('setSelected', 24);
        board.commands.emit('setReach', [
            { spot: 18, label: '6', open: true },
            { spot: 19, label: '5', open: false },
            { spot: 13, label: '6+5', open: true },
        ]);
        return [{ caption: 'дъската от дизайна · избран пул при 6 и 5: къде може да отиде (злато) и къде не (червено)', part: board }];
    }, 340),
    component('Dice', ({ create }) => {
        const faces = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [n, `tabla/die${n}`]));
        const two = create(Dice, { size: 44, assets: { faces } });
        two.commands.emit('show', { values: [6, 3] });
        const double = create(Dice, { size: 36, assets: { faces } });
        double.commands.emit('show', { values: [5, 5, 5, 5] });
        double.commands.emit('setUsed', [true, true, false, false]);
        return [
            { caption: 'хвърлени 6 и 3', part: fixed(two, 120, 60, 0.5, 0.5) },
            { caption: 'чифт: изиграни два', part: fixed(double, 200, 50, 0.5, 0.5) },
        ];
    }),
    component('TileBoard', ({ create }) => {
        const faces = Object.fromEntries(MAHJONG_SAMPLE_FACES.map((f) => [f, `mahjong/${faceRole(f)}`]));
        const tiles = [
            ...['d1', 'b5', 'c3', 'wE', 'rR', 'f2'].map((face, i) => ({ id: `a${i}`, x: (i % 3) * 2, y: Math.floor(i / 3) * 2, z: 0, face })),
            { id: 'top', x: 1, y: 1, z: 1, face: 'd1' },
        ];
        const board = create(TileBoard, { tileWidth: 46, tileHeight: 62, columns: 6, rows: 4, layers: 2, assets: { tile: 'mahjong/tile', faces } });
        board.commands.emit('setTiles', tiles);
        board.commands.emit('setFree', ['a0', 'a2', 'a3', 'a5', 'top']);
        board.commands.emit('setSelected', 'top');
        const drawn = create(TileBoard, { tileWidth: 40, tileHeight: 54, columns: 4, rows: 2, layers: 1, assets: { faces } });
        drawn.commands.emit('setTiles', [{ id: 'x', x: 0, y: 0, z: 0, face: 'c7' }, { id: 'y', x: 2, y: 0, z: 0, face: 'c7' }]);
        drawn.commands.emit('setHint', ['x', 'y']);
        return [
            { caption: 'плочки на 2 етажа · избрана горната, затворените са по-тъмни', part: board },
            { caption: 'нарисувана плочка (без картинка) · подсказка', part: drawn },
        ];
    }),
    component('BattleshipBoard', ({ create }) => {
        const look = { ocean: 'battleship/ocean', frame: { texture: 'battleship/boardFrame', ...BATTLESHIP_FRAME }, ships: { 2: 'battleship/ship2', 3: 'battleship/ship3', 4: 'battleship/ship4', 5: 'battleship/ship5' }, hit: 'battleship/hit', miss: 'battleship/miss', target: 'battleship/target' };
        const mine = create(BattleshipBoard, { assets: look });
        mine.commands.emit('setShips', [{ size: 5, row: 0, col: 1, horizontal: true }, { size: 3, row: 3, col: 4, horizontal: true }, { size: 4, row: 6, col: 9, horizontal: false, sunk: true }]);
        mine.commands.emit('setShots', [{ cell: 34, hit: true }, { cell: 14, hit: false }, { cell: 69, hit: true }, { cell: 79, hit: true }]);
        const placing = create(BattleshipBoard, { assets: look });
        placing.commands.emit('setShips', [{ size: 5, row: 0, col: 0, horizontal: true }, { size: 4, row: 2, col: 6, horizontal: false }, { size: 2, row: 8, col: 1, horizontal: true }]);
        placing.commands.emit('setSelected', 1);
        placing.commands.emit('setPreview', { ship: { size: 3, row: 5, col: 2, horizontal: true }, valid: true });
        const refused = create(BattleshipBoard, { assets: look });
        refused.commands.emit('setShips', [{ size: 5, row: 0, col: 0, horizontal: true }, { size: 3, row: 4, col: 3, horizontal: true }]);
        refused.commands.emit('setPreview', { ship: { size: 3, row: 1, col: 2, horizontal: true }, valid: false });
        const enemy = create(BattleshipBoard, { assets: look });
        enemy.commands.emit('setShots', [{ cell: 33, hit: true }, { cell: 36, hit: false }, { cell: 77, hit: false }]);
        enemy.commands.emit('setTarget', 54);
        const drawn = create(BattleshipBoard, { cell: 18 });
        drawn.commands.emit('setShips', [{ size: 3, row: 2, col: 2, horizontal: true }]);
        drawn.commands.emit('setShots', [{ cell: 23, hit: true }, { cell: 60, hit: false }]);
        drawn.commands.emit('setTarget', 45);
        return [
            { caption: 'твоят флот · кораби, попадения, пропуски, потопен кораб', part: mine },
            { caption: 'противник · само изстрелите и златният мерник', part: enemy },
            { caption: 'подреждане · избраният кораб в златна рамка, влачен кораб със зелена сянка', part: placing },
            { caption: 'влачен кораб до друг · червена сянка', part: refused },
            { caption: 'нарисувана карта (без картинки)', part: drawn },
        ];
    }),
    component('DrawRow', ({ create, gold }) => {
        const back = gold ? 'gold/cardBack' : undefined;
        const assets = back ? { back } : {};
        return [
            { caption: 'ред за теглене · 5 гърба, активен (върни индекса)', part: create(DrawRow, { count: 5, active: true, assets }) },
            { caption: 'заключен · 3 гърба', part: create(DrawRow, { count: 3, active: false, assets }) },
            { caption: '7 гърба, застъпени (зоната е поне 44 px)', part: create(DrawRow, { count: 7, active: true, assets }) },
        ];
    }),
    component('TextPlate', ({ create, gold }) => [
        { caption: 'име · часовник', part: row([create(TextPlate, { width: 160, texts: { text: 'Георги' }, ...(gold ? { color: gold.skin.cream, assets: { background: gold.skin.namePlate() } } : {}) }), create(TextPlate, { width: 100, texts: { text: '04:32' }, ...(gold ? { color: gold.skin.cream, assets: { background: gold.skin.plate('buttonDark') } } : {}) })]) },
        { caption: 'с картинка', part: create(TextPlate, { width: 230, height: 46, texts: { text: 'ТВОЙ ХОД' }, assets: { icon: 'chess/pieceWN', ...(gold ? { background: gold.skin.plate('buttonDark') } : {}) }, ...(gold ? { color: gold.skin.cream } : {}) }) },
    ]),
    component('PowerMeter', ({ create, gold }) => {
        const look = gold ? { color: gold.skin.cream, assets: { background: gold.skin.namePlate() } } : {};
        return [
            { caption: 'дърпане 64 % (билярд, мини голф)', part: create(PowerMeter, { width: 300, value: 0.64, ...look }) },
            { caption: 'силен удар · 95 %', part: create(PowerMeter, { width: 300, value: 0.95, ...look }) },
            { caption: 'никой не дърпа: подсказката', part: create(PowerMeter, { width: 300, texts: { label: 'СИЛА', idle: 'Дръпни назад и пусни' }, ...look }) },
        ];
    }),
    component('SpinPicker', ({ create }) => [
        { caption: 'фалц: среда (снукър)', part: create(SpinPicker, { size: 72 }) },
        { caption: 'горен ляв фалц · само показва', part: create(SpinPicker, { size: 72, interactive: false, spin: { x: -0.5, y: 0.7 } }) },
    ]),
    component('CapturedTray', ({ create, gold }) => {
        const tray = create(CapturedTray, { width: 200, height: 60, texts: { title: 'Твоите пленени фигури' }, assets: { pieces: { bN: 'chess/pieceBN', bP: 'chess/pieceBP' }, ...(gold ? { background: gold.skin.plate('buttonDark') } : {}) }, ...(gold ? { color: gold.skin.cream } : {}) });
        tray.commands.emit('setPieces', [{ piece: 'bN', count: 1 }, { piece: 'bP', count: 2 }]);
        return [{ caption: 'пленени фигури', part: tray }];
    }),
    component('ConnectionStatus', ({ create }) => [{ caption: 'тестов сървър', part: create(ConnectionStatus, { kind: 'mock' }) }]),
    component('CellGrid', ({ create }) => {
        const sudoku = create(CellGrid, { rows: 9, cols: 9, cell: 30, block: 3 });
        const digits = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
        sudoku.commands.emit('setCells', [...digits].map((d, i) => (d === '.' ? (i === 2 ? { notes: [1, 2, 4] } : {}) : { text: d, color: i === 4 ? 0x1d6b45 : 0x2b1a0a })));
        sudoku.commands.emit('setSelected', 4);
        sudoku.commands.emit('setHighlight', [0, 1, 2, 3, 5, 6, 7, 8, 13, 22, 31, 40]);
        const mines = create(CellGrid, { rows: 5, cols: 6, cell: 30, assets: { background: 0xe9dcb6 } });
        mines.commands.emit('setCells', Array.from({ length: 30 }, (_, i) => (i < 12 ? { raised: true, icon: i === 3 ? 'flag' as const : null } : i === 20 ? { icon: 'mine' as const, fill: 0xd9534f } : i % 5 === 0 ? { text: String(1 + (i % 3)), color: [0x1f5fbf, 0x2e7d32, 0xc62828][i % 3] } : {})));
        const sudokuArt = create(CellGrid, { rows: 9, cols: 9, cell: 30, block: 3, padding: 12, frame: { edge: 16, border: 9 }, assets: { frameImage: art('sudokuBoard') } });
        sudokuArt.commands.emit('setCells', [...digits].map((d) => (d === '.' ? {} : { text: d })));
        sudokuArt.commands.emit('setSelected', 4);
        const minesArt = create(CellGrid, {
            rows: 5,
            cols: 6,
            cell: 30,
            padding: 12,
            lines: false,
            frame: { edge: 28, border: 12 },
            assets: { frameImage: art('minesTray'), raisedImage: art('minesTile'), openImage: art('minesTileOpen'), flagImage: art('minesFlag'), mineImage: art('minesMine') },
        });
        minesArt.commands.emit('setCells', Array.from({ length: 30 }, (_, i) => (i < 12 ? { raised: true, icon: i === 3 ? 'flag' as const : null } : i === 20 ? { icon: 'mine' as const } : i % 5 === 0 ? { text: String(1 + (i % 3)), color: [0x1f5fbf, 0x2e7d32, 0xc62828][i % 3] } : {})));
        const killer = create(CellGrid, { rows: 3, cols: 3, cell: 44, block: 0, textScale: 0.6 });
        killer.commands.emit('setCages', [
            { cells: [0, 1, 3], label: '15' },
            { cells: [2, 5], label: '9' },
            { cells: [4, 7, 8], label: '13' },
            { cells: [6], label: '8' },
        ]);
        killer.commands.emit('setCells', [{}, { text: '7' }, {}, { notes: [1, 3] }, {}, {}, { text: '8' }, {}, {}]);
        const kakuro = create(CellGrid, { rows: 3, cols: 3, cell: 44, block: 0, textScale: 0.6 });
        kakuro.commands.emit('setCells', [
            { clue: { across: null, down: null } },
            { clue: { across: null, down: 4 } },
            { clue: { across: null, down: 16 } },
            { clue: { across: 10, down: null } },
            { text: '3' },
            { notes: [7, 9] },
            { clue: { across: 11, down: null } },
            {},
            {},
        ]);
        return [
            { caption: 'судоку · квадрати 3 × 3, избрано поле, осветени ред / колона, бележки', part: sudoku },
            { caption: 'полета-подсказки (какуро) · сбор надясно и надолу', part: kakuro },
            { caption: 'групи (убийствено судоку) · пунктир и сбор в ъгъла', part: killer },
            { caption: 'миночистач · затворени полета, знаме, числа, мина', part: mines },
            { caption: 'с картините от GPT · судоку', part: sudokuArt },
            { caption: 'с картините от GPT · миночистач', part: minesArt },
        ];
    }),
    component('PhysicsField', ({ create }) => {
        const field = create(PhysicsField, { width: 300, height: 220 });
        field.commands.emit('setAreas', [{ points: [{ x: 16, y: 150 }, { x: 284, y: 150 }, { x: 284, y: 206 }, { x: 16, y: 206 }], color: 0x1d4a33, edge: 0xc9a24b }]);
        field.commands.emit('setBodies', [
            ...[1, 9, 8, 14].map((n, i) => ({ id: n, shape: { type: 'circle' as const, radius: 13 }, x: 60 + i * 34, y: 60, color: [0xd9a43a, 0xd9a43a, 0x1a1a1a, 0x3f8a52][i], striped: n > 8, label: String(n), layer: 2 })),
            { id: 20, shape: { type: 'box' as const, width: 70, height: 26 }, x: 220, y: 130, angle: -0.2, color: 0x8a5a2b },
            { id: 21, shape: { type: 'capsule' as const, length: 120, radius: 5 }, x: 150, y: 110, angle: 0.15, color: 0xc9a24b },
            ...Array.from({ length: 5 }, (_, i) => ({ id: 30 + i, shape: { type: 'circle' as const, radius: 4 }, x: 50 + i * 50, y: 175, color: 0xe2b85a })),
        ]);
        field.commands.emit('setGuides', [{ points: [{ x: 60, y: 60 }, { x: 200, y: 30 }], color: 0xfff4d6, dashed: true }]);
        return [{ caption: 'топки с номера и ивици, блок, релса, пирони, пунктир за прицел (без картини – нарисувани)', part: field }];
    }),
    component('SlidingBoard', ({ create }) => {
        const board = create(SlidingBoard, { size: 4, tile: 60 });
        board.commands.emit('setTiles', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 12, 13, 14, 11, 15]);
        const pictured = create(SlidingBoard, { size: 4, tile: 56, inset: { left: 0.084, top: 0.084, right: 0.084, bottom: 0.084 }, assets: { trayImage: art('fifteenTray'), tileImage: art('fifteenTile'), homeImage: art('fifteenTileHome') } });
        pictured.commands.emit('setTiles', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 12, 13, 14, 11, 15]);
        return [
            { caption: 'пъзел 15 · по-светли са плочките на място', part: board },
            { caption: 'с картините от GPT', part: pictured },
        ];
    }),
    component('GemBoard', ({ create }) => {
        const board = create(GemBoard, { rows: 4, cols: 6, cell: 44 });
        board.commands.emit('setGems', Array.from({ length: 24 }, (_, i) => ({ id: i + 1, kind: (i * 7 + Math.floor(i / 6)) % 6 })));
        board.commands.emit('setHint', [7, 8]);
        const gems = ['jewelRuby', 'jewelEmerald', 'jewelSapphire', 'jewelTopaz', 'jewelAmethyst', 'jewelStar'].map(art);
        const pictured = create(GemBoard, { rows: 8, cols: 8, cell: 34, inset: { left: 0.0848, top: 0.088, right: 0.0932, bottom: 0.0901 }, assets: { trayImage: art('jewelsTray'), gemImages: gems, selectedImage: art('jewelsSelected') } });
        pictured.commands.emit('setGems', Array.from({ length: 64 }, (_, i) => ({ id: i + 1, kind: (i * 7 + Math.floor(i / 8)) % 6 })));
        return [
            { caption: 'шестте камъка: рубин, изумруд, сапфир, топаз, аметист, звезда · подсказка', part: fixed(board, board.layoutWidth, board.layoutHeight) },
            { caption: 'с картините от GPT', part: fixed(pictured, pictured.layoutWidth, pictured.layoutHeight) },
        ];
    }),
    component('MergeGrid', ({ create }) => {
        const tiles = [1, 1, 2, 3, 0, 4, 5, 2, 6, 0, 7, 8, 9, 10, 11, 1].flatMap((level, place) => (level ? [{ id: place + 1, level, place }] : []));
        const board = create(MergeGrid, { size: 4, tile: 52 });
        board.commands.emit('setTiles', tiles);
        const pieces = Array.from({ length: 11 }, (_, i) => art(`mergeItem${i + 1}`));
        const pictured = create(MergeGrid, { size: 4, tile: 60, inset: { left: 0.06, top: 0.06, right: 0.06, bottom: 0.06 }, assets: { trayImage: art('slideMergeTray'), cellImage: art('slideMergeCell'), pieces } });
        pictured.commands.emit('setTiles', tiles);
        return [
            { caption: 'нарисувани: нивото на всяко парче · плъзгане с пръст или стрелки', part: fixed(board, board.layoutWidth, board.layoutHeight) },
            { caption: 'с картините: съкровищата на Сливане', part: fixed(pictured, pictured.layoutWidth, pictured.layoutHeight) },
        ];
    }),
    component('LevelChain', ({ create }) => {
        const chain = create(LevelChain, { width: 300 });
        chain.commands.emit('setReached', 6);
        chain.commands.emit('setGoal', 10);
        const pieces = Array.from({ length: 11 }, (_, i) => art(`mergeItem${i + 1}`));
        const pictured = create(LevelChain, { width: 300, assets: { pieces } });
        pictured.commands.emit('setReached', 8);
        pictured.commands.emit('setGoal', 11);
        return [
            { caption: 'стигнато ниво 6, цел 10 (златният кръг)', part: chain },
            { caption: 'с картините: стигнат сапфир, цел диамантено кълбо', part: pictured },
        ];
    }),
    component('PairGrid', ({ create }) => {
        const faces = Array.from({ length: 8 }, (_, i) => art(`pairsAnimal${i + 1}`));
        const drawn = create(PairGrid, { cols: 3, rows: 2, card: 70 });
        drawn.commands.emit('open', { index: 1, face: 2 });
        const pictured = create(PairGrid, { cols: 4, rows: 2, card: 72, assets: { backImage: art('pairsBack'), frontImage: art('pairsFront'), faces } });
        for (const [index, face] of [[0, 7], [3, 7], [5, 2]]) pictured.commands.emit('open', { index, face });
        pictured.commands.emit('match', [0, 3]);
        return [
            { caption: 'нарисувани: гръб със звезда, една обърната', part: fixed(drawn, drawn.layoutWidth, drawn.layoutHeight) },
            { caption: 'с картините: намерена двойка (свети) и още една обърната', part: fixed(pictured, pictured.layoutWidth, pictured.layoutHeight) },
        ];
    }),
    component('ShapeSorter', ({ create }) => {
        const slots = [{ id: 1, kind: 'circle', x: 0.2, y: 0.5 }, { id: 2, kind: 'star', x: 0.5, y: 0.5 }, { id: 3, kind: 'heart', x: 0.8, y: 0.5 }];
        const pieces = [{ id: 1, kind: 'heart' }, { id: 2, kind: 'circle' }, { id: 3, kind: 'star' }];
        const drawn = create(ShapeSorter, { width: 300, boardHeight: 150, trayHeight: 100, piece: 64 });
        drawn.commands.emit('setRound', { slots, pieces, hint: true });
        const kinds = Object.fromEntries(KID_SHAPES.map((k) => [k, { color: 0xffffff, image: art(`shapes${k[0].toUpperCase()}${k.slice(1)}`) }]));
        const pictured = create(ShapeSorter, { width: 300, boardHeight: 150, trayHeight: 100, piece: 64, assets: { kinds, boardImage: art('shapesBoard') } });
        pictured.commands.emit('setRound', { slots, pieces, hint: false });
        return [
            { caption: 'нарисувани · дупките в цвета на формата (малки)', part: fixed(drawn, drawn.layoutWidth, drawn.layoutHeight) },
            { caption: 'с картините · тъмни дупки; влачи форма с пръст', part: fixed(pictured, pictured.layoutWidth, pictured.layoutHeight) },
        ];
    }),
    component('BalloonSky', ({ create }) => {
        const kinds = Object.fromEntries(KID_BALLOONS.map((c) => [c, { color: 0xffffff, image: art(`balloons${c[0].toUpperCase()}${c.slice(1)}`) }]));
        const sky = create(BalloonSky, { width: 300, height: 340, assets: { kinds, skyImage: art('balloonsSky') } });
        sky.commands.emit('setGoal', { kind: 'blue', text: '3 / 8' });
        // standing still in the sample (speed 0), at different heights
        KID_BALLOONS.forEach((kind, i) => sky.commands.emit('spawn', { id: i + 1, kind, label: i % 2 ? String(i) : undefined, x: 0.15 + i * 0.14, y: 0.35 + (i % 3) * 0.2, speed: 0 }));
        return [{ caption: 'балоните летят нагоре · горе вляво какво да се пука и колко са', part: fixed(sky, sky.layoutWidth, sky.layoutHeight) }];
    }),
    component('LetterPicker', ({ create }) => {
        const keys = create(LetterPicker, {});
        keys.commands.emit('setStates', { А: 'hit', Е: 'hit', Щ: 'miss', Ю: 'miss', Р: 'miss' });
        const pictured = create(LetterPicker, { assets: { keyImage: art('hangmanKey'), hitImage: art('hangmanKeyHit'), missImage: art('hangmanKeyMiss') } });
        pictured.commands.emit('setStates', { А: 'hit', Е: 'hit', Щ: 'miss', Ю: 'miss', Р: 'miss' });
        return [
            { caption: 'буквите · злато = в думата, тъмно = няма я', part: keys },
            { caption: 'с картините от GPT', part: pictured },
        ];
    }),
    component('Gallows', ({ create }) => {
        const parts = [2, 5].map((stage) => {
            const g = create(Gallows, { width: 150, height: 150 });
            g.commands.emit('setStage', stage);
            return g;
        });
        const lost = create(Gallows, { width: 150, height: 150 });
        lost.commands.emit('setStage', 7);
        lost.commands.emit('setOutcome', 'lost');
        const won = create(Gallows, { width: 150, height: 150 });
        won.commands.emit('setOutcome', 'won');
        // only two of the nine scenes are loaded for the samples: 3 wrong letters and the freed figure
        const stages = [0, 1, 2, 3].map((n) => art(`hangmanStage${n}`));
        const painted = create(Gallows, { width: 150, height: 150, assets: { stageImages: stages, wonImage: art('hangmanWon') } });
        painted.commands.emit('setStage', 3);
        const freed = create(Gallows, { width: 150, height: 150, assets: { stageImages: stages, wonImage: art('hangmanWon') } });
        freed.commands.emit('setOutcome', 'won');
        return [
            { caption: '2 и 5 грешки', part: row(parts) },
            { caption: 'загубена · спасена', part: row([lost, won]) },
            { caption: 'с картините от GPT · 3 грешки · спасена', part: row([painted, freed]) },
        ];
    }),
    component('StoneBoard', ({ create }) => {
        const go = create(StoneBoard, { size: 9, cell: 26, padding: 16, stars: [20, 24, 40, 56, 60] });
        go.commands.emit('setStones', Array.from({ length: 81 }, (_, i) => ([30, 31, 40, 49].includes(i) ? 1 : [32, 41, 50, 39].includes(i) ? 2 : 0)) as (0 | 1 | 2)[]);
        go.commands.emit('setLast', 50);
        const reversi = create(StoneBoard, { size: 8, cell: 30, mode: 'cells', padding: 10, assets: { board: 0x1d6b45, boardEdge: 0xc9a24b, line: 0x0b2416, hint: 0x0b2416 } });
        reversi.commands.emit('setStones', Array.from({ length: 64 }, (_, i) => (i === 27 || i === 36 ? 2 : i === 28 || i === 35 ? 1 : 0)) as (0 | 1 | 2)[]);
        reversi.commands.emit('setHints', [19, 26, 37, 44]);
        const goArt = create(StoneBoard, { size: 9, cell: 26, padding: 16, stars: [20, 24, 40, 56, 60], assets: { boardImage: art('goBoard'), blackImage: art('goStoneBlack'), whiteImage: art('goStoneWhite') } });
        goArt.commands.emit('setStones', Array.from({ length: 81 }, (_, i) => ([30, 31, 40, 49].includes(i) ? 1 : [32, 41, 50, 39].includes(i) ? 2 : 0)) as (0 | 1 | 2)[]);
        goArt.commands.emit('setLast', 50);
        const reversiArt = create(StoneBoard, {
            size: 8,
            cell: 30,
            mode: 'cells',
            padding: 0,
            inset: { left: 0.0475, top: 0.0475, right: 0.0486, bottom: 0.0486 },
            assets: { line: 0x9c8344, hint: 0xf0c96e, boardImage: art('reversiBoard'), blackImage: art('reversiDiscBlack'), whiteImage: art('reversiDiscWhite'), flipImage: art('reversiDiscFlip') },
        });
        reversiArt.commands.emit('setStones', Array.from({ length: 64 }, (_, i) => (i === 27 || i === 36 ? 2 : i === 28 || i === 35 ? 1 : 0)) as (0 | 1 | 2)[]);
        reversiArt.commands.emit('setHints', [19, 26, 37, 44]);
        return [
            { caption: 'го · камъни на пресичанията, точки за звездите, последният ход', part: go },
            { caption: 'реверси · пулове в квадратите, точки за възможните ходове', part: reversi },
            { caption: 'с картините от GPT · го', part: goArt },
            { caption: 'с картините от GPT · реверси', part: reversiArt },
        ];
    }),
    component('DropBoard', ({ create }) => {
        const discs = Array.from({ length: 42 }, (_, i) => ([38, 37, 31, 24].includes(i) ? 1 : [39, 30, 36, 32].includes(i) ? 2 : 0));
        const plain = create(DropBoard, { cell: 34, padding: 8 });
        plain.commands.emit('setDiscs', discs);
        const won = create(DropBoard, { cell: 34, padding: 8, assets: { discImages: [art('connectFourGold'), art('connectFourRed')] } });
        const line = [35, 36, 37, 38];
        won.commands.emit('setDiscs', discs.map((d, i) => (line.includes(i) ? 1 : d)));
        won.commands.emit('setLine', line);
        return [
            { caption: 'четири в редица · пулове, нарисувани от кода', part: plain },
            { caption: 'с картините на пуловете · печеливша четворка', part: won },
        ];
    }),
    component('DominoLine', ({ create }) => {
        const chain = ['04', '42', '22', '26', '60', '05', '53', '33', '32', '21', '11', '16'].map((s, i) => ({ id: `t${i}`, left: Number(s[0]), right: Number(s[1]) }));
        const plain = create(DominoLine, { width: 340, rows: 3, tile: 38 });
        plain.commands.emit('setLine', chain);
        plain.commands.emit('setLast', 't11');
        const ends = create(DominoLine, { width: 340, rows: 3, tile: 38, assets: { faceImage: art('dominoesTile') } });
        ends.commands.emit('setLine', chain.slice(0, 6));
        ends.commands.emit('setEnds', ['left', 'right']);
        return [
            { caption: 'редицата като змия · чифтовете напряко · последната плочка', part: plain },
            { caption: 'с лицето на плочката · двата края светят за избор', part: ends },
        ];
    }),
    component('DominoHand', ({ create }) => {
        const tiles = ['01', '23', '35', '44', '56', '66', '12'].map((s) => ({ id: s, a: Number(s[0]), b: Number(s[1]) }));
        const hand = create(DominoHand, { maxWidth: 340, tile: 64 });
        hand.commands.emit('setTiles', tiles);
        hand.commands.emit('setPlayable', ['35', '56', '66']);
        const chosen = create(DominoHand, { maxWidth: 340, tile: 64, assets: { faceImage: art('dominoesTile') } });
        chosen.commands.emit('setTiles', tiles);
        chosen.commands.emit('setSelected', '35');
        return [
            { caption: 'ръката · ходовете повдигнати, другите избледнели', part: hand },
            { caption: 'с лицето на плочката · избраната стои по-високо', part: chosen },
        ];
    }),
    component('PegBoard', ({ create }) => {
        // a hexagon of 19 holes (rows of 3, 4, 5, 4, 3), neighbours 1 apart
        const rows = [3, 4, 5, 4, 3];
        const holes = rows.flatMap((n, r) => Array.from({ length: n }, (_, i) => ({ x: i - (n - 1) / 2, y: (r * Math.sqrt(3)) / 2 })));
        const corners = [0, 2, 11, 18, 16, 7].map((i) => holes[i]);
        const outline = [corners.map((p) => ({ x: p.x * 1.25, y: (p.y - Math.sqrt(3)) * 1.25 + Math.sqrt(3) }))];
        const marbles = holes.map((_, i) => ([0, 1, 3].includes(i) ? 2 : [15, 17, 18, 12].includes(i) ? 1 : 0));
        const board = create(PegBoard, { holes, unit: 40, padding: 34, outline, zones: [{ holes: [15, 16, 17, 18], color: 0xe0b046 }] });
        board.commands.emit('setMarbles', marbles);
        board.commands.emit('setSelected', 12);
        board.commands.emit('setTargets', [7, 8, 13]);
        board.commands.emit('setTrace', [17, 13, 8]);
        return [{ caption: 'дупки и топчета · избрано топче, местата му, следата на последния ход', part: board }];
    }),
    component('PointBoard', ({ create }) => {
        const board = create(PointBoard, {
            columns: 9,
            rows: 10,
            cell: 32,
            padding: 20,
            river: 4,
            palaces: [
                { col: 3, row: 0, cols: 2, rows: 2 },
                { col: 3, row: 7, cols: 2, rows: 2 },
            ],
            marks: [19, 25, 27, 29, 31, 33, 35, 55, 57, 59, 61, 63, 64, 70],
            texts: { river: ['楚 河', '漢 界'] },
        });
        board.commands.emit('setPieces', [
            { id: 'a', at: 4, side: 2, label: '將' },
            { id: 'b', at: 31, side: 2, label: '卒' },
            { id: 'c', at: 85, side: 1, label: '帥' },
            { id: 'd', at: 67, side: 1, label: '炮' },
            { id: 'e', at: 81, side: 1, label: '俥' },
        ]);
        board.commands.emit('setSelected', 81);
        board.commands.emit('setTargets', [72, 63, 54, 82, 83]);
        board.commands.emit('setLast', { from: 64, to: 67 });
        board.commands.emit('setCheck', 4);
        const shogi = create(PointBoard, { mode: 'cells', columns: 9, rows: 9, cell: 30, padding: 8, shape: 'pentagon', stars: [[3, 3], [6, 3], [3, 6], [6, 6]], assets: { board: 0xe2c17a, face: 0xf3dca0, sides: [0x1b1b1b, 0x1b1b1b] } });
        shogi.commands.emit('setPieces', [
            { id: 'k', at: 76, side: 1, label: '王' },
            { id: 'g', at: 4, side: 2, label: '玉', flip: true },
            { id: 'p', at: 58, side: 1, label: '歩' },
            { id: 't', at: 22, side: 1, label: 'と', accent: true },
            { id: 'r', at: 10, side: 2, label: '飛', flip: true },
        ]);
        shogi.commands.emit('setSelected', 58);
        shogi.commands.emit('setTargets', [49]);
        return [
            { caption: 'точки, река, дворци · избрана фигура и ходовете ѝ, последният ход, шах', part: board },
            { caption: 'в клетки, петоъгълни фигури · обърнатите са на другия, червеният знак е повишена фигура', part: shogi },
        ];
    }),
    component('TrackBoard', ({ create }) => {
        const colors = [0x8b5a2b, 0x7ec8e3, 0xd36ba6, 0xe8873a, 0xd0403a, 0xe8c840, 0x3f9b5a, 0x2b4c9b];
        const spaces = Array.from({ length: 24 }, (_, i) => (i % 6 === 0 ? { label: ['СТАРТ', 'ПОЧИВКА', 'ПАНАИР', 'МИТНИЦА'][i / 6], sub: '', color: null } : { label: `Град ${i}`, sub: String(60 + i * 14), color: colors[Math.floor(i / 3) % 8] }));
        const board = create(TrackBoard, { perSide: 7, cell: 46, spaces });
        board.commands.emit('setOwners', spaces.map((_, i) => (i === 1 || i === 3 ? 1 : i === 20 ? 2 : 0)));
        board.commands.emit('setHouses', spaces.map((_, i) => (i === 1 ? 2 : i === 3 ? 1 : 0)));
        board.commands.emit('setTokens', [4, 15]);
        board.commands.emit('setHighlight', 4);
        return [{ caption: 'пътят от полета · рамка на собственика, къщи върху лентата, два пула, светнало поле', part: board }];
    }),
    component('LetterGrid', ({ create }) => {
        const premiums = Array.from({ length: 49 }, (_, i) => (i === 24 ? '★' : [0, 6, 42, 48].includes(i) ? '3Д' : [8, 12, 36, 40].includes(i) ? '2Д' : [3, 21, 27, 45].includes(i) ? '3Б' : null));
        const grid = create(LetterGrid, { size: 7, cell: 40, premiums, premiumColors: { '★': 0xc0607a, '3Д': 0xb8262e, '2Д': 0xc0607a, '3Б': 0x2b4c9b } });
        const tiles = Array.from({ length: 49 }, () => null as { letter: string; value: number; pending?: boolean } | null);
        [...'КОТКА'].forEach((letter, i) => (tiles[22 + i] = { letter, value: letter === 'К' ? 2 : 1 }));
        tiles[16] = { letter: 'Н', value: 1, pending: true };
        tiles[30] = { letter: 'С', value: 1, pending: true };
        grid.commands.emit('setTiles', tiles);
        grid.commands.emit('setLast', [22, 23, 24, 25, 26]);
        return [{ caption: 'дъска с бонус полета · изиграна дума и две нови букви (злато)', part: grid }];
    }),
    component('LetterRack', ({ create }) => {
        const rack = create(LetterRack, {});
        rack.commands.emit('setTiles', [...[...'КОТКАЮ'].map((letter) => ({ letter, value: letter === 'Ю' ? 8 : letter === 'К' ? 2 : 1 })), null]);
        rack.commands.emit('setSelected', 2);
        return [{ caption: 'стойката · избрана буква, празно място', part: rack }];
    }),
    component('NonogramBoard', ({ create }) => {
        const board = create(NonogramBoard, { rows: 5, cols: 5, cell: 40, slots: 3, clueCell: 18, block: 0 });
        board.commands.emit('setClues', { rows: [[1, 1], [5], [5], [3], [1]], cols: [[2], [4], [4], [4], [2]] });
        board.commands.emit('setMarks', [2, 1, 2, 1, 2, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 2, 0, 0, 0, 2, 2, 2, 0, 2, 2]);
        board.commands.emit('setDone', { rows: [true, true, false, false, false], cols: [false, false, false, false, false] });
        board.commands.emit('setPreview', [10, 11, 12]);
        return [{ caption: 'числата над колоните и до редовете · запълнени, „X“, изпълнените редове избледняват, плъзгане', part: board }];
    }),
    component('RoomBoard', ({ create }) => {
        const rows = ['#######', '#..@  #', '## #$ #', '#   * #', '#  #  #', '#######'];
        const width = rows[0].length;
        const cells = rows.join('');
        const board = create(RoomBoard, { maxWidth: 300, maxHeight: 260 });
        board.commands.emit('setRoom', { width, height: rows.length, walls: [...cells].map((c) => c === '#'), goals: [...cells].flatMap((c, i) => (c === '.' || c === '*' ? [i] : [])) });
        board.commands.emit('setActors', { player: cells.indexOf('@'), crates: [...cells].flatMap((c, i) => (c === '$' || c === '*' ? [i] : [])) });
        return [{ caption: 'стая · стени, под, цели, сандък и сандък на целта (злато), работникът', part: board }];
    }),
    component('LineBoard', ({ create }) => {
        const board = create(LineBoard, { size: 5, side: 260 });
        board.commands.emit('setDots', [
            { cell: 0, colour: 0 }, { cell: 20, colour: 0 },
            { cell: 1, colour: 1 }, { cell: 21, colour: 1 },
            { cell: 2, colour: 2 }, { cell: 24, colour: 2 },
            { cell: 3, colour: 3 }, { cell: 9, colour: 3 },
        ]);
        board.commands.emit('setLines', [[0, 5, 10, 15, 20], [1, 6, 11, 16, 21], [2, 7, 12], [3, 4, 9]]);
        board.commands.emit('setJoined', [0, 1, 3]);
        return [{ caption: 'точки по двойки, линиите между тях · свързаните двойки са с пръстен, квадратчетата под линията – в цвета ѝ', part: board }];
    }),
    component('TubeRack', ({ create }) => {
        const rack = create(TubeRack, { maxWidth: 300, maxHeight: 200 });
        rack.commands.emit('setTubes', { tubes: [[0, 1, 0, 2], [1, 2, 1], [3, 3, 3, 3], [2, 0], [0], []] });
        rack.commands.emit('setSelected', 1);
        return [{ caption: 'епруветки на рафт · избраната е вдигната, пълната едноцветна е с тапа', part: rack }];
    }),
    component('JigsawTable', ({ create }) => {
        const edges = [[0, 1, -1, 0], [0, 1, 1, -1], [0, 0, -1, -1], [1, -1, 1, 0], [-1, 1, -1, 1], [1, 0, 1, -1], [-1, 1, 0, 0], [1, -1, 0, -1], [-1, 0, 0, 1]];
        const table = create(JigsawTable, { width: 300, boardSize: 180, trayHeight: 110 });
        table.commands.emit('setPuzzle', { picture: null, cols: 3, rows: 3, edges, seed: 7 });
        table.commands.emit('setPlaced', [true, true, false, true, false, false, false, false, false]);
        const pictured = create(JigsawTable, { width: 300, boardSize: 180, trayHeight: 110 });
        pictured.commands.emit('setPuzzle', { picture: art('jigsawPicture1'), cols: 3, rows: 3, edges, seed: 3 });
        pictured.commands.emit('setPlaced', [true, false, false, true, true, false, false, false, false]);
        pictured.commands.emit('setGhost', true);
        return [
            { caption: 'рамка и тава · без картина парчетата са цветни с номера; поставените са в рамката', part: table },
            { caption: 'с картина (засега банер на лобито) и бледата картина в рамката', part: pictured },
        ];
    }),
    component('TangramBoard', ({ create }) => {
        // the classic 4 × 4 square as the figure; three pieces already in it, four waiting below
        const figure = [[0, 0, 4, 0, 2, 2], [0, 4, 0, 0, 2, 2], [4, 4, 2, 4, 4, 2], [4, 0, 4, 2, 3, 1], [3, 3, 1, 3, 2, 2], [3, 1, 4, 2, 3, 3, 2, 2], [3, 3, 1, 3, 0, 4, 2, 4]].map((p) => p.map((v, k) => v + (k % 2 ? 0.5 : 2)));
        const pieces = [figure[0], figure[1], figure[2], [0, 6, 2, 6, 1, 7], [4, 7.5, 2, 7.5, 3, 6.5], [5, 6, 6, 7, 5, 8, 4, 7], [6, 6, 8, 6, 9, 7, 7, 7]];
        const board = create(TangramBoard, { cols: 9, rows: 8, unit: 26 });
        board.commands.emit('setFigure', { polygons: figure, lines: true });
        board.commands.emit('setPieces', pieces);
        return [{ caption: 'фигурата (с бледите линии) и седемте парчета · влачене мести, докосване върти', part: board }];
    }),
    component('IslandBoard', ({ create }) => {
        const board = create(IslandBoard, { size: 5, side: 240 });
        board.commands.emit('setIslands', [{ cell: 0, n: 3 }, { cell: 4, n: 2 }, { cell: 12, n: 2 }, { cell: 20, n: 2 }, { cell: 24, n: 3 }]);
        board.commands.emit('setBridges', [{ a: 0, b: 4, count: 1 }, { a: 0, b: 20, count: 2 }, { a: 20, b: 24, count: 1 }]);
        board.commands.emit('setStates', ['done', 'open', 'open', 'over', 'open']);
        board.commands.emit('setSelected', 24);
        return [{ caption: 'острови с числа и мостове · златен – изпълнен, червен – с повече мостове, светещ – избраният', part: board }];
    }),
    component('BlockWell', ({ create }) => {
        const cols = 7;
        const rows = 10;
        const board = Array(cols * rows).fill(0);
        [[0, 9, 3], [1, 9, 3], [2, 9, 5], [3, 9, 5], [5, 9, 1], [6, 9, 1], [0, 8, 3], [5, 8, 1], [6, 8, 8], [6, 7, 8]].forEach(([x, y, c]) => (board[y * cols + x] = c));
        const well = create(BlockWell, { cols, rows, cell: 22, panel: 80 });
        well.commands.emit('setBoard', board);
        well.commands.emit('setPiece', { cells: [[3, 2], [4, 2], [5, 2], [4, 3]], colour: 4, ghost: [[2, 7], [3, 7], [4, 7], [3, 8]] });
        well.commands.emit('setNext', { cells: [[0, 0], [0, 1], [0, 2], [1, 2]], colour: 7 });
        return [{ caption: 'кладенец · заключени камъчета, падащото парче и призрачно къде ще падне, следващото вдясно', part: well }];
    }),
    component('BlockGrid', ({ create }) => {
        const size = 8;
        const board = Array(size * size).fill(0);
        for (let x = 0; x < size - 1; x++) board[(size - 1) * size + x] = 1 + (x % 5);
        [[0, 6, 3], [1, 6, 3], [5, 6, 6], [6, 5, 6], [6, 6, 6]].forEach(([x, y, c]) => (board[y * size + x] = c));
        const grid = create(BlockGrid, { size, cell: 28, trayHeight: 90 });
        grid.commands.emit('setBoard', board);
        grid.commands.emit('setTray', [{ cells: [[0, 0], [0, 1]], colour: 1 }, { cells: [[0, 0], [1, 0], [0, 1], [1, 1]], colour: 5 }, null]);
        return [{ caption: 'дъска и тава · камъчета, три парчета (едното вече използвано); влачене на дъската', part: grid }];
    }),
    component('BubbleField', ({ create }) => {
        const cols = 9;
        const rows = 8;
        const board = Array(cols * rows).fill(-1);
        for (let r = 0; r < 3; r++) for (let c = 0; c < (r % 2 ? cols - 1 : cols); c++) board[r * cols + c] = (r * 3 + c * 2) % 4;
        const field = create(BubbleField, { cols, rows, unit: 26, cannon: [4.5, 8.2] });
        field.commands.emit('setBoard', { board, parity: 0 });
        field.commands.emit('setLoaded', { current: 2, next: 0 });
        return [{ caption: 'пчелна пита от балончета, линията, оръдието с балончето и следващото', part: field }];
    }),
    component('SnakeField', ({ create }) => {
        const cols = 10;
        const field = create(SnakeField, { cols, rows: 8, cell: 24 });
        field.commands.emit('setState', { snake: [3 * cols + 5, 3 * cols + 4, 3 * cols + 3, 4 * cols + 3, 5 * cols + 3, 5 * cols + 2], dir: 'right', food: 3 * cols + 8, gem: 6 * cols + 7, stones: [cols + 2, 6 * cols + 5] });
        return [{ caption: 'поляна, змията (главата гледа натам, накъдето отива), ябълка, синьо камъче, камъни', part: field }];
    }),
    component('DartBoard', ({ create }) => {
        const board = create(DartBoard, { radius: 110, margin: 20 });
        board.commands.emit('setDarts', [{ x: 0.02, y: -0.6 }, { x: -0.05, y: -0.4 }, { x: 0, y: 0.01 }]);
        return [{ caption: 'мишена · сектори, тройни и двойни пръстени, центрове; три забити стрели (задържан пръст показва мерник)', part: board }];
    }),
    component('PenaltyGoal', ({ create }) => {
        const shoot = create(PenaltyGoal, { width: 300, height: 340, scale: 34, goalLine: 150, spot: { x: 150, y: 290 } });
        const keep = create(PenaltyGoal, { width: 300, height: 340, scale: 34, goalLine: 150, spot: { x: 150, y: 290 } });
        keep.commands.emit('setMode', 'keep');
        keep.commands.emit('reset');
        return [
            { caption: 'дузпа иззад бялата точка · плъзгане от топката към вратата е ударът', part: shoot },
            { caption: 'когато пазиш: изпълнителят засилва, докосване на вратата е скокът', part: keep },
        ];
    }),
    component('ArcheryRange', ({ create }) => {
        const range = create(ArcheryRange, { width: 300, height: 340, centre: { x: 150, y: 160 }, scale: 1.6 });
        range.commands.emit('setArrows', [{ x: 2, y: 3 }, { x: -8, y: -4 }, { x: 14, y: 20 }]);
        range.commands.emit('setWind', 2.4);
        return [{ caption: 'стрелбище · мишена с десет пръстена, три стрели, вятър; задържан пръст опъва лъка и показва мерник', part: range }];
    }),
    component('FishingLake', ({ create }) => {
        const kinds = [{ size: 34, colour: 0x9ccc65 }, { size: 52, colour: 0xd4a24c }, { size: 30, colour: 0x6d4c41, boot: true }];
        const lake = create(FishingLake, { width: 300, height: 380, surface: 90, bottom: 360, tip: { x: 250, y: 58 }, kinds });
        lake.commands.emit('setState', { fish: [{ x: 80, y: 180, dir: 1, kind: 0 }, { x: 190, y: 260, dir: -1, kind: 1 }, { x: 120, y: 345, dir: 1, kind: 2 }], hook: { x: 110, y: 182, state: 'waiting' }, bite: 'nibble', tension: null, time: 1 });
        return [{ caption: 'езеро · лодка с въдица, риби по вид, обувка на дъното, плувка и кука (кълве)', part: lake }];
    }),
    component('FlyerField', ({ create }) => {
        const sky = create(FlyerField, { width: 300, height: 380, ground: 350, birdX: 80 });
        sky.commands.emit('setState', { y: 170, vy: -120, columns: [{ x: 150, middle: 175, gap: 130, coin: true }, { x: 330, middle: 230, gap: 130, coin: false }], time: 2, over: false });
        return [{ caption: 'небе по здрач · колони със златни капаци, монета в процепа, лястовицата', part: sky }];
    }),
    component('ShooterField', ({ create }) => {
        const space = create(ShooterField, { width: 300, height: 400, shipY: 360 });
        space.commands.emit('setState', {
            ship: { x: 150, lives: 3, shield: true, twin: true, safe: false },
            enemies: [
                { id: 1, kind: 'warden', x: 150, y: 80, r: 34, hp: 18, maxHp: 26, spin: 0 },
                { id: 2, kind: 'probe', x: 70, y: 180, r: 14, hp: 1, maxHp: 1, spin: 0 },
                { id: 3, kind: 'probe', x: 230, y: 200, r: 14, hp: 1, maxHp: 1, spin: 0 },
                { id: 4, kind: 'rock', x: 120, y: 250, r: 20, hp: 2, maxHp: 3, spin: 0.6 },
            ],
            shots: [{ x: 141, y: 300, mine: true }, { x: 159, y: 300, mine: true }, { x: 141, y: 230, mine: true }, { x: 159, y: 230, mine: true }, { x: 90, y: 230, mine: false }, { x: 200, y: 270, mine: false }],
            pickups: [{ kind: 'shield', x: 250, y: 300 }],
            time: 1.2,
            over: false,
        });
        return [{ caption: 'космос · корабът с двойно оръдие и щит, кристални сонди, метеор с пукнатина, стражът с лентата на живота, изстрели и награда', part: space }];
    }),
    component('TankArena', ({ create, gold }) => {
        const make = gold ? gold.create : create;
        const arena = make(TankArena, { assets: { atlas: gold ? 'gold/tankGuardAtlas' : '', tanks: gold ? 'gold/tankGuardUnits' : '', sky: gold ? 'gold/tankGuardSky' : '' } });
        const rows = ['.............', '.BB.TT.TT.BB.', '.BB.TT.TT.BB.', '.....SSS.....', '.b.........b.', '..BB.....BB..', '.............', 'S...TTTTT...S',
            '.............', '..BB.....BB..', '.............', '.BB..BBB..BB.', '.....B.B.....', '.....BHB.....', '.............'];
        const tank = (x: number, y: number, dir: number, heavy = false) => ({ x, y, dir, heavy, flash: 0 });
        arena.commands.emit('resize', { width: 330, height: 640 });
        arena.commands.emit('paint', {
            best: 2400,
            frame: {
                hero: tank(4, 10, 0), foes: [tank(4, 4, 2), tank(9, 6, 3, true)], level: 1, score: 300, left: 5, lives: 3, bonus: { x: 6, y: 10 }, time: 1,
                shield: 4, tiles: [...rows.join('')], shots: [{ x: 4, y: 8.6, enemy: false }, { x: 4, y: 5.4, enemy: true }],
                effects: [{ x: 9, y: 9, points: 100, age: 0.15 }], phase: 'active',
            },
        });
        return [{ caption: 'бойно поле · златният танк с щит, два вражески, тухли, стомана, дървета и радиостанцията; кръстачка и бутон за стрелба', part: arena }];
    }),
    component('RabbitView', ({ create, gold }) => {
        const make = gold ? gold.create : create;
        const art = (name: string) => (gold ? `gold/rabbit${name}` : null);
        const view = make(RabbitView, {
            end: 1400,
            pads: [{ x: 415, h: 135, w: 234 }],
            assets: {
                forest: art('Forest'), ground: art('Ground'), ledge: art('Ledge'), tree: art('Tree'), bush: art('Bush'),
                carrot: art('Carrot'), gem: art('Gem'), heart: art('Heart'), ogre: art('Ogre'), bat: art('Bat'), gate: art('Gate'), door: art('Door'),
                coin: art('Coin'), key: art('Key'), acorn: art('Acorn'), feather: art('Feather'), moon: art('Moon'), sun: art('Sun'),
            },
        });
        view.commands.emit('resize', { width: 340, height: 560 });
        view.commands.emit('frame', {
            phase: 'playing', time: 1, x: 250, h: 0, vx: 0, vy: 0, facing: 1, standing: 0, hearts: 2, carrots: 4, gems: 0, kills: 0, safe: 0, hurt: 0, hit: 0.2,
            end: 1400, level: 1, room: -1, pads: [{ x: 415, h: 135, w: 234 }], doors: [], relics: [0], coins: 12, crouching: false,
            charge: { glide: 10, climb: 10, swing: 10, dive: 36 }, doorHeights: [], entrance: -1, zones: [],
            scuba: false, weapon: 'bolt', bagOpen: false, mapOpen: false, testing: false, completed: 0, shots: [],
            swimming: false, climbing: false, gliding: false, takeoff: 0, airJump: false,
            ammo: { sling: 12, blaster: 18, bomb: 3, grenade: 5 }, refill: { sling: 0, blaster: 0, bomb: 0, grenade: 0 },
            totals: { carrots: 5, gems: 1, kills: 1, end: 1400 },
            items: [{ kind: 'gem', x: 415, h: 200, taken: false }, { kind: 'carrot', x: 150, h: 56, taken: false }],
            foes: [{ x: 360, h: 0, fly: false, left: true, beaten: false }],
        });
        return [{ caption: 'гората на „Супер Заек“ · платформа, кристал, враг, удар, табелата и бутоните (заекът тук е рисуваният заместник на 3D модела)', part: view }];
    }),
    component('RunnerTrack', ({ create }) => {
        const track = create(RunnerTrack, { width: 340, height: 300, ground: 240, runnerX: 50 });
        track.commands.emit('setState', {
            runner: { y: 180, pose: 'jump', safe: false },
            obstacles: [
                { id: 1, kind: 'stump', x: 62, y: 210, w: 28, h: 30 },
                { id: 2, kind: 'branch', x: 170, y: 0, w: 72, h: 212 },
                { id: 3, kind: 'logs', x: 290, y: 214, w: 58, h: 26 },
            ],
            items: [{ kind: 'coin', x: 120, y: 200 }, { kind: 'coin', x: 144, y: 226 }, { kind: 'coin', x: 190, y: 230 }, { kind: 'coin', x: 216, y: 230 }, { kind: 'heart', x: 262, y: 70 }],
            distance: 900,
            time: 1,
            hearts: 2,
            maxHearts: 3,
            over: false,
        });
        return [{ caption: 'есенна гора по залез · лисичката скача над пън, нисък клон, дънери, монети и допълнителен живот', part: track }];
    }),
    component('ColouringBoard', ({ create }) => {
        // a little house of areas (the game's pictures are the same kind of data)
        const picture = {
            size: 300,
            areas: [
                { kind: 'rect' as const, x: 0, y: 232, w: 300, h: 68 },
                { kind: 'circle' as const, x: 250, y: 52, r: 30 },
                { kind: 'rect' as const, x: 72, y: 132, w: 150, h: 100 },
                { kind: 'poly' as const, points: [52, 138, 147, 62, 242, 138] },
                { kind: 'rect' as const, x: 127, y: 172, w: 40, h: 60, round: 6 },
            ],
            lines: [],
            dots: [[158, 204, 3.5]],
        };
        const free = create(ColouringBoard, { width: 320, paperHeight: 300, paintsHeight: 130 });
        free.commands.emit('setPicture', { ...picture, sample: null });
        free.commands.emit('select', 2);
        free.commands.emit('paint', { area: 1, colour: 2 });
        free.commands.emit('paint', { area: 3, colour: 0 });
        const sample = create(ColouringBoard, { width: 320, paperHeight: 300, paintsHeight: 130 });
        sample.commands.emit('setPicture', { ...picture, sample: [4, 2, 1, 0, 9] });
        sample.commands.emit('paint', { area: 0, colour: 4 });
        return [
            { caption: 'книжка за оцветяване · избраната боя е повдигната; слънцето и покривът са оцветени', part: free },
            { caption: 'по образец · малкото копие в ъгъла показва цветовете', part: sample },
        ];
    }),
    component('AlphabetCard', ({ create }) => {
        const letter = create(AlphabetCard, { width: 320, cardHeight: 300, tilesHeight: 110 });
        letter.commands.emit('setQuestion', { mode: 'letter', letter: 'Б', word: 'БАНАН', image: null, sign: '🍌', choices: ['М', 'Б', 'Р'], at: 2, of: 6 });
        const blank = create(AlphabetCard, { width: 320, cardHeight: 300, tilesHeight: 110 });
        blank.commands.emit('setQuestion', { mode: 'blank', letter: 'Ж', word: 'ЖАБА', image: null, sign: '🐸', choices: ['Ж', 'Ш', 'З'], at: 4, of: 8 });
        blank.commands.emit('answer', { index: 1, right: false });
        return [
            { caption: 'малки · голямата буква и думата, намери същата плочка', part: letter },
            { caption: 'средни · липсва първата буква; грешната плочка е избледняла', part: blank },
        ];
    }),
    component('CountingMat', ({ create }) => {
        const things = (n: number, colour: number, target: boolean, from: number) => Array.from({ length: n }, (_, k) => ({ x: 40 + ((from + k) % 4) * 80, y: 50 + Math.floor((from + k) / 4) * 80, image: art('pairsAnimal4'), colour, target }));
        const mat = create(CountingMat, {});
        mat.commands.emit('setQuestion', { things: [...things(5, 0x43a047, true, 0), ...things(3, 0xe53935, false, 5).map((t) => ({ ...t, image: art('balloonsRed') }))], size: 60, ask: { image: art('pairsAnimal4'), colour: 0x43a047 }, choices: [4, 5, 6, 7], at: 2, of: 6 });
        mat.commands.emit('answer', { index: 0, right: false });
        return [{ caption: 'постелка за броене (големи) · брой само жабките от хапчето горе; грешното число е избледняло', part: mat }];
    }),
    component('MazeBoard', ({ create }) => {
        // a 4 × 5 garden maze (wall bits: 1 north, 2 east, 4 south, 8 west)
        const walls = [9, 5, 3, 11, 12, 3, 10, 10, 9, 6, 10, 10, 10, 9, 6, 10, 12, 6, 13, 6];
        const maze = create(MazeBoard, { width: 300, height: 360 });
        maze.commands.emit('setMaze', { cols: 4, rows: 5, walls, goal: 19, hero: art('pairsAnimal7'), goalImage: art('kidsStar') });
        maze.commands.emit('setTrail', [0, 1, 2, 6]);
        return [{ caption: 'градински лабиринт · зайчето върви по златната следа към звездата', part: maze }];
    }),
    component('AnimalCards', ({ create }) => {
        const cards = create(AnimalCards, {});
        cards.commands.emit('setQuestion', { says: 'Мяу!', cards: [{ image: art('pairsAnimal1'), sign: null }, { image: art('pairsAnimal2'), sign: null }, { image: null, sign: '🐮' }, { image: art('pairsAnimal6'), sign: null }], at: 3, of: 8 });
        cards.commands.emit('answer', { index: 1, right: false });
        return [{ caption: 'звуци на животни (големи) · говорителят и написаният звук, 4 карти; кученцето е грешно и избледня, кравата е знак до картината от GPT', part: cards }];
    }),
    component('MancalaBoard', ({ create }) => {
        const board = create(MancalaBoard, {});
        board.commands.emit('setPits', [4, 4, 0, 5, 5, 5, 1, 4, 4, 4, 4, 4, 4, 0]);
        board.commands.emit('setPlayable', [0, 1, 3, 4, 5]);
        // the places of the GPT board, as measured in the game (MancalaFactory)
        const places = { width: 360, columns: [302, 439, 574, 710, 844, 978].map((x) => x / 1280), rows: [122 / 413, 289 / 413] as [number, number], pit: 116 / 1280, stores: [133 / 1280, 1145 / 1280] as [number, number], storeWidth: 160 / 1280, storeHeight: 316 / 413 };
        const pictured = create(MancalaBoard, { art: places, assets: { boardImage: art('mancalaBoard'), seedImages: [1, 2, 3, 4, 5, 6].map((n) => art(`mancalaSeed${n}`)) } });
        pictured.commands.emit('setPits', [4, 4, 0, 5, 5, 5, 1, 4, 4, 4, 4, 4, 4, 0]);
        pictured.commands.emit('setPlayable', [0, 1, 3, 4, 5]);
        return [
            { caption: 'манкала · твоите ями долу, складът вдясно; светят ямите, от които можеш да играеш', part: board },
            { caption: 'с картините от GPT', part: pictured },
        ];
    }),
    component('LadderBoard', ({ create }) => {
        const board = create(LadderBoard, { cell: 30 });
        board.commands.emit('setLinks', [{ from: 4, to: 25 }, { from: 13, to: 46 }, { from: 62, to: 81 }, { from: 27, to: 5 }, { from: 54, to: 31 }, { from: 99, to: 41 }]);
        board.commands.emit('setPawns', [{ id: 'a', square: 17, color: 0xd9534f }, { id: 'b', square: 17, color: 0x4a90d9 }]);
        // the GPT board shows the game's own ladders and snakes (LINKS of Змии и стълби)
        const pictured = create(LadderBoard, { cell: 30, inset: { left: 0.042, top: 0.042, right: 0.043, bottom: 0.043 }, assets: { boardImage: art('laddersBoard'), pawnImages: [art('laddersPawnRed'), art('laddersPawnBlue')] } });
        pictured.commands.emit('setPawns', [{ id: 'a', square: 17, color: 0xd9534f }, { id: 'b', square: 17, color: 0x4a90d9 }]);
        return [
            { caption: 'змии и стълби · полета 1–100, стълби, змии, два пула на едно поле', part: board },
            { caption: 'с картините от GPT', part: pictured },
        ];
    }),
    component('DotsBoard', ({ create }) => {
        const board = create(DotsBoard, { rows: 3, cols: 4, cell: 56 });
        const lines = new Array(4 * 4 + 3 * 5).fill(0);
        for (const [l, o] of [[0, 1], [4, 1], [16, 1], [17, 1], [1, 2], [5, 2], [18, 2], [9, 2]]) lines[l] = o;
        const boxes = new Array(12).fill(0);
        boxes[0] = 1;
        board.commands.emit('setState', { lines, boxes });
        board.commands.emit('setLast', 9);
        const pictured = create(DotsBoard, {
            rows: 3,
            cols: 4,
            cell: 56,
            inset: { left: 0.1, top: 0.1, right: 0.1, bottom: 0.1 },
            assets: { boardImage: art('dotsBoard'), dotImage: art('dotsDot'), lineImages: [art('dotsLineRed'), art('dotsLineBlue')], boxImages: [art('dotsBoxRed'), art('dotsBoxBlue')] },
        });
        pictured.commands.emit('setState', { lines, boxes });
        return [
            { caption: 'точки и квадратчета · линии в цвета на играча, затворено квадратче', part: board },
            { caption: 'с картините от GPT', part: pictured },
        ];
    }),
    component('SlotReels', ({ create }) => {
        const plain = create(SlotReels, { width: 300 });
        plain.commands.emit('setGrid', [[0, 1, 2], [3, 1, 4], [5, 1, 0], [2, 3, 4], [1, 0, 5]]);
        plain.commands.emit('showWins', [{ cells: [[0, 1], [1, 1], [2, 1]] }]);
        const pictured = create(SlotReels, {
            width: 340,
            assets: { cabinet: art('slotsCabinet'), window: { left: 0.068, top: 0.214, right: 0.07, bottom: 0.094 }, symbols: ['slotsCherry', 'slotsLemon', 'slotsBell', 'slotsStar', 'slotsDiamond', 'slotsCrown'].map(art) },
        });
        pictured.commands.emit('setGrid', [[5, 1, 2], [5, 0, 4], [5, 3, 0], [2, 3, 4], [1, 0, 3]]);
        pictured.commands.emit('showWins', [{ cells: [[0, 0], [1, 0], [2, 0]] }]);
        return [
            { caption: 'барабани 5 × 3, печеливша линия (нарисувани)', part: fixed(plain, plain.layoutWidth, plain.layoutHeight) },
            { caption: 'с картините от GPT · слот', part: fixed(pictured, pictured.layoutWidth, pictured.layoutHeight) },
        ];
    }),
    component('SpinWheel', ({ create }) => {
        const look = (m: number) => ({ label: `×${m}`, color: m === 0 ? 0x14201c : m >= 5 ? 0xc8641a : m >= 2 ? 0x6a2a8a : 0x1f6b4a });
        const prizes = [3, 0, 1.5, 0, 2, 0, 1.5, 0, 2, 0, 3, 0, 1.5, 0, 2, 0, 1.2, 0, 1.5, 0].map(look);
        const fortune = create(SpinWheel, { size: 240, sectors: prizes, band: { inner: 0.2, outer: 0.88 }, labelRadius: 0.62, labelSize: 12, assets: { wheel: art('wheelOfFortuneWheel'), hub: art('wheelOfFortuneHub'), hubSize: 0.3, pointer: art('wheelOfFortunePointer') } });
        fortune.commands.emit('highlight', 0);
        const roulette = create(SpinWheel, {
            size: 220,
            sectors: ROULETTE_WHEEL.map((n) => ({ label: String(n), color: n === 0 ? 0x1a7a3a : [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36].includes(n) ? 0xa8202a : 0x161616 })),
            band: { inner: 0.65, outer: 0.86 },
            labelRadius: 0.8,
            labelSize: 8,
            labelTurn: 'tangent',
            pointer: false,
            ball: { track: 0.9, rest: 0.7, size: 9 },
            assets: { wheel: art('rouletteWheel'), ball: art('rouletteBall'), hubSize: 0 },
        });
        return [
            { caption: 'колело на късмета: сектори, стрелка, главина', part: fixed(fortune, 240, 240) },
            { caption: 'рулетка: 37 джоба, топче (играта го завърта)', part: fixed(roulette, 220, 220) },
        ];
    }),
    component('BetTable', ({ create }) => {
        const table = create(BetTable, {
            width: ROULETTE_TABLE.width,
            height: ROULETTE_TABLE.height,
            spots: rouletteSpots({ dozens: ['1–12', '13–24', '25–36'], low: '1–18', high: '19–36', even: 'ЧЕТ', odd: 'НЕЧЕТ', red: 'ЧЕРВ', black: 'ЧЕРНО', column: '2:1' }),
            assets: { felt: art('rouletteFelt'), chip: art('rouletteChip'), dolly: art('rouletteDolly') },
        });
        table.commands.emit('setChips', { n17: 25, red: 100, doz2: 10 });
        table.commands.emit('setWinners', ['n17', 'doz2']);
        table.commands.emit('setDolly', 'n17');
        return [{ caption: 'маса за рулетка: жетони, печеливши полета, маркер на числото', part: fixed(table, table.layoutWidth, table.layoutHeight) }];
    }),
    component('NumberBoard', ({ create }) => {
        const keno = create(NumberBoard, {
            columns: 10,
            rows: 8,
            cell: 30,
            gap: 2,
            padding: 4,
            frame: { picture: art('kenoFrame'), slice: [46, 44, 46, 44], window: [30.5, 34.5, 31, 35], scale: 0.52 },
            assets: { tiles: { idle: art('kenoTileIdle'), picked: art('kenoTileSelected'), hit: art('kenoTileHit') }, back: 0x060a1c },
        });
        keno.commands.emit('setStates', { 4: 'picked', 16: 'hit', 25: 'picked', 40: 'drawn', 61: 'hit', 77: 'drawn' });
        const card = [3, 21, 37, 53, 71, 12, 19, 31, 54, 64, 2, 27, 0, 51, 69, 15, 30, 35, 47, 72, 7, 28, 45, 52, 67];
        const bingo = create(NumberBoard, {
            columns: 5,
            rows: 5,
            numbers: card.map((n) => (n === 0 ? null : n)),
            cell: 30,
            gap: 2,
            headers: ['Б', 'И', 'Н', 'Г', 'О'],
            padding: 6,
            assets: { tiles: { idle: art('bingoCell'), marked: art('bingoCell') }, daub: art('bingoDaub'), win: art('bingoWin'), text: { idle: 0x5a1018, picked: 0x5a1018, hit: 0x5a1018, drawn: 0x5a1018, marked: 0x3a0810 }, back: 0x2a0810 },
        });
        bingo.commands.emit('setStates', { 2: 'marked', 7: 'marked', 12: 'marked', 17: 'marked', 22: 'marked', 5: 'marked' });
        bingo.commands.emit('setWinning', [2, 7, 12, 17, 22]);
        return [
            { caption: 'кено: избрани (сини), уцелени (златни), изтеглени чужди (с кръг)', part: fixed(keno, keno.layoutWidth, keno.layoutHeight) },
            { caption: 'бинго: отбелязани с мастило, печеливша колона', part: fixed(bingo, bingo.layoutWidth, bingo.layoutHeight) },
        ];
    }),
    component('BallTray', ({ create }) => {
        const keno = create(BallTray, { width: 300, size: 48, small: 30, assets: { ball: art('kenoBall'), back: 0x141c44, edge: 0xc9a24b } });
        keno.commands.emit('setBalls', [17, 4, 60, 33, 72, 9, 41].map((n) => ({ text: String(n) })));
        const bingo = create(BallTray, { width: 300, size: 48, small: 30, assets: { ball: art('bingoBall'), text: 0x5a1018, back: 0x2a0810, edge: 0xc9a24b } });
        bingo.commands.emit('setBalls', [['Г', 51], ['Б', 7], ['О', 68], ['Н', 40]].map(([l, n]) => ({ text: `${l}\n${n}` })));
        return [
            { caption: 'изтеглени топки: последната голяма', part: fixed(keno, 300, 48) },
            { caption: 'бинго: буква и число', part: fixed(bingo, 300, 48) },
        ];
    }),
    component('ScratchCard', ({ create }) => {
        const ticket = create(ScratchCard, { width: 320, assets: { ticket: art('scratchTicket'), window: { left: 0.098, top: 0.188, right: 0.099, bottom: 0.168 }, foil: art('scratchFoil'), coin: art('scratchCoin') } });
        const symbols = ['scratchStar', 'scratchClover', 'scratchStar', 'scratchGem', 'scratchStar', 'scratchClover'].map((role) => ({ picture: art(role), label: '', color: 0xd4a020 }));
        ticket.commands.emit('cover', symbols);
        const open = create(ScratchCard, { width: 320, assets: { ticket: art('scratchTicket'), window: { left: 0.098, top: 0.188, right: 0.099, bottom: 0.168 }, foil: art('scratchFoil'), coin: art('scratchCoin') } });
        open.commands.emit('cover', symbols);
        open.commands.emit('revealAll');
        open.commands.emit('highlight', [0, 2, 4]);
        return [
            { caption: 'билет под сребро (изтрива се с пръст)', part: fixed(ticket, ticket.layoutWidth, ticket.layoutHeight) },
            { caption: 'открит: три звезди печелят', part: fixed(open, open.layoutWidth, open.layoutHeight) },
        ];
    }),
    component('FlightSky', ({ create }) => {
        const sky = create(FlightSky, { width: 340, height: 230, planeWidth: 66, assets: { sky: art('backgroundFlight'), cloud: art('flightCloud'), contrail: art('flightContrail'), planes: [art('flightPlayer'), art('flightRivalBlue'), art('flightRivalIvory')] } });
        sky.commands.emit('setFormation', [
            { id: 'a', plane: 0, name: 'Ти' },
            { id: 'b', plane: 1, name: 'Мария' },
            { id: 'c', plane: 2, name: 'Иван' },
        ]);
        sky.commands.emit('takeOff');
        sky.commands.emit('fly', { elapsed: 6, multiplier: 2.05 });
        sky.commands.emit('setCaption', { big: '×2,05', small: 'Вземи, преди да отлети!' });
        return [{ caption: 'полет: строй самолети по кривата на множителя', part: fixed(sky, 340, 230) }];
    }),
    component('RosterPanel', ({ create }) => {
        const panel = create(RosterPanel, { width: 320, rows: 4, texts: { title: 'В СТАЯТА', empty: '' }, assets: { panel: art('flightPanel'), slice: [48, 36, 48, 36], scale: 0.5, padding: [20, 8] } });
        panel.commands.emit('setRows', [
            { cells: ['Ти', '50', '×1,85 +92'], color: 0x9be08a, strong: true },
            { cells: ['Мария', '20', '✈ лети'] },
            { cells: ['Иван', '100', 'отлетя'], color: 0xf08070 },
        ]);
        return [{ caption: 'кой е в стаята: залог и резултат', part: panel }];
    }),
];
