import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Падащи блокчета“: texts and the asset pack. */
export interface FallingBlocksConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        score: string;
        lines: string;
        next: string;
        left: string;
        turn: string;
        right: string;
        drop: string;
        newGame: string;
        over: string;
        /** {score} {lines} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_FALLING_BLOCKS_CONFIG: FallingBlocksConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ПАДАЩИ БЛОКЧЕТА',
        menu: { title: 'Падащи блокчета', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Леко', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Парчетата падат в кладенеца. Мести ги и ги върти така, че да запълниш цели редове – пълният ред изчезва.',
            'Плъзни пръст наляво или надясно по кладенеца, за да местиш; докосни, за да завъртиш; бързо плъзване надолу го пуска на дъното. Долният среден бутон пуска парчето на дъното. Кръглата стрелка над десния бутон го завърта.',
            'На всеки 8 реда падането се ускорява. Играта свършва, когато ново парче няма къде да влезе.',
            'Леко: парчета от 3 и 4 квадратчета. Средно: всички от 3 и 4. Трудно: от 4 и 5 квадратчета и по-бързо.',
            'Точки: 1 ред – 100, 2 – 300, 3 – 600, 4 – 1000 (по скоростта); пускането на дъното дава по 2 на ред.',
        ].join('\n'),
        score: 'ТОЧКИ',
        lines: 'РЕДОВЕ',
        next: 'СЛЕДВАЩО',
        left: '◀︎',
        turn: 'Завърти',
        right: '▶︎',
        drop: 'Пусни',
        newGame: 'Нова игра',
        over: 'Край на играта',
        overDetails: 'Точки {score} · редове {lines}',
        record: ' · нов рекорд!',
    },
};
