import type { Point, TowerDefenseRules } from './types';

/** Side of one map cell in map units (the map is 8 × 10 cells). */
export const CELL = 64;
export const COLS = 8;
export const ROWS = 10;
/** The map in map units. */
export const MOON_MAP = { width: COLS * CELL, height: ROWS * CELL } as const;

/** The centre of cell (col, row). */
export const cellAt = (col: number, row: number): Point => ({ x: (col + 0.5) * CELL, y: (row + 0.5) * CELL });

/** Tower kinds, in the order of the build menu (keys of `rules.towers`). */
export const MOON_TOWERS = ['obelisk', 'lantern', 'bloom'] as const;
export type MoonTower = (typeof MOON_TOWERS)[number];
export const MOON_ENEMIES = ['wisp', 'golem'] as const;

/** One wave: `wisps` spirits with `golems` golems spread evenly among them. */
export function mixWave(wisps: number, golems: number): string[] {
    const total = wisps + golems;
    return Array.from({ length: total }, (_, i) => (Math.floor(((i + 1) * golems) / total) > Math.floor((i * golems) / total) ? 'golem' : 'wisp'));
}

/** The waves in order: 6 spirits; 8; 6 + 2 golems; 8 + 4; 10 + 6. */
export const MOON_WAVES: [number, number][] = [
    [6, 0],
    [8, 0],
    [6, 2],
    [8, 4],
    [10, 6],
];

/**
 * „Пазители на Лунната порта“: the route (from the entrance at the top-left, two turns, down to the portal), the eight pads
 * off the route, the three towers, the two enemies and the five waves. Distances in cells × `CELL`, speeds in
 * cells per second × `CELL`.
 */
export const MOON_RULES: TowerDefenseRules = {
    route: [{ x: cellAt(1, 0).x, y: -0.6 * CELL }, cellAt(1, 3), cellAt(6, 3), cellAt(6, 8)],
    pads: [cellAt(2, 1), cellAt(4, 2), cellAt(0, 4), cellAt(7, 4), cellAt(2, 5), cellAt(5, 5), cellAt(7, 6), cellAt(4, 8)],
    towers: {
        obelisk: { cost: 35, damage: 12, intervalMs: 700, radius: 2.5 * CELL },
        lantern: { cost: 45, damage: 5, intervalMs: 1000, radius: 2 * CELL, slow: { amount: 0.35, durationMs: 1500 } },
        bloom: { cost: 55, damage: 9, intervalMs: 1200, radius: 2 * CELL, splash: 0.8 * CELL },
    },
    enemies: {
        wisp: { hp: 24, speed: 1.4 * CELL, reward: 5 },
        golem: { hp: 60, speed: 0.8 * CELL, reward: 8 },
    },
    waves: MOON_WAVES.map(([wisps, golems]) => ({ enemies: mixWave(wisps, golems), spacingMs: 900 })),
    startBase: 10,
    startSupplies: 100,
    waveReward: 20,
    buildDuringWave: false,
    stepMs: 50,
};

/** Where the entrance mark, the portal and their captions stand (map units). */
export const MOON_MARKS = {
    entry: cellAt(1, 0),
    gate: cellAt(6, 8),
    gateCaption: { x: cellAt(6, 8).x, y: 9.62 * CELL },
};

/** Input layer of „Пазители на Лунната порта“: rules, texts and the asset pack. */
export interface MoonGateConfig {
    rules: TowerDefenseRules;
    texts: {
        life: string;
        mana: string;
        wave: string;
        entry: string;
        gate: string;
        towers: Record<MoonTower, { name: string; effect: string; info: string }>;
        /** „кл.“ – the unit of reach in the menu. */
        cells: string;
        startWave: string;
        pause: string;
        waveRunning: string;
        prepare: string;
        prepareBuild: string;
        between: string;
        waveHint: string;
        funds: string;
        occupied: string;
        busy: string;
        noTower: string;
        reach: string;
        waveStarted: string;
        waveCleared: string;
        won: string;
        lost: string;
        wonText: string;
        lostText: string;
        paused: string;
        resume: string;
        restart: string;
    };
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
}

export const DEFAULT_MOON_GATE_CONFIG: MoonGateConfig = {
    rules: MOON_RULES,
    texts: {
        life: 'ЖИВОТ',
        mana: 'МАНА',
        wave: 'ВЪЛНА',
        entry: 'ВХОД',
        gate: 'ПОРТАЛ',
        towers: {
            obelisk: { name: 'Лунен обелиск', effect: '12 щета · 0,7 s', info: 'удря една цел' },
            lantern: { name: 'Скрежен фенер', effect: '5 щ. · −35% · 1 s', info: 'забавя с 35% за 1,5 s' },
            bloom: { name: 'Трънен цвят', effect: '9 щ. по площ · 1,2 s', info: 'щета и около целта' },
        },
        cells: 'кл.',
        startWave: 'Пусни вълна',
        pause: 'Пауза',
        waveRunning: 'Вълна',
        prepare: 'Подготовка',
        prepareBuild: 'избери кула, после светеща площадка',
        between: 'Между вълните',
        waveHint: 'тече – строиш след нея',
        funds: 'Не стига мана',
        occupied: 'Площадката е заета',
        busy: 'Строиш между вълните',
        noTower: 'Първо избери кула',
        reach: 'обхват',
        waveStarted: 'Вълна',
        waveCleared: 'Вълната е отблъсната · +',
        won: 'Победа',
        lost: 'Поражение',
        wonText: 'Лунната порта удържа и петте вълни.',
        lostText: 'Духовете минаха през портала.',
        paused: 'Пауза',
        resume: 'Продължи',
        restart: 'Нова игра',
    },
    assetPack: 'mystic-world',
};
