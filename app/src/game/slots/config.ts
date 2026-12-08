import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Слот“: texts (Bulgarian), the first number of lines (a level of the menu), auto spins, the asset pack. */
export interface SlotsConfig extends PuzzleConfig {
    /** „Авто“ spins this many times, waiting this long between spins, ms. */
    auto: { spins: number; pauseMs: number };
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        bet: string;
        spin: string;
        stop: string;
        auto: string;
        refill: string;
        ready: string;
        noWin: string;
        lineWin: string;
        manyWins: string;
        broke: string;
        brokeDetails: string;
        bigWin: string;
        symbols: string[];
    };
}

export const DEFAULT_SLOTS_CONFIG: SlotsConfig = {
    level: '10',
    assetPack: 'gold',
    auto: { spins: 10, pauseMs: 700 },
    texts: {
        title: 'СЛОТ',
        menu: { title: 'Слот', newGame: 'Линии', rules: 'Правила', back: 'Назад' },
        levels: { '10': '10', '5': '5', '1': '1' },
        rules: [
            'Залогът се разделя по линиите. 3, 4 или 5 еднакви от левия барабан по линия печелят:',
            'Череши ×8 / 20 / 80 · Лимон ×10 / 30 / 100 · Камбана ×15 / 40 / 150',
            'Звезда ×20 / 80 / 300 · Диамант ×40 / 150 / 750 · Корона ×80 / 400 / 2000',
            '(× залога на линия). Линии от менюто: 10, 5 или 1. „Авто“ върти 10 пъти.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        bet: 'ЗАЛОГ',
        spin: 'ЗАВЪРТИ',
        stop: 'СТОП',
        auto: 'АВТО ×10',
        refill: 'НОВИ ЖЕТОНИ',
        ready: '{lines} линии · по {each} на линия',
        noWin: 'Няма печалба – опитай пак',
        lineWin: 'Линия {line}: {count} × {symbol} · +{win}',
        manyWins: '{lines} линии печелят · +{win}',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ пълни банката с 1000',
        bigWin: 'Голяма печалба!',
        symbols: ['Череши', 'Лимон', 'Камбана', 'Звезда', 'Диамант', 'Корона'],
    },
};
