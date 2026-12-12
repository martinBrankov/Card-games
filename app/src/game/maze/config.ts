import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import { KIDS_LEVELS } from '../kids-kit/KidsKit';

/** Input layer of „Лабиринт“: texts (Bulgarian), the first level, the asset pack. */
export interface MazeConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        newGame: string;
        hint: string;
        won: string;
    };
}

export const DEFAULT_MAZE_CONFIG: MazeConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ЛАБИРИНТ',
        menu: { title: 'Лабиринт', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: KIDS_LEVELS,
        rules: [
            'Заведи животинката до звездата: води я с пръст по пътечките между храстите.',
            'През храст не може да мине. Върнеш ли се назад, златната следа се прибира.',
            'Стигне ли звездата – „Браво!“, звезди (повече за по-прав път) и нов лабиринт.',
            'Малки (3+): малък лабиринт 4 × 5; средни (4+): 6 × 7; големи (5+): 8 × 10.',
        ].join('\n'),
        newGame: 'НОВ ЛАБИРИНТ',
        hint: 'Заведи животинката до звездата',
        won: 'Браво!',
    },
};
