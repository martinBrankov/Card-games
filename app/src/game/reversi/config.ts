import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Реверси“: texts, the first level (Георги's strength), his pause, the asset pack. */
export interface ReversiConfig extends PuzzleConfig {
    botDelay: number;
    texts: PuzzleTexts & {
        you: string;
        bot: string;
        yourTurn: string;
        botTurn: string;
        /** {who} */
        passed: string;
        won: string;
        lost: string;
        draw: string;
        /** {black} {white} */
        score: string;
        newGame: string;
    };
}

export const DEFAULT_REVERSI_CONFIG: ReversiConfig = {
    level: 'medium',
    botDelay: 700,
    assetPack: 'gold',
    texts: {
        title: 'РЕВЕРСИ',
        menu: { title: 'Реверси', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Ти си с черните и започваш; Георги е с белите.',
            'Сложи пул така, че между него и твой пул да има непрекъсната линия от чужди пулове – в ред, колона или по диагонал. Те се обръщат в твоя цвят.',
            'Точките показват къде можеш да играеш. Ако нямаш ход, пропускаш.',
            'Играта свършва, когато никой няма ход. Печели този с повече пулове.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        yourTurn: 'Твой ход',
        botTurn: 'Георги мисли…',
        passed: '{who} пропуска – няма ход',
        won: 'Победа!',
        lost: 'Георги печели',
        draw: 'Равенство',
        score: '{black} : {white}',
        newGame: 'Нова игра',
    },
};
