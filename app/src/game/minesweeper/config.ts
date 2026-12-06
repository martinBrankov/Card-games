import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Миночистач“: texts, the first level, cell sizes per level and the asset pack. */
export interface MinesConfig extends PuzzleConfig {
    /** Size of a cell on each level, px of the phone frame (the field must fit 400 wide). */
    cells: Record<string, number>;
    texts: PuzzleTexts & {
        mines: string;
        time: string;
        open: string;
        flag: string;
        won: string;
        /** {time} */
        wonDetails: string;
        lost: string;
        lostDetails: string;
    };
}

export const DEFAULT_MINES_CONFIG: MinesConfig = {
    level: 'easy',
    assetPack: 'gold',
    cells: { easy: 40, medium: 36, hard: 26 },
    texts: {
        title: 'МИНОЧИСТАЧ',
        menu: { title: 'Миночистач', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно · 9 × 9', medium: 'Средно · 10 × 14', hard: 'Трудно · 14 × 20' },
        rules: [
            'Отвори всички полета без мина.',
            'Числото в отворено поле казва колко мини има в осемте полета около него.',
            'Докосни затворено поле, за да го отвориш – първото е винаги безопасно. Задръж (или включи „Знаме“), за да сложиш знаме там, където мислиш, че има мина.',
            'Докосни отворено число, около което вече има толкова знамена – отварят се останалите полета около него.',
        ].join('\n'),
        mines: 'МИНИ',
        time: 'ВРЕМЕ',
        open: 'Отваряне',
        flag: 'Знаме',
        won: 'Чисто поле!',
        wonDetails: 'за {time}',
        lost: 'Бум!',
        lostDetails: 'Опитай пак',
    },
};
