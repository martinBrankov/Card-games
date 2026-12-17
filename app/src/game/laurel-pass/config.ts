import type { TowerDefenseRules } from '../tower-defense';

/** Tower kinds of this game (the keys of `rules.towers`): archers (one target) and the ballista (its bolt slows). */
export const TOWER_KINDS = ['bolt', 'pulse'] as const;

/** What the player can order for a tower (the cards of the tower menu, in this order); `sell` pulls it down. */
export const TOWER_ACTIONS = ['reinforce', 'repair', 'upgrade', 'sell'] as const;

/** One level of the game on the same map: its waves, how tough the Celts are, the supplies and what the commander says. */
export interface LaurelStage {
    name: string;
    /** Warriors in each wave (breakers and the chief come on top). */
    counts: number[];
    /** Every `every`-th warrior is heavy, from wave `from` on. */
    heavy: { every: number; from: number };
    /** Breakers from wave `from` on: one more each wave, at most `max`, spread through the column. */
    breakers: { from: number; max: number };
    /** The chief walks at the end of the last wave. */
    chief: boolean;
    /** Durability of the Celts × this. */
    toughness: number;
    startSupplies: number;
    /** What the commander says when the level begins (on the first one the story comes before it). */
    intro: string[];
    /** His words before each wave (index 0 = wave 1); an empty one is not said. */
    talk: string[];
}

/** The enemies of wave `wave` (1-based) of a level, in the order they come out. */
export function waveOf(stage: LaurelStage, wave: number): string[] {
    const count = stage.counts[wave - 1] ?? 0;
    const list: string[] = Array.from({ length: count }, (_, i) => (wave >= stage.heavy.from && (i + 1) % stage.heavy.every === 0 ? 'heavy' : 'scout'));
    const breakers = wave >= stage.breakers.from ? Math.min(stage.breakers.max, wave - stage.breakers.from + 1) : 0;
    for (let b = 0; b < breakers; b++) list.splice(Math.round(((b + 1) * (count + b)) / (breakers + 1)), 0, 'breaker');
    if (wave === stage.counts.length) list.unshift('druid');
    if (stage.chief && wave === stage.counts.length) list.push('chief');
    return list;
}

/**
 * The levels, easiest first (each one opens after the one before is won). The first is the game as it was:
 * 4–12 warriors, heavy ones from wave 2, breakers from wave 3.
 */
export const LAUREL_STAGES: LaurelStage[] = [
    {
        name: 'Първите разузнавачи',
        counts: [4, 6, 8, 10, 12],
        heavy: { every: 3, from: 2 },
        breakers: { from: 3, max: 3 },
        chief: false,
        toughness: 1,
        startSupplies: 120,
        intro: [],
        talk: [
            'Идат първите разузнавачи. Построй кула и натисни „Пусни вълната“.',
            'Келтите мятат копия по войниците в кулите. Остане ли кула без войници, става тяхна и стреля по хората ти – прати войска от селото вдясно.',
            'Идат разрушители в червено! Слизат от пътя и трошат кулите. Пращай строители да поправят, но ги пази от копията.',
            'Цялото племе е тръгнало. Надгради кулите – по-силни са и с повече войници.',
            'Последна вълна! Удръжте прохода, командире!',
        ],
    },
    {
        name: 'Набегът',
        counts: [5, 7, 9, 11, 13, 15],
        heavy: { every: 3, from: 1 },
        breakers: { from: 2, max: 3 },
        chief: false,
        toughness: 1.1,
        startSupplies: 170,
        intro: ['Разузнавачите бяха само началото. Сега идва истинският набег – повече келти, и тежките са още в първата вълна.'],
        talk: ['Набегът започва! Строй, преди да ги пуснеш.', 'Разрушителите тръгват с тях от втората вълна – пази строителите си.', '', '', '', 'Последната вълна на набега. Удръжте!'],
    },
    {
        name: 'Секирите',
        counts: [6, 8, 10, 12, 14, 16],
        heavy: { every: 3, from: 1 },
        breakers: { from: 1, max: 4 },
        chief: false,
        toughness: 1.2,
        startSupplies: 220,
        intro: ['Келтите събраха всичките си разрушители. Ще трошат кулите още от първата вълна.'],
        talk: ['Секирите идат! Построй ковачница за ремонт.', '', '', 'Все повече разрушители. Надградените кули издържат повече удари.', '', 'Последна вълна на секирите!'],
    },
    {
        name: 'Племенният съюз',
        counts: [8, 10, 12, 14, 16, 18, 20],
        heavy: { every: 2, from: 3 },
        breakers: { from: 2, max: 4 },
        chief: false,
        toughness: 1.3,
        startSupplies: 260,
        intro: ['Племената се обединиха. Воините им са по-здрави, а от третата вълна всеки втори е тежък.'],
        talk: ['Съюзът тръгна към прохода. Строй и надграждай!', '', 'Сега всеки втори е тежък – балистите ще ги забавят.', '', '', '', 'Последна вълна на съюза. За Рим!'],
    },
    {
        name: 'Вождът',
        counts: [10, 12, 14, 16, 18, 20, 22],
        heavy: { every: 2, from: 2 },
        breakers: { from: 1, max: 5 },
        chief: true,
        toughness: 1.4,
        startSupplies: 300,
        intro: ['Самият вожд води племената. Огромен е и мята копия по-далеч от всички.', 'Пази портата от вожда и друида му!'],
        talk: ['Последната битка започва.', '', '', '', '', '', 'Вождът е в края на последната вълна. Всички кули – по него!'],
    },
];

/** The rules of one level: the map, the towers and the crew of `base`, the level's waves and supplies; the Celts are tougher by `toughness` and pay as much more. */
export function stageRules(base: TowerDefenseRules, stage: LaurelStage): TowerDefenseRules {
    const enemies = Object.fromEntries(
        Object.entries(base.enemies).map(([kind, spec]) => [kind, { ...spec, hp: kind === base.heroes?.rival ? base.heroes.hp : Math.round(spec.hp * stage.toughness), reward: Math.round(spec.reward * stage.toughness) }]),
    );
    return {
        ...base,
        enemies,
        startSupplies: stage.startSupplies,
        waves: stage.counts.map((_, i) => ({ enemies: waveOf(stage, i + 1), spacingMs: 800 })),
    };
}

/** Size of the map in map units: the picture `board.webp` (941 × 1672) scaled to 600 wide. */
export const LAUREL_MAP = { width: 600, height: 1066 } as const;

/** The Roman village on the right (the houses on the map): builders and reinforcements set out from here. */
export const LAUREL_CAMP = { x: 545, y: 790 } as const;

/**
 * The map, prices and waves of „Лавровият проход“. The route is the middle of the drawn road, from the gate at the
 * top to the Roman gate (traced from the picture with `app/scripts/laurel-pass/assets.py --route`); the pads
 * stand on the grass beside its bends. Coordinates are map units.
 */
const HERO = { ally: 'legatus', rival: 'druid', hp: 240, speed: 94, range: 118, damage: 12, intervalMs: 1100, blast: 28, spellMs: 5500, splash: 66, post: 22 };
export const LAUREL_RULES: TowerDefenseRules = {
    heroes: HERO,
    gate: { kind: 'bolt', contact: 76 },
    reachWidth: 1.22, reachDepth: 0.74,
    route: [
        { x: 122, y: 150 }, { x: 121, y: 201 }, { x: 150, y: 240 }, { x: 187, y: 263 }, { x: 253, y: 286 }, { x: 340, y: 305 },
        { x: 413, y: 332 }, { x: 434, y: 349 }, { x: 449, y: 393 }, { x: 437, y: 428 }, { x: 420, y: 444 }, { x: 396, y: 457 },
        { x: 324, y: 476 }, { x: 200, y: 489 }, { x: 158, y: 504 }, { x: 129, y: 533 }, { x: 122, y: 560 }, { x: 124, y: 573 },
        { x: 131, y: 594 }, { x: 149, y: 613 }, { x: 196, y: 633 }, { x: 322, y: 643 }, { x: 360, y: 657 }, { x: 384, y: 674 },
        { x: 398, y: 689 }, { x: 406, y: 713 }, { x: 409, y: 738 }, { x: 400, y: 750 }, { x: 387, y: 763 }, { x: 365, y: 775 },
        { x: 335, y: 785 }, { x: 302, y: 800 },
    ],
    village: {
        sites: [{ x: 150, y: 941 }, { x: 450, y: 941 }],
        buildings: {
            hospital: { cost: 50, upgrades: [60, 80], bonuses: [50, 75, 100] },
            barracks: { cost: 60, upgrades: [70, 90], bonuses: [50, 75, 100] },
            farm: { cost: 40, upgrades: [50, 70], bonuses: [50, 75, 100] },
            forge: { cost: 40, upgrades: [50, 70], bonuses: [0, 50, 100] },
        },
    },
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
        druid: { hp: HERO.hp, speed: HERO.speed, reward: 90, attack: { damage: HERO.damage, intervalMs: HERO.intervalMs, radius: HERO.range } },
        scout: { hp: 40, speed: 90, reward: 15, attack: { damage: 3, intervalMs: 1800, radius: 95 } },
        heavy: { hp: 90, speed: 56, reward: 15, attack: { damage: 6, intervalMs: 2000, radius: 95 } },
        breaker: { hp: 140, speed: 50, reward: 30, breaker: { damage: 12, intervalMs: 1000, seek: 160, reach: 36 } },
        chief: { hp: 450, speed: 38, reward: 150, attack: { damage: 20, intervalMs: 1200, radius: 115 } },
    },
    waves: LAUREL_STAGES[0].counts.map((_, i) => ({ enemies: waveOf(LAUREL_STAGES[0], i + 1), spacingMs: 800 })),
    startBase: 100,
    startSupplies: 120,
    stepMs: 50,
    waveBreakMs: 30000,
    refund: 0.5,
    takenFire: 0.5,
    crew: {
        builders: 3, squads: 6,
        camp: LAUREL_CAMP,
        road: { join: 28, exits: [7, 3, 13, 22, 22, 24, 20] },
        combat: { range: 128, contact: 48, intervalMs: 850, ranged: 3, melee: 5 },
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
export const LAUREL_WATER = { x: 1.3, y: 504.4, width: 118.0, height: 258.2 };

/** Where the entrance (the gate) and the base (the Roman gate) are: the ends of the route. */
export const LAUREL_MARKS = { entry: { x: 122, y: 150 }, base: LAUREL_RULES.route[LAUREL_RULES.route.length - 1] };

/** Input layer of „Лавровият проход“: rules, levels, texts and the asset pack. */
export interface LaurelPassConfig {
    /** The map, the towers, the crew and the Celts of the first level (every level is made from these by `stageRules`). */
    rules: TowerDefenseRules;
    /** The levels, easiest first; one opens when the one before it is won. */
    stages: LaurelStage[];
    texts: {
        builders: string;
        squads: string;
        taunts: string[];
        finalTaunt: string;
        empty: string;
        base: string;
        supplies: string;
        wave: string;
        pause: string;
        /** The speed button ({n} = 1, 2, 4). */
        speed: string;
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
        lost: string;
        lostText: string;
        paused: string;
        resume: string;
        restart: string;
        rules: string[];
        /** What the commander says when a game starts, one bubble per tap: the story (the Celts attack, defend Rome) and how to play. */
        story: string[];
        /** The levels: the dialog („Нива“ and the line under it), a level's name ({n}, {name}) and its button ({stars} = ★☆☆). */
        stagesTitle: string;
        stagesHint: string;
        stageName: string;
        stageButton: string;
        /** The buttons that lead there and back, to the next level and again. */
        stagesButton: string;
        back: string;
        nextStage: string;
        tryAgain: string;
        /** A won level ({n}, {stars}), the last one won, and the pause dialog's title ({n}). */
        stageWon: string;
        stageWonText: string;
        allWon: string;
        allWonText: string;
        pausedIn: string;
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
            noBuilder: string;
            noSquad: string;
            heroLost: string;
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
    stages: LAUREL_STAGES,
    texts: {
        builders: 'Строители',
        squads: 'Войници в резерв',
        empty: 'няма',
        taunts: [
            'Чувам как треперят стражите ви!',
            'Ще сваля орлите от кулите ви!',
            'Камък върху камък няма да оставя!',
            'И последният ти отряд ще падне!',
            'Ще превърна портата ви в пепел!',
            'Тази долина ще помни поражението ви!',
        ],
        finalTaunt: 'Идвам лично, римляни! Портата е моя!',
        base: 'Здравина на портата',
        supplies: 'Запас',
        wave: 'Вълна',
        pause: 'Пауза',
        speed: '×{n}',
        entry: 'ВХОД',
        baseMark: 'ПОРТА',
        towers: { bolt: 'Стрелци', pulse: 'Балиста' },
        startWave: 'Пусни вълната',
        startIn: 'Пусни вълната · {s}',
        waveRunning: 'Последна вълна',
        hintPick: 'Строй кули на светещите места, за да спреш келтите!',
        hintBuild: 'Докосни светещо място',
        hintFunds: 'Не ти стига запасът',
        hintWave: 'Докосни кула и избери „Войска“. Отрядът ще се бие по пътя.',
        occupied: 'Тук вече има кула',
        noTower: 'Първо избери кула',
        waveStarted: 'Вълна',
        waveCleared: 'Вълната е отблъсната',
        lost: 'Портата падна',
        lostText: 'Келтите преминаха прохода.',
        paused: 'Пауза',
        resume: 'Продължи',
        restart: 'Отначало',
        rules: [],
        story: [
            'Аве, командире! Диви келтски племена нахлуха от север.',
            'Ако минат през прохода, пътят към Рим е открит. Империята разчита на теб!',
            'Докосни златна площадка за кула или зелена площадка за сграда.',
            'Стрелците бият бързо по един келт. Балистата е по-бавна, но забавя целта.',
            'Докосни кулата за войска или надграждане. За ремонт ти трябва ковачница.',
            'При вълна дори пълна кула приема заповед „Войска“. Отрядът пази пътя.',
            'Всеки паднал келт носи запас. Портата стреля като кула, но падне ли, губим!',
        ],
        more: '»',
        stagesTitle: 'Нива',
        stagesHint: 'Мини ниво, за да отключиш следващото.',
        stageName: 'Ниво {n} · {name}',
        stageButton: '{n} · {name}  {stars}',
        stagesButton: 'Нива',
        back: 'Назад',
        nextStage: 'Следващо ниво',
        tryAgain: 'Опитай пак',
        stageWon: 'Ниво {n} е минато!',
        stageWonText: '{stars}  Проходът устоя.',
        allWon: 'Рим е спасен!',
        allWonText: '{stars}  Всички нива са минати. Аве, командире!',
        pausedIn: 'Пауза · ниво {n}',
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
            noBuilder: 'Няма свободен строител.',
            noSquad: 'Не са останали отряди за това ниво.',
            heroLost: 'Съветникът падна в битката!',
            squadLost: 'Отрядът падна, преди да стигне кулата.',
            upgraded: 'Сградата е вече ниво {level}.',
            repaired: 'Кулата е поправена.',
            sold: 'Мястото е свободно. +{refund} запас.',
            busy: 'Някой вече е на път към тази кула.',
            full: 'Кулата има всичките си войници.',
            whole: 'Кулата е цяла – няма какво да се поправя.',
            maxLevel: 'Кулата е на най-високото ниво.',
            enemyTower: 'Келтите държат тази кула – първо прати войска.',
        },
    },
    assetPack: 'laurel-pass',
};
