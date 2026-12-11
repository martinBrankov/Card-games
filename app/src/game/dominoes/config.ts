import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Домино“: texts, Георги's strength (the level), his pause, the asset pack. */
export interface DominoesConfig extends PuzzleConfig {
    botDelay: number;
    texts: PuzzleTexts & {
        you: string;
        bot: string;
        pile: string;
        draw: string;
        pass: string;
        next: string;
        newMatch: string;
        /** {n} – Георги's tiles. */
        yourTurn: string;
        chooseEnd: string;
        mustDraw: string;
        mustPass: string;
        botTurn: string;
        botDrew: string;
        botPassed: string;
        lead: string;
        /** {points} */
        roundWon: string;
        roundLost: string;
        blocked: string;
        /** {pips} – what was left in Георги's hand. */
        botLeft: string;
        matchWon: string;
        matchLost: string;
        /** {you} {bot} */
        finalScore: string;
    };
}

export const DEFAULT_DOMINOES_CONFIG: DominoesConfig = {
    level: 'medium',
    botDelay: 750,
    assetPack: 'gold',
    texts: {
        title: 'ДОМИНО',
        menu: { title: 'Домино', newGame: 'Нов мач', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Всеки има 7 плочки, останалите са в купа. Започва този с най-високия чифт (6|6, 5|5 …).',
            'Слагаш плочка на края на редицата, където числото съвпада. Ако става и за двата края, докосни края, който искаш.',
            'Нямаш ход – вземаш от купа, докато можеш да играеш; празен куп – пас.',
            'Ръката печели който остане без плочки (или при блокирана редица – с по-малко точки в ръка) и взима точките в ръката на другия. Мачът е до 100.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        pile: 'КУП',
        draw: 'ВЗЕМИ ОТ КУПА',
        pass: 'ПАС',
        next: 'СЛЕДВАЩА РЪКА',
        newMatch: 'НОВ МАЧ',
        yourTurn: 'Твой ход · Георги има {n}',
        chooseEnd: 'Става и за двата края – докосни единия',
        mustDraw: 'Нямаш ход – вземи от купа',
        mustPass: 'Нямаш ход, купът е празен – пас',
        botTurn: 'Георги мисли…',
        botDrew: 'Георги взе от купа',
        botPassed: 'Георги пасува',
        lead: 'Ти започваш – сложи коя да е плочка',
        roundWon: 'Ръката е твоя! +{points}',
        roundLost: 'Георги взе ръката +{points}',
        blocked: 'Блокирано – равни точки',
        botLeft: 'В ръката на Георги останаха {pips} точки',
        matchWon: 'Спечели мача!',
        matchLost: 'Георги спечели мача',
        finalScore: '{you} : {bot}',
    },
};
