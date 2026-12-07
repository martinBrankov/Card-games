import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Плинко“: texts (Bulgarian), the first risk (a level of the menu), the asset pack. */
export interface PlinkoConfig extends PuzzleConfig {
    /** How many balls „Авто“ drops, and how far apart, ms. */
    auto: { balls: number; everyMs: number };
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        bet: string;
        drop: string;
        auto: string;
        refill: string;
        broke: string;
        brokeDetails: string;
        bigWin: string;
    };
}

export const DEFAULT_PLINKO_CONFIG: PlinkoConfig = {
    level: 'medium',
    assetPack: 'gold',
    auto: { balls: 10, everyMs: 260 },
    texts: {
        title: 'ПЛИНКО',
        menu: { title: 'Плинко', newGame: 'Риск', rules: 'Правила', back: 'Назад' },
        levels: { low: 'Нисък', medium: 'Среден', high: 'Висок' },
        rules: [
            'Избери залог с „−“ и „+“ и пусни топче с „Пусни“ („Авто“ пуска 10).',
            'Топчето пада през пироните в слот: печелиш залога по числото на слота.',
            'Рискът сменя числата: при висок ръбовете дават много, а средата – почти нищо.',
            'Банката се пази на устройството; свърши ли, „Нови жетони“ я пълни с 1000.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        bet: 'ЗАЛОГ',
        drop: 'ПУСНИ',
        auto: 'АВТО ×10',
        refill: 'НОВИ ЖЕТОНИ',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ пълни банката с 1000',
        bigWin: '×{multiplier}!',
    },
};
