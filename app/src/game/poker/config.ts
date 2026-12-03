import type { Category, PokerRules, Seat } from './rules';

/** Input layer of the poker game: rules, texts and the asset pack. */
export interface PokerConfig {
    rules: Partial<PokerRules>;
    names: Record<Seat, string>;
    texts: {
        title: string;
        subtitle: string;
        /** Chips: „190 чипа“. */
        chips: (amount: number) => string;
        pot: string;
        stages: { bet1: string; draw: string; bet2: string; showdown: string; waiting: string };
        hints: { yourBet: string; yourDraw: string; botTurn: (name: string) => string; won: string; lost: string; folded: string };
        actions: {
            check: string;
            bet: (amount: number) => string;
            call: (amount: number) => string;
            raise: (to: number) => string;
            fold: string;
            swap: (count: number) => string;
            keep: string;
            next: string;
            newGame: string;
        };
        /** Short speech under a seat. */
        says: { check: string; bet: (amount: number) => string; call: string; raise: (to: number) => string; fold: string; swap: (count: number) => string; keep: string };
        categories: Record<Category, string>;
        result: { win: (chips: number) => string; split: (chips: number) => string; lose: (name: string) => string; byFold: string; gameWon: string; gameLost: string; gameHint: string };
        dealer: string;
    };
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
}

export const DEFAULT_POKER_CONFIG: PokerConfig = {
    rules: {},
    names: { you: 'Ти', georgi: 'Георги', elena: 'Елена' },
    texts: {
        title: 'ПОКЕР',
        subtitle: 'Пет карти · една смяна',
        chips: (n) => `${n.toLocaleString('bg-BG')} чипа`,
        pot: 'Пот',
        stages: { bet1: 'Първо залагане', draw: 'Смяна на карти', bet2: 'Второ залагане', showdown: 'Разкриване', waiting: 'Раздаване' },
        hints: {
            yourBet: 'Твой ход',
            yourDraw: 'Твой ход · Избери до 3 карти',
            botTurn: (name) => `${name} мисли…`,
            won: 'Ти взе пота',
            lost: 'Потът отива при друг',
            folded: 'Ти се отказа',
        },
        actions: {
            check: 'Пас',
            bet: (n) => `Заложи ${n}`,
            call: (n) => `Плати ${n}`,
            raise: (n) => `Вдигни до ${n}`,
            fold: 'Откажи се',
            swap: (n) => `Смени ${n} ${n === 1 ? 'карта' : 'карти'}`,
            keep: 'Запази картите',
            next: 'Следваща ръка',
            newGame: 'Нова игра',
        },
        says: {
            check: 'Пас',
            bet: (n) => `Залог ${n}`,
            call: 'Плаща',
            raise: (n) => `Вдига до ${n}`,
            fold: 'Отказва се',
            swap: (n) => `Смяна: ${n}`,
            keep: 'Запазва',
        },
        categories: {
            highCard: 'Висока карта',
            pair: 'Чифт',
            twoPair: 'Две двойки',
            threeOfAKind: 'Тройка',
            straight: 'Стрейт',
            flush: 'Флъш',
            fullHouse: 'Фул',
            fourOfAKind: 'Каре',
            straightFlush: 'Стрейт флъш',
        },
        result: {
            win: (n) => `Печелиш ${n} чипа!`,
            split: (n) => `Делиш пота: ${n} чипа`,
            lose: (name) => `${name} печели`,
            byFold: 'Другите се отказаха',
            gameWon: 'Ти спечели играта!',
            gameLost: 'Играта приключи',
            gameHint: 'Започни нова игра',
        },
        dealer: 'Раздава',
    },
    assetPack: 'gold',
};
