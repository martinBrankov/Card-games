import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Кран“: texts (Bulgarian) and the asset pack. The menu's levels are the three modes. */
export interface CraneConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        floors: string;
        lives: string;
        drop: string;
        retry: string;
        hint: string;
        perfect: string;
        over: string;
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_CRANE_CONFIG: CraneConfig = {
    level: '0',
    assetPack: 'gold',
    texts: {
        title: 'КРАН',
        menu: { title: 'Кран', newGame: 'Игра', rules: 'Правила', back: 'Назад' },
        levels: { '0': 'Спокойно', '1': 'Бързо', '2': 'Майсторски' },
        rules: [
            'Кранът люлее етаж над кулата. Докосни полето (или „Пусни“) – етажът пада.',
            'Падне ли на кулата, тя расте с един етаж. Ако виси наполовина извън ръба – пада долу и губиш живот.',
            'Точно над долния етаж – „Точно!“: етажът се изравнява и точките растат с поредицата.',
            'Три живота. Рекордът се пази за всеки режим.',
        ].join('\n'),
        floors: 'ЕТАЖИ {floors} · {score}',
        lives: 'ЖИВОТИ {lives}',
        drop: 'ПУСНИ',
        retry: 'ОТНОВО',
        hint: 'Докосни, за да пуснеш етажа',
        perfect: 'Точно! ×{combo}',
        over: 'Край на строежа',
        overDetails: '{floors} етажа · {score} точки',
        record: 'Нов рекорд! {floors} етажа · {score} точки',
    },
};
