import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Морски шах“: texts, Мира's strength (the level), her pause, the asset pack. */
export interface TicTacToeConfig extends PuzzleConfig {
    botDelay: number;
    texts: PuzzleTexts & {
        you: string;
        bot: string;
        draws: string;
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

export const DEFAULT_TIC_TAC_TOE_CONFIG: TicTacToeConfig = {
    level: 'medium',
    botDelay: 450,
    assetPack: 'gold',
    texts: {
        title: 'МОРСКИ ШАХ',
        menu: { title: 'Морски шах', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Срещу компютъра ти си с хикс (X), с друг играч всеки има свой знак. Слагате по един знак на свободно квадратче.',
            'Печели първият с три свои знака в ред, колона или по диагонал. Пълна дъска без тройка е равенство.',
            'Редувате се кой започва. На „Трудно“ Мира не греши – там равенството е добър резултат.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'МИРА',
        draws: 'РАВНИ',
        yourTurnAs: 'Твой ход – сложи {side}',
        sides: ['X', 'O'],
        botTurn: 'Мира мисли…',
        botFirst: 'Сега започва Мира',
        won: 'Три в редица – победа!',
        lost: 'Мира нареди три',
        draw: 'Равенство',
        newGame: 'Нова игра',
    },
};
