import type { TowerDefenseRules } from '../tower-defense';

/** Tower kinds of this game (the keys of `rules.towers`): archers (one target) and the ballista (its bolt slows). */
export const TOWER_KINDS = ['bolt', 'pulse'] as const;

/** What the player can order for a tower (the cards of the tower menu, in this order); `sell` pulls it down. */
export const TOWER_ACTIONS = ['reinforce', 'repair', 'upgrade', 'sell'] as const;

/**
 * The enemies of one wave: `count` warriors, from wave 2 every third one heavy; from wave 3 on `wave − 2` breakers
 * walk among them (they leave the road and hit towers).
 */
export function waveOf(count: number, wave: number): string[] {
    const list: string[] = Array.from({ length: count }, (_, i) => (wave >= 2 && (i + 1) % 3 === 0 ? 'heavy' : 'scout'));
    const breakers = Math.max(0, wave - 2);
    for (let b = 0; b < breakers; b++) list.splice(Math.round(((b + 1) * (count + b)) / (breakers + 1)), 0, 'breaker');
    return list;
}

/** Size of the map in map units: the picture `board.webp` (941 × 1672) scaled to 600 wide. */
export const LAUREL_MAP = { width: 600, height: 1066 } as const;

/** The Roman village on the right (the houses on the map): builders and reinforcements set out from here. */
export const LAUREL_CAMP = { x: 545, y: 790 } as const;

/**
 * The map, prices and waves of „Лавровият проход“. The route is the middle of the drawn road, from the gate at the
 * top to the bottom edge (traced from the picture with `app/scripts/laurel-pass/assets.py --route`); the pads
 * stand on the grass beside its bends. Coordinates are map units.
 */
export const LAUREL_RULES: TowerDefenseRules = {
    route: [
        { x: 122, y: 150 }, { x: 121, y: 201 }, { x: 150, y: 240 }, { x: 187, y: 263 }, { x: 253, y: 286 }, { x: 340, y: 305 },
        { x: 413, y: 332 }, { x: 434, y: 349 }, { x: 449, y: 393 }, { x: 437, y: 428 }, { x: 420, y: 444 }, { x: 396, y: 457 },
        { x: 324, y: 476 }, { x: 200, y: 489 }, { x: 158, y: 504 }, { x: 129, y: 533 }, { x: 122, y: 560 }, { x: 124, y: 573 },
        { x: 131, y: 594 }, { x: 149, y: 613 }, { x: 196, y: 633 }, { x: 322, y: 643 }, { x: 360, y: 657 }, { x: 384, y: 674 },
        { x: 398, y: 689 }, { x: 406, y: 713 }, { x: 409, y: 746 }, { x: 404, y: 776 }, { x: 395, y: 798 }, { x: 378, y: 820 },
        { x: 349, y: 847 }, { x: 302, y: 872 }, { x: 187, y: 896 }, { x: 131, y: 914 }, { x: 95, y: 934 }, { x: 74, y: 951 },
        { x: 57, y: 969 }, { x: 41, y: 999 }, { x: 44, y: 1027 }, { x: 37, y: 1066 },
    ],
    pads: [
        { x: 395, y: 237 },
        { x: 101, y: 307 },
        { x: 298, y: 390 },
        { x: 451, y: 537 },
        { x: 250, y: 564 },
        { x: 492, y: 633 },
        { x: 191, y: 713 },
    ],
    towers: {
        bolt: {
            cost: 60, damage: 20, intervalMs: 600, radius: 145, hp: 100, troops: 4,
            upgrades: [
                { cost: 70, damage: 28, intervalMs: 550, radius: 155, hp: 140, troops: 6 },
                { cost: 100, damage: 38, intervalMs: 500, radius: 165, hp: 180, troops: 8 },
            ],
        },
        pulse: {
            cost: 80, damage: 12, intervalMs: 900, radius: 135, slow: { amount: 0.35, durationMs: 1500 }, hp: 120, troops: 4,
            upgrades: [
                { cost: 80, damage: 18, intervalMs: 850, radius: 145, slow: { amount: 0.45, durationMs: 1600 }, hp: 160, troops: 6 },
                { cost: 110, damage: 26, intervalMs: 800, radius: 155, slow: { amount: 0.55, durationMs: 1800 }, hp: 200, troops: 8 },
            ],
        },
    },
    enemies: {
        scout: { hp: 40, speed: 90, reward: 15, attack: { damage: 5, intervalMs: 1400, radius: 95 } },
        heavy: { hp: 90, speed: 56, reward: 15, attack: { damage: 8, intervalMs: 1600, radius: 95 } },
        breaker: { hp: 140, speed: 50, reward: 30, breaker: { damage: 20, intervalMs: 1000, seek: 170, reach: 36 } },
    },
    waves: [4, 6, 8, 10, 12].map((count, i) => ({ enemies: waveOf(count, i + 1), spacingMs: 800 })),
    startBase: 10,
    startSupplies: 120,
    stepMs: 50,
    waveBreakMs: 30000,
    refund: 0.5,
    takenFire: 0.5,
    crew: {
        camp: LAUREL_CAMP,
        speed: 100,
        soldierHp: 10,
        builderHp: 20,
        squad: { soldiers: 3, cost: 30 },
        repair: { cost: 20, perSecond: 25 },
        upgradeMs: 4000,
        reach: 34,
    },
};

/** The running part of the stream on the left (map units): the box of `water.webp`, printed by `assets.py` (below the waterfall, without the foam at the bridge). */
export const LAUREL_WATER = { x: 1.3, y: 504.4, width: 118.0, height: 323.3 };

/** Where the entrance (the gate) and the base (the road leaving the map) are: the ends of the route. */
export const LAUREL_MARKS = { entry: { x: 122, y: 150 }, base: { x: 37, y: 1040 } };

/** Input layer of „Лавровият проход“: rules, texts and the asset pack. */
export interface LaurelPassConfig {
    rules: TowerDefenseRules;
    texts: {
        base: string;
        supplies: string;
        wave: string;
        pause: string;
        entry: string;
        baseMark: string;
        towers: Record<(typeof TOWER_KINDS)[number], string>;
        startWave: string;
        /** The start button while the next wave counts down by itself ({s} = seconds left). */
        startIn: string;
        waveRunning: string;
        hintPick: string;
        hintBuild: string;
        hintFunds: string;
        hintWave: string;
        occupied: string;
        noTower: string;
        waveStarted: string;
        waveCleared: string;
        won: string;
        lost: string;
        wonText: string;
        lostText: string;
        paused: string;
        resume: string;
        restart: string;
        rules: string[];
        /** What the commander says when a game starts, one bubble per tap: the story (the Celts attack, defend Rome) and how to play. */
        story: string[];
        /** What the commander says before each wave (index 0 = wave 1), shown while the wave waits for „Пусни вълната“. */
        waveTalk: string[];
        /** Added to a bubble when another one follows (tap the commander for it). */
        more: string;
        /** The tower menu: the names of its cards, the level numerals (I, II, III), the state lines. */
        actions: Record<(typeof TOWER_ACTIONS)[number], string>;
        levels: string[];
        soldiers: string;
        building: string;
        /** The state line of a tower the Celts took. */
        takenStatus: string;
        /** A word on a card instead of its price when it can not be done now. */
        cardNotes: { busy: string; working: string; full: string; whole: string; top: string; held: string };
        /** The commander's short notes about the towers ({refund}, {level} are filled in). */
        notes: {
            captured: string;
            retaken: string;
            destroyed: string;
            builderLost: string;
            squadLost: string;
            upgraded: string;
            repaired: string;
            sold: string;
            busy: string;
            full: string;
            whole: string;
            maxLevel: string;
            enemyTower: string;
        };
    };
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
}

export const DEFAULT_LAUREL_CONFIG: LaurelPassConfig = {
    rules: LAUREL_RULES,
    texts: {
        base: 'БАЗА',
        supplies: 'ЗАПАС',
        wave: 'ВЪЛНА',
        pause: 'Пауза',
        entry: 'ВХОД',
        baseMark: 'БАЗА',
        towers: { bolt: 'Стрелци', pulse: 'Балиста' },
        startWave: 'Пусни вълната',
        startIn: 'Пусни вълната · {s}',
        waveRunning: 'Вълната тече…',
        hintPick: 'Строй кули на светещите места, за да спреш келтите!',
        hintBuild: 'Докосни светещо място',
        hintFunds: 'Не ти стига запасът',
        hintWave: 'Келтите идат! Можеш да строиш и сега.',
        occupied: 'Тук вече има кула',
        noTower: 'Първо избери кула',
        waveStarted: 'Вълна',
        waveCleared: 'Вълната е отблъсната',
        won: 'Проходът устоя!',
        lost: 'Базата падна',
        wonText: 'Всички пет вълни са отблъснати.',
        lostText: 'Келтите преминаха прохода.',
        paused: 'Пауза',
        resume: 'Продължи',
        restart: 'Отначало',
        rules: [],
        story: [
            'Аве, командире! Диви келтски племена нахлуха от север.',
            'Ако минат през прохода, пътят към Рим е открит. Империята разчита на теб!',
            'Строй кули на светещите места край пътя: избери кула отдолу, после докосни място.',
            'Стрелците бият бързо по един келт. Балистата е по-бавна, но забавя целта.',
            'Докосни построена кула: виждаш войниците и здравината ѝ, пращаш войска, ремонт, следващо ниво – или я събаряш.',
            'Всеки паднал келт носи запас. Стигне ли някой края на пътя, базата губи сила.',
        ],
        waveTalk: [
            'Идат първите разузнавачи. Построй кула и натисни „Пусни вълната“.',
            'Келтите мятат копия по войниците в кулите. Остане ли кула без войници, става тяхна и стреля по хората ти – прати войска от селото вдясно.',
            'Идат разрушители в червено! Слизат от пътя и трошат кулите. Пращай строители да поправят, но ги пази от копията.',
            'Цялото племе е тръгнало. Надгради кулите – по-силни са и с повече войници.',
            'Последна вълна – води ги самият вожд. За Рим, командире!',
        ],
        more: '»',
        actions: { reinforce: 'Войска', repair: 'Ремонт', upgrade: 'Ниво', sell: 'Събори' },
        levels: ['I', 'II', 'III'],
        soldiers: 'Войници',
        building: 'Здравина',
        takenStatus: 'У келтите – стреля по хората ти',
        cardNotes: { busy: 'на път', working: 'работи', full: 'пълна', whole: 'цяла', top: 'най-горе', held: 'у келтите' },
        notes: {
            captured: 'Келтите превзеха кула и стрелят от нея по хората ни! Прати войска да си я върнем.',
            retaken: 'Кулата отново е наша!',
            destroyed: 'Разрушителите събориха кула!',
            builderLost: 'Келтите убиха строител.',
            squadLost: 'Отрядът падна, преди да стигне кулата.',
            upgraded: 'Кулата е вече ниво {level}.',
            repaired: 'Кулата е поправена.',
            sold: 'Кулата е съборена: +{refund} запас.',
            busy: 'Някой вече е на път към тази кула.',
            full: 'Кулата има всичките си войници.',
            whole: 'Кулата е цяла – няма какво да се поправя.',
            maxLevel: 'Кулата е на най-високото ниво.',
            enemyTower: 'Келтите държат тази кула – първо прати войска.',
        },
    },
    assetPack: 'laurel-pass',
};
