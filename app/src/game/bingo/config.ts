import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Бинго“: texts (Bulgarian), the number of cards (a level of the menu), the ball speed, the asset pack. */
export interface BingoConfig extends PuzzleConfig {
    /** A ball every this many ms (`fastMs` after „Бързо“); the pay this long after the last one. */
    ballMs: number;
    fastMs: number;
    settleMs: number;
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        bet: string;
        play: string;
        fast: string;
        deal: string;
        refill: string;
        ready: string;
        drawing: string;
        bingo: string;
        noBingo: string;
        broke: string;
        brokeDetails: string;
        bigWin: string;
    };
}

export const DEFAULT_BINGO_CONFIG: BingoConfig = {
    level: '2',
    assetPack: 'gold',
    ballMs: 420,
    fastMs: 120,
    settleMs: 600,
    texts: {
        title: 'БИНГО',
        menu: { title: 'Бинго', newGame: 'Талони', rules: 'Правила', back: 'Назад' },
        levels: { '2': '2', '4': '4' },
        rules: [
            'Залогът е за всеки талон. „Играй“ и топките започват да излизат; числата по талоните се отбелязват сами.',
            'Бинго = пълен ред, колона или диагонал (звездата в средата е отбелязана).',
            'Колкото по-рано дойде бингото, толкова повече печелиш: до 12-та топка ×150, до 15-та ×40, до 18-та ×15 … до 36-та топка – после няма печалба.',
            '„Смени“ дава нови талони; броят им (2 или 4) е в менюто.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        bet: 'ЗАЛОГ',
        play: 'ИГРАЙ',
        fast: 'БЪРЗО',
        deal: 'СМЕНИ',
        refill: 'НОВИ ЖЕТОНИ',
        ready: '{cards} талона × {bet} · бинго до 12-та топка ×150',
        drawing: 'Топка {ball} · бинго сега: ×{prize}',
        bingo: 'БИНГО на {ball}-та топка! ×{prize} · +{win}',
        noBingo: 'Няма бинго до {ball}-та топка',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ пълни банката с 1000',
        bigWin: 'БИНГО! ×{prize}',
    },
};
