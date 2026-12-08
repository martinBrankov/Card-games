import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import { KIDS_LEVELS } from '../kids-kit/KidsKit';

/** Input layer of „Балони“: texts (Bulgarian), the first level, how often a balloon comes, the asset pack. */
export interface BalloonsConfig extends PuzzleConfig {
    /** Ms between two balloons. */
    every: number;
    texts: PuzzleTexts & {
        newGame: string;
        /** The line under the sky per mode. */
        hints: { any: string; color: string; numbers: string };
        /** Under the stars of a finished round. */
        won: string;
    };
}

export const DEFAULT_BALLOONS_CONFIG: BalloonsConfig = {
    level: 'easy',
    assetPack: 'gold',
    every: 850,
    texts: {
        title: 'БАЛОНИ',
        menu: { title: 'Балони', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: KIDS_LEVELS,
        rules: [
            'Балоните летят нагоре – докосни балон и той се пука!',
            'Малки (3+): пукай всякакви балони, 10 за кръг.',
            'Средни (4+): горе вляво е цветът – пукай само балоните с този цвят. Другите само се поклащат.',
            'Големи (5+): балоните имат числа – пукай ги поред: 1, 2, 3, 4, 5.',
            'Отлетелите балони не са проблем – идват още.',
        ].join('\n'),
        newGame: 'ОТНАЧАЛО',
        hints: { any: 'Пукни балоните!', color: 'Пукай само балоните с този цвят', numbers: 'Пукай поред: 1, 2, 3, 4, 5' },
        won: 'Браво!',
    },
};
