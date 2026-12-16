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
            'Твоите ями са вляво, а складът ти е долу. Ямите на Георги са вдясно, а складът му е горе.',
            'Докосни своя яма със семена. Разпредели ги по едно в следващите ями обратно на часовниковата стрелка. Включи своя склад и пропусни чуждия.',
            'Последното семе в твоя склад – играеш пак. Последното в твоя празна яма срещу пълна – взимаш и двете в склада.',
            'Когато едната страна остане празна, всеки прибира останалото от своята. Печели този с повече семена в склада.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        yourTurn: 'Твой ход – избери яма вляво',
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
