import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Четири в редица“: texts, Георги's strength (the level), his pause, the asset pack. */
export interface ConnectFourConfig extends PuzzleConfig {
    botDelay: number;
    texts: PuzzleTexts & {
        you: string;
        bot: string;
        draws: string;
        yourTurn: string;
        /** {side}: one of `sides`, the player's against the computer first. */
        yourTurnAs: string;
        sides: [string, string];
        botTurn: string;
        botFirst: string;
        won: string;
        lost: string;
        draw: string;
        newGame: string;
    };
}

export const DEFAULT_CONNECT_FOUR_CONFIG: ConnectFourConfig = {
    level: 'medium',
    botDelay: 650,
    assetPack: 'gold',
    texts: {
        title: 'ЧЕТИРИ В РЕДИЦА',
        menu: { title: 'Четири в редица', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Срещу компютъра ти си със златните пулове; с друг играч всеки има свой цвят. Докосни колона: пулът пада до най-ниското свободно място.',
            'Печели първият с четири свои пула в ред, колона или по диагонал. Пълна дъска е равенство.',
            'Редувате се кой започва; резултатът се брои, докато не смениш нивото.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        draws: 'РАВНИ',
        yourTurn: 'Твой ход – докосни колона',
        yourTurnAs: 'Твой ход – {side}',
        sides: ['златните', 'червените'],
        botTurn: 'Георги мисли…',
        botFirst: 'Сега започва Георги',
        won: 'Четири в редица – победа!',
        lost: 'Георги нареди четири',
        draw: 'Равенство',
        newGame: 'Нова игра',
    },
};
