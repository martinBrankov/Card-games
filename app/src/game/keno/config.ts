import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Кено“: texts (Bulgarian), how fast the balls come, the asset pack. */
export interface KenoConfig extends PuzzleConfig {
    /** A ball every this many ms; the pay this long after the last one. */
    ballMs: number;
    settleMs: number;
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        bet: string;
        play: string;
        quick: string;
        clear: string;
        refill: string;
        pick: string;
        picked: string;
        drawing: string;
        result: string;
        lost: string;
        pays: string;
        top: string;
        noPicks: string;
        full: string;
        broke: string;
        brokeDetails: string;
        bigWin: string;
    };
}

export const DEFAULT_KENO_CONFIG: KenoConfig = {
    level: '',
    assetPack: 'gold',
    ballMs: 170,
    settleMs: 450,
    texts: {
        title: 'КЕНО',
        menu: { title: 'Кено', newGame: 'Нов фиш', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Докосни от 1 до 10 числа (или „Случайни“) и избери залог.',
            '„Играй“: теглят се 20 от 80 топки. Изтеглените ти числа светват в злато.',
            'Печалбата зависи от това колко числа си избрал и колко са съвпаднали – таблицата е под топките.',
            'Фишът остава за следващия тираж. Банката се пази на устройството.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        bet: 'ЗАЛОГ',
        play: 'ИГРАЙ',
        quick: 'СЛУЧАЙНИ',
        clear: 'ИЗЧИСТИ',
        refill: 'НОВИ ЖЕТОНИ',
        pick: 'Избери от 1 до 10 числа',
        picked: 'Избрани: {picks} от 10',
        drawing: 'Топка {ball} от 20 · съвпадения {hits}',
        result: '{hits} от {picks} съвпадения · +{win}',
        lost: '{hits} от {picks} съвпадения · без печалба',
        pays: 'Съвпадения → печалба: {table}',
        top: 'С 10 числа и 10 съвпадения печелиш ×10 000',
        noPicks: 'Първо избери числа',
        full: 'Най-много 10 числа',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ пълни банката с 1000',
        bigWin: 'Голяма печалба ×{multiplier}!',
    },
};
