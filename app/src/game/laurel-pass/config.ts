import type { TowerDefenseRules } from '../tower-defense';

/** Tower kinds of this game (the keys of `rules.towers`): archers (one target) and the ballista (its bolt slows). */
export const TOWER_KINDS = ['bolt', 'pulse'] as const;

/** The enemies of one wave: `count` of them, from wave 2 every third one heavy. */
export function waveOf(count: number, wave: number): string[] {
    return Array.from({ length: count }, (_, i) => (wave >= 2 && (i + 1) % 3 === 0 ? 'heavy' : 'scout'));
}

/** Size of the map in map units: the picture `board.webp` (941 × 1672) scaled to 600 wide. */
export const LAUREL_MAP = { width: 600, height: 1066 } as const;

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
        bolt: { cost: 60, damage: 20, intervalMs: 600, radius: 145 },
        pulse: { cost: 80, damage: 12, intervalMs: 900, radius: 135, slow: { amount: 0.35, durationMs: 1500 } },
    },
    enemies: {
        scout: { hp: 40, speed: 90, reward: 15 },
        heavy: { hp: 90, speed: 56, reward: 15 },
    },
    waves: [4, 6, 8, 10, 12].map((count, i) => ({ enemies: waveOf(count, i + 1), spacingMs: 800 })),
    startBase: 10,
    startSupplies: 120,
    stepMs: 50,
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
            'Всеки паднал келт носи запас за нови кули. Стигне ли някой края на пътя, базата губи сила.',
        ],
        waveTalk: [
            'Идат първите разузнавачи. Построй кула и натисни „Пусни вълната“.',
            'Сега идат и тежки воини – бавни, но здрави. Балистата ще ги забави.',
            'Келтите са бесни! Добави още кули, преди да ги пуснеш.',
            'Цялото племе е тръгнало. Пази завоите на пътя!',
            'Последна вълна – води ги самият вожд. За Рим, командире!',
        ],
        more: '»',
    },
    assetPack: 'laurel-pass',
};
