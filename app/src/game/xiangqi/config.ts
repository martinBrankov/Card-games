import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Китайски шах“: texts (the piece letters too), Георги's strength, his pause, the asset pack. */
export interface XiangqiConfig extends PuzzleConfig {
    botDelay: number;
    texts: PuzzleTexts & {
        /** What is written on the pieces, by type 1–7 (general … soldier), for red and for black. */
        pieces: { red: string[]; black: string[] };
        river: string[];
        you: string;
        bot: string;
        moves: string;
        /** {side}: one of `sides`, the player's against the computer first. */
        yourTurnAs: string;
        sides: [string, string];
        chosen: string;
        check: string;
        botTurn: string;
        mateWon: string;
        stalemateWon: string;
        mateLost: string;
        stalemateLost: string;
        draw: string;
        newGame: string;
    };
}

export const DEFAULT_XIANGQI_CONFIG: XiangqiConfig = {
    level: 'medium',
    botDelay: 400,
    assetPack: 'gold',
    texts: {
        title: 'КИТАЙСКИ ШАХ',
        menu: { title: 'Китайски шах', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Червените започват; срещу компютъра това си ти. Фигурите стоят на пресечните точки. Печели който остави другия без ход (мат – или без нито един ход).',
            '帥 генерал: една точка право, само в двореца (квадрата с диагоналите). Двата генерала не могат да се гледат по една линия без фигура между тях.',
            '仕 съветник: една точка по диагонал в двореца. 相 слон: две точки по диагонал, не минава реката и не прескача.',
            '傌 кон: една точка право и една по диагонал навън; не може, ако точката до него е заета.',
            '俥 колесница: колкото иска право. 炮 топ: ходи като колесницата, но бие само като прескочи точно една фигура.',
            '兵 войник: една точка напред; след реката и встрани.',
        ].join('\n'),
        pieces: { red: ['', '帥', '仕', '相', '傌', '俥', '炮', '兵'], black: ['', '將', '士', '象', '馬', '車', '砲', '卒'] },
        river: ['楚 河', '漢 界'],
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        moves: 'ХОД',
        yourTurnAs: 'Твой ход – {side}',
        sides: ['червените', 'черните'],
        chosen: 'Докосни зелена точка',
        check: 'Шах! Пази генерала',
        botTurn: 'Георги мисли…',
        mateWon: 'Мат – победа!',
        stalemateWon: 'Георги няма ход – победа!',
        mateLost: 'Георги ти даде мат',
        stalemateLost: 'Нямаш ход – загуба',
        draw: 'Равенство – твърде дълго без край',
        newGame: 'Нова игра',
    },
};
