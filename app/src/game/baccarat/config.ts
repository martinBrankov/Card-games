import type { BaccaratRules, BetSide, Winner } from './rules';

/** Input layer of the baccarat game: rules, texts and the asset pack. */
export interface BaccaratConfig {
    rules: Partial<BaccaratRules>;
    texts: {
        title: string;
        subtitle: string;
        dealer: string;
        shoe: string;
        discard: string;
        player: string;
        banker: string;
        /** Radio labels: name + net odds. */
        sides: Record<BetSide, string>;
        /** Names in sentences. */
        sideNames: Record<BetSide, string>;
        noChoice: string;
        /** `{side}` and `{amount}` are replaced. */
        chosen: string;
        balance: string;
        actions: { deal: string; next: string; newGame: string };
        /** Banner title per winner; `{a}` and `{b}` are the winning and the losing total. */
        results: Record<Winner, string>;
        returned: string;
        bankrupt: string;
        bankruptHint: string;
    };
    assetPack: string;
}

export const DEFAULT_BACCARAT_CONFIG: BaccaratConfig = {
    rules: {},
    texts: {
        title: 'Бакара',
        subtitle: 'Punto Banco · 8 тестета',
        dealer: 'Дилър',
        shoe: 'Тесте',
        discard: 'Изиграни',
        player: 'Играч',
        banker: 'Банкер',
        sides: { player: 'Играч 1:1', banker: 'Банкер 0,95:1', tie: 'Равенство 8:1' },
        sideNames: { player: 'Играч', banker: 'Банкер', tie: 'Равенство' },
        noChoice: 'Избери залог',
        chosen: 'Залог: {side} · {amount}',
        balance: 'Баланс',
        actions: { deal: 'Раздай', next: 'Следващ рунд', newGame: 'Нова игра' },
        results: { player: 'Играч печели · {a}–{b}', banker: 'Банкер печели · {a}–{b}', tie: 'Равенство · {a}–{b}' },
        returned: 'Залогът е върнат',
        bankrupt: 'Недостатъчно чипове',
        bankruptHint: 'Започни нова игра',
    },
    assetPack: 'gold',
};
