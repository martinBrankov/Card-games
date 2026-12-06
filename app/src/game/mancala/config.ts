import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Манкала“: texts, Георги's strength, his pause, the asset pack. */
export interface MancalaConfig extends PuzzleConfig {
    botDelay: number;
    texts: PuzzleTexts & {
        you: string;
        bot: string;
        yourTurn: string;
        botTurn: string;
        again: string;
        /** {n} */
        captured: string;
        won: string;
        lost: string;
        draw: string;
        /** {you} {bot} */
        score: string;
        newGame: string;
    };
}

export const DEFAULT_MANCALA_CONFIG: MancalaConfig = {
    level: 'medium',
    botDelay: 600,
    assetPack: 'gold',
    texts: {
        title: 'МАНКАЛА',
        menu: { title: 'Манкала', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Твоите ями са долният ред, твоят склад – голямата яма вдясно. На Георги – горният ред и складът вляво.',
            'Докосни своя яма с семена: взимаш всички и ги слагаш по едно в следващите ями обратно на часовника (и в своя склад, но не в чуждия).',
            'Последното семе в твоя склад – играеш пак. Последното в твоя празна яма срещу пълна – взимаш и двете в склада.',
            'Когато едната страна остане празна, всеки прибира останалото от своята. Печели този с повече семена в склада.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        yourTurn: 'Твой ход – избери яма',
        botTurn: 'Георги мисли…',
        again: 'Още един ход!',
        captured: 'Взе {n} семена',
        won: 'Победа!',
        lost: 'Георги печели',
        draw: 'Равенство',
        score: '{you} : {bot}',
        newGame: 'Нова игра',
    },
};
