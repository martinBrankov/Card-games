import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Лото 6 от 49“: texts (Bulgarian), how fast the balls come, the asset pack. */
export interface LottoConfig extends PuzzleConfig {
    /** A ball every this many ms; the bonus after a longer pause; the prize this long after it. */
    ballMs: number;
    bonusMs: number;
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
        /** {picks} */
        picked: string;
        ready: string;
        /** {ball} {hits} */
        drawing: string;
        /** {bonus} {hits} */
        bonus: string;
        /** {hits} {bonus} {win} */
        result: string;
        /** {hits} */
        lost: string;
        bonusHit: string;
        pays: string;
        notSix: string;
        full: string;
        broke: string;
        brokeDetails: string;
        bigWin: string;
    };
}

export const DEFAULT_LOTTO_CONFIG: LottoConfig = {
    level: '',
    assetPack: 'gold',
    ballMs: 650,
    bonusMs: 1100,
    settleMs: 500,
    texts: {
        title: 'ЛОТО 6/49',
        menu: { title: 'Лото 6 от 49', newGame: 'Нов фиш', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Отбележи 6 от 49 числа (или „Случайни“) и избери залог.',
            '„Тегли“: излизат 6 топки и една допълнителна. Твоите числа светват в злато.',
            'Печалби: 2 числа – залогът обратно, 3 – ×18, 4 – ×250, 5 – ×4000, 5 + допълнителното – ×50 000, 6 – ×1 000 000.',
            'Фишът остава за следващия тираж. Банката се пази на устройството.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        bet: 'ЗАЛОГ',
        play: 'ТЕГЛИ',
        quick: 'СЛУЧАЙНИ',
        clear: 'ИЗЧИСТИ',
        refill: 'НОВИ ЖЕТОНИ',
        pick: 'Отбележи 6 от 49 числа',
        picked: 'Отбелязани: {picks} от 6',
        ready: 'Фишът е готов – „Тегли“',
        drawing: 'Топка {ball} от 6 · познати {hits}',
        bonus: 'Допълнително число: {bonus} · познати {hits}',
        result: 'Познати {hits}{bonus} · +{win}',
        lost: 'Познати {hits} · без печалба',
        bonusHit: ' + допълнителното',
        pays: '2 → залогът · 3 → ×18 · 4 → ×250 · 5 → ×4000 · 6 → ×1 млн.',
        notSix: 'Отбележи точно 6 числа',
        full: 'Фишът е с 6 числа',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ пълни банката с 1000',
        bigWin: 'Голяма печалба ×{multiplier}!',
    },
};
