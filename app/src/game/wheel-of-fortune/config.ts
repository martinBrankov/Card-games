import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Колело на късмета“: texts (Bulgarian), the first risk (a level of the menu), the asset pack. */
export interface WheelConfig extends PuzzleConfig {
    /** How long the wheel turns, ms. */
    spinMs: number;
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        bet: string;
        spin: string;
        refill: string;
        ready: string;
        spinning: string;
        lost: string;
        won: string;
        broke: string;
        brokeDetails: string;
        bigWin: string;
    };
}

export const DEFAULT_WHEEL_CONFIG: WheelConfig = {
    level: 'medium',
    assetPack: 'gold',
    spinMs: 4600,
    texts: {
        title: 'КОЛЕЛО НА КЪСМЕТА',
        menu: { title: 'Колело на късмета', newGame: 'Риск', rules: 'Правила', back: 'Назад' },
        levels: { low: 'Нисък', medium: 'Среден', high: 'Висок' },
        rules: [
            'Избери залог с „−“ и „+“ и завърти колелото.',
            'Стрелката горе показва сектора: печелиш залога по числото му (×0 – губиш залога).',
            'Рискът сменя колелото: при нисък почти всичко печели малко, при висок повечето е ×0, но има ×10.',
            'Банката се пази на устройството; свърши ли, „Нови жетони“ я пълни с 1000.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        bet: 'ЗАЛОГ',
        spin: 'ЗАВЪРТИ',
        refill: 'НОВИ ЖЕТОНИ',
        ready: 'Завърти колелото!',
        spinning: 'Върти се…',
        lost: '×0 · без печалба',
        won: '×{multiplier} · +{win}',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ пълни банката с 1000',
        bigWin: 'Голяма печалба ×{multiplier}!',
    },
};
