import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import { KIDS_LEVELS } from '../kids-kit/KidsKit';

/** Input layer of „Форми“: texts (Bulgarian), the first level, the asset pack. */
export interface ShapesConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        newGame: string;
        hint: string;
        /** Under the stars of a finished round. */
        won: string;
    };
}

export const DEFAULT_SHAPES_CONFIG: ShapesConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ФОРМИ',
        menu: { title: 'Форми', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: KIDS_LEVELS,
        rules: [
            'Хвани форма отдолу с пръст и я пренеси в дупката със същата форма.',
            'Ако не става – формата поклаща глава и се връща. Опитай другаде!',
            'Кръг, квадрат, триъгълник, звезда, сърце, шестоъгълник.',
            'Малки (3+): 3 форми и дупките са оцветени; средни (4+): 4 форми; големи (5+): 6 форми.',
            'Когато всички са по местата си – „Браво!“ и нова дъска.',
        ].join('\n'),
        newGame: 'НОВА ДЪСКА',
        hint: 'Сложи всяка форма в нейната дупка',
        won: 'Браво!',
    },
};
