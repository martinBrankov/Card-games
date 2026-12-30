import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Пет в редица“: texts, Георги's strength, his pause, the asset pack. */
export interface GomokuConfig extends PuzzleConfig {
    botDelay: number;
    texts: PuzzleTexts & { you: string; bot: string; yourTurn: string; /** {side}: one of `sides`. */ yourTurnAs: string; sides: [string, string]; botTurn: string; won: string; lost: string; draw: string; moves: string; newGame: string };
}

export const DEFAULT_GOMOKU_CONFIG: GomokuConfig = {
    level: 'medium',
    botDelay: 500,
    assetPack: 'gold',
    texts: {
        title: 'ПЕТ В РЕДИЦА',
        menu: { title: 'Пет в редица', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Черните започват; срещу компютъра това си ти.',
            'Слагате по един камък на свободно пресичане.',
            'Печели първият, наредил 5 (или повече) свои камъка в ред, колона или по диагонал.',
            'Пълна дъска без петица е равенство.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        yourTurn: 'Твой ход',
        yourTurnAs: 'Твой ход – {side}',
        sides: ['черните', 'белите'],
        botTurn: 'Георги мисли…',
        won: 'Пет в редица – победа!',
        lost: 'Георги нареди пет',
        draw: 'Равенство',
        moves: 'ХОДОВЕ',
        newGame: 'Нова игра',
    },
};
