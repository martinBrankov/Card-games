import type { TowerDefenseRules } from '../tower-defense/types';

/** Tower kinds of this game (the keys of `rules.towers`). The first one is the single-target tower, the second slows. */
export const TOWER_KINDS = ['bolt', 'pulse'] as const;

/** The enemies of one wave: `count` of them, from wave 2 every third one heavy. */
export function waveOf(count: number, wave: number): string[] {
    return Array.from({ length: count }, (_, i) => (wave >= 2 && (i + 1) % 3 === 0 ? 'heavy' : 'scout'));
}

/** The map, prices and waves of „Лавровият проход“ (coordinates are pixels of `board.png`, 600 × 720). */
export const LAUREL_RULES: TowerDefenseRules = {
    route: [
        { x: 64, y: 0 },
        { x: 64, y: 135 },
        { x: 505, y: 135 },
        { x: 505, y: 344 },
        { x: 147, y: 344 },
        { x: 147, y: 548 },
        { x: 502, y: 548 },
        { x: 502, y: 720 },
    ],
    pads: [
        { x: 231, y: 62 },
        { x: 397, y: 219 },
        { x: 276, y: 268 },
        { x: 230, y: 427 },
        { x: 359, y: 469 },
        { x: 304, y: 630 },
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

/** Where the entrance mark and the base stand on the map (on the first and last segment of the route). */
export const LAUREL_MARKS = { entry: { x: 64, y: 44 }, base: { x: 502, y: 664 } };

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
        towers: { bolt: 'Лаврова стрела', pulse: 'Меден звън' },
        startWave: 'Пусни вълната',
        waveRunning: 'Вълната тече…',
        hintPick: 'Избери кула, после площадка',
        hintBuild: 'Докосни свободна площадка',
        hintFunds: 'Не ти стига запасът',
        hintWave: 'Строй, докато тече вълната',
        occupied: 'Площадката е заета',
        noTower: 'Първо избери кула',
        waveStarted: 'Вълна',
        waveCleared: 'Вълната е отблъсната',
        won: 'Проходът устоя!',
        lost: 'Базата падна',
        wonText: 'Всички пет вълни са отблъснати.',
        lostText: 'Противниците стигнаха до базата.',
        paused: 'Пауза',
        resume: 'Продължи',
        restart: 'Отначало',
        rules: [],
    },
    assetPack: 'laurel-pass',
};
