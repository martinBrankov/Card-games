import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Изгаси светлините“: texts, the cell size per level, the light colours, the asset pack. */
export interface LightsOutConfig extends PuzzleConfig {
    cells: Record<string, number>;
    colors: { on: number; off: number };
    texts: PuzzleTexts & {
        moves: string;
        fewest: string;
        /** {n} */
        lit: string;
        hintShown: string;
        hint: string;
        reset: string;
        newGame: string;
        won: string;
        /** {moves} {fewest} */
        wonDetails: string;
        perfect: string;
    };
}

export const DEFAULT_LIGHTS_OUT_CONFIG: LightsOutConfig = {
    level: 'easy',
    assetPack: 'gold',
    cells: { easy: 78, medium: 64, hard: 54 },
    colors: { on: 0xf2c94c, off: 0x1f2b33 },
    texts: {
        title: 'ИЗГАСИ СВЕТЛИНИТЕ',
        menu: { title: 'Изгаси светлините', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: '4 × 4', medium: '5 × 5', hard: '6 × 6' },
        rules: [
            'Докоснеш ли лампа, тя и четирите ѝ съседки (горе, долу, ляво, дясно) се превключват: светната угасва, угасната светва.',
            'Целта е да угасиш всичко. Всяка задача има решение; „Най-малко“ казва колко най-малко докосвания стигат.',
            'Едно поле докоснато два пъти е все едно недокоснато, а редът няма значение.',
            '„Подсказка“ показва следващото поле от най-краткия път; „Отначало“ връща началната картина.',
        ].join('\n'),
        moves: 'ХОДОВЕ',
        fewest: 'НАЙ-МАЛКО',
        lit: 'Светят {n} – изгаси ги',
        hintShown: 'Докосни светналото в злато поле',
        hint: 'Подсказка',
        reset: 'Отначало',
        newGame: 'Нова',
        won: 'Тъмно е!',
        wonDetails: '{moves} хода · най-малко {fewest}',
        perfect: 'Без нито един излишен ход!',
    },
};
