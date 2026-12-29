import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Змии и стълби“: texts, pawn colours, Георги's pause, the asset pack. */
export interface LaddersConfig extends PuzzleConfig {
    botDelay: number;
    colors: [number, number];
    texts: PuzzleTexts & {
        you: string;
        bot: string;
        roll: string;
        yourTurn: string;
        selectPawn: string;
        selectSquare: string;
        botTurn: string;
        again: string;
        ladder: string;
        snake: string;
        won: string;
        lost: string;
        newGame: string;
    };
}

export const DEFAULT_LADDERS_CONFIG: LaddersConfig = {
    level: '',
    botDelay: 700,
    colors: [0xd9534f, 0x4a90d9],
    assetPack: 'gold',
    texts: {
        title: 'ЗМИИ И СТЪЛБИ',
        menu: { title: 'Змии и стълби', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Ти си с червения пул, Георги – със синия. Започвате преди поле 1.',
            'Хвърли зара, докосни червената пионка и после осветеното поле.',
            'Спреш ли в долния край на стълба – качваш се. На главата на змия – слизаш до опашката.',
            'Шестица – хвърляш пак. Печели първият точно на 100; ако хвърлянето мине 100, връщаш се назад с останалото.',
        ].join('\n'),
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        roll: 'Хвърли',
        yourTurn: 'Твой ред – хвърли зара',
        selectPawn: 'Избери пионката си',
        selectSquare: 'Избери поле',
        botTurn: 'Георги хвърля…',
        again: 'Шестица – още веднъж!',
        ladder: 'Стълба нагоре!',
        snake: 'Змия – надолу…',
        won: 'Стигна 100 – победа!',
        lost: 'Георги стигна пръв',
        newGame: 'Нова игра',
    },
};
