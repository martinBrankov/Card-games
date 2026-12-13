import type { PuzzleConfig } from '../puzzle-kit/PuzzleGame';
export const DEFAULT_COLOUR_SQUARE_CONFIG = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ЦВЕТЕН КВАДРАТ',
        menu: { title: 'Цветен квадрат', newGame: 'Задачи', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесни', medium: 'Средни', hard: 'Трудни' },
        rules: [
            'Запълни всички полета без застъпване. Рамките с бяла точка са неподвижни.',
            'Влачи рамка до дъската. Докосни я за завъртане на 180°. „Обърни“ отразява маркираната рамка огледално.',
            'Върни рамка с влачене под дъската. Подсказката поставя една рамка и освобождава място за нея.',
            'Има 40 задачи във всяка трудност.',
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
