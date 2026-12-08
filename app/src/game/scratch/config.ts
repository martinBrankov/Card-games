import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Скратч“: texts (Bulgarian), the asset pack. */
export interface ScratchConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        price: string;
        buy: string;
        reveal: string;
        refill: string;
        ready: string;
        scratch: string;
        won: string;
        lost: string;
        legend: string;
        broke: string;
        brokeDetails: string;
        bigWin: string;
        symbols: string[];
    };
}

export const DEFAULT_SCRATCH_CONFIG: ScratchConfig = {
    level: '',
    assetPack: 'gold',
    texts: {
        title: 'СКРАТЧ',
        menu: { title: 'Скратч', newGame: 'Нов билет', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Избери цена на билета с „−“ и „+“ и го купи.',
            'Изтрий сребърното покритие с пръст – под него има шест символа. „Открий всичко“ ги показва наведнъж.',
            'Три еднакви символа печелят: детелина ×2, звезда ×4, камък ×10, златна монета ×50 (× цената на билета).',
            'Банката се пази на устройството; свърши ли, „Нови жетони“ я пълни с 1000.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        price: 'БИЛЕТ',
        buy: 'КУПИ БИЛЕТ',
        reveal: 'ОТКРИЙ ВСИЧКО',
        refill: 'НОВИ ЖЕТОНИ',
        ready: 'Купи билет и изтрий покритието',
        scratch: 'Изтрий с пръст · открити {open} от 6',
        won: 'Три × {symbol}! ×{multiplier} · +{win}',
        lost: 'Няма три еднакви – следващият!',
        legend: '3 еднакви: монета ×50 · камък ×10 · звезда ×4 · детелина ×2',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ пълни банката с 1000',
        bigWin: 'Печалба ×{multiplier}!',
        symbols: ['детелина', 'звезда', 'камък', 'монета'],
    },
};
