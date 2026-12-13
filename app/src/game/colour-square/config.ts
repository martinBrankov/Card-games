import type { PuzzleConfig } from '../puzzle-kit/PuzzleGame';
export const DEFAULT_COLOUR_SQUARE_CONFIG = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ЦВЕТЕН КВАДРАТ',
        menu: { title: 'Цветен квадрат', newGame: 'Ниво', rules: 'Правила', back: 'Назад' },
        levels: {
            easy: '7 рамки',
            six: '6 рамки',
            medium: '5 рамки',
            four: '4 рамки',
            hard: '3 рамки',
            two: '2 рамки',
            one: '1 рамка',
            empty: 'Празно',
        },
        rules: [
            'Запълни всички полета без застъпване. Рамките с бяла точка са неподвижни.',
            'Влачи рамка до дъската. Докосни я за завъртане на 180°. „Обърни“ отразява маркираната рамка огледално.',
            'Върни рамка с влачене под дъската. Подсказката поставя една рамка и освобождава място за нея.',
            'Всяко ниво започва с една рамка по-малко. В последната задача дъската е празна. Приема се всяка пълна подредба.',
        ].join('\n'),
        start: 'Влачи рамка • Докосни за завъртане',
        hint: 'Помощ',
        reset: 'Наново',
        newGame: 'Следваща',
        flip: 'Обърни',
        won: 'Квадратът е готов!',
        task: 'ЗАДАЧА',
        moves: 'Ходове',
        hints: 'Подсказки',
        placed: 'РАМКИ',
    },
} satisfies PuzzleConfig & { texts: Record<string, unknown> };
export type ColourSquareConfig = typeof DEFAULT_COLOUR_SQUARE_CONFIG;
