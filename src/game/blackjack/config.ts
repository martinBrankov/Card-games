import type { BlackjackRules, Outcome } from './rules';

/** Input layer of the blackjack game: rules, texts and the asset pack. */
export interface BlackjackConfig {
    rules: Partial<BlackjackRules>;
    playerName: string;
    currency: string;
    texts: {
        title: string;
        subtitle: string;
        dealer: string;
        shoe: string;
        discard: string;
        actions: { deal: string; hit: string; stand: string; double: string; next: string; newGame: string };
        /** Banner title per outcome. */
        outcomes: Record<Outcome, string>;
        bankrupt: string;
        bankruptHint: string;
        /** Small status under the player's avatar. */
        bust: string;
        blackjack: string;
    };
    /** Asset pack to load (a folder in public/asset-packs). Another pack reskins the table. */
    assetPack: string;
}

export const DEFAULT_BLACKJACK_CONFIG: BlackjackConfig = {
    rules: {},
    playerName: 'Ти',
    currency: '€',
    texts: {
        title: 'Блекджек плаща 3 към 2',
        subtitle: 'Крупието тегли до 16 и спира на 17',
        dealer: 'Крупие',
        shoe: 'Тесте',
        discard: 'Изиграни',
        actions: { deal: 'Раздай', hit: 'Още', stand: 'Стоп', double: 'Удвои', next: 'Нова ръка', newGame: 'Нова игра' },
        outcomes: {
            blackjack: 'Блекджек!',
            win: 'Печелиш!',
            dealerBust: 'Крупието изгоря!',
            push: 'Наравно',
            lose: 'Крупието печели',
            bust: 'Изгоря',
            dealerBlackjack: 'Крупието има блекджек',
        },
        bankrupt: 'Нямаш повече чипове',
        bankruptHint: 'Започни нова игра',
        bust: 'изгоря',
        blackjack: 'блекджек',
    },
    assetPack: 'green-classic',
};
