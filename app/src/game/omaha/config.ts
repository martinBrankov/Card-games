import type { OmahaRules } from './rules';

/** Input layer of the Pot-Limit Omaha game: rules, texts and the asset pack. */
export interface OmahaConfig {
    rules: Partial<OmahaRules>;
    /** Names of the three seats: you, Георги (top left), Елена (top right). */
    names: [string, string, string];
    currency: string;
    texts: {
        title: string;
        subtitle: string;
        pot: string;
        /** Street names above the board. */
        streets: { preflop: string; flop: string; turn: string; river: string; showdown: string };
        /** Lines under the pot: what the player has to pay, whose turn it is. */
        toCall: string;
        yourTurn: string;
        waiting: string;
        raiseTo: string;
        hint: string;
        pots: { main: string; side: string };
        refund: string;
        actions: { fold: string; check: string; call: string; raise: string; allIn: string; potMax: string; next: string; newGame: string };
        /** Status under a seat after its move. */
        status: { fold: string; check: string; call: string; raise: string; allIn: string; smallBlind: string; bigBlind: string };
        dealer: string;
        youWin: string;
        botWins: string;
        split: string;
        uncontested: string;
        wonGame: string;
        lostGame: string;
        newGameHint: string;
    };
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
}

export const DEFAULT_OMAHA_CONFIG: OmahaConfig = {
    rules: {},
    names: ['Ти', 'Георги', 'Елена'],
    currency: 'чипа',
    texts: {
        title: 'Омаха',
        subtitle: 'Pot-Limit · Блайндове 10 / 20',
        pot: 'Пот',
        streets: { preflop: 'Префлоп', flop: 'Флоп', turn: 'Търн', river: 'Ривър', showdown: 'Показване' },
        toCall: 'За плащане {n}',
        yourTurn: 'Твой ред',
        waiting: 'Чакай',
        raiseTo: 'Вдигане до',
        hint: 'Използвай 2 лични и 3 общи карти',
        pots: { main: 'Основен пот', side: 'Страничен пот' },
        refund: 'връщане',
        actions: { fold: 'Хвърли', check: 'Чек', call: 'Плати', raise: 'Вдигни', allIn: 'Ол-ин', potMax: 'Пот', next: 'Следваща ръка', newGame: 'Нова игра' },
        status: { fold: 'хвърли', check: 'чек', call: 'плати', raise: 'вдига до', allIn: 'ол-ин', smallBlind: 'малък блайнд', bigBlind: 'голям блайнд' },
        dealer: 'Д',
        youWin: 'Печелиш!',
        botWins: '{name} печели',
        split: 'Потът се дели',
        uncontested: 'всички пасуваха',
        wonGame: 'Победа! Всички чипове са твои',
        lostGame: 'Нямаш повече чипове',
        newGameHint: 'Започни нова игра',
    },
    assetPack: 'gold',
};
