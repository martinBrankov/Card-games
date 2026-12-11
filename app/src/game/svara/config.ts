import type { Category, Seat, SvaraRules } from './rules';

/** Input layer of „Свара“: rules, names, texts (Bulgarian) and the asset pack. */
export interface SvaraConfig {
    rules: Partial<SvaraRules>;
    names: Record<Seat, string>;
    texts: {
        title: string;
        subtitle: string;
        /** Chips: „190 чипа“. */
        chips: (amount: number) => string;
        pot: string;
        stages: { bet: string; showdown: string; svara: string };
        hints: { yourBet: string; botTurn: (name: string) => string; won: string; lost: string; folded: string; svara: string; rules: string };
        actions: { check: string; bet: (amount: number) => string; call: (amount: number) => string; raise: (to: number) => string; fold: string; next: string; svara: string; newGame: string };
        /** Short speech under a seat. */
        says: { check: string; bet: (amount: number) => string; call: string; raise: (to: number) => string; fold: string };
        /** The points under a shown hand: „29 точки“, „Три седмици · 34“. */
        points: (points: number, category: Category) => string;
        result: { win: (chips: number) => string; lose: (name: string) => string; byFold: string; svara: (names: string) => string; svaraSub: string; gameWon: string; gameLost: string; gameHint: string };
        dealer: string;
    };
    assetPack: string;
}

const CATEGORY: Record<Category, string> = { suit: '', twoAces: 'Две аса', jokerPair: 'С жокера', three: 'Тройка', threeAces: 'Три аса', threeSevens: 'Три седмици' };

export const DEFAULT_SVARA_CONFIG: SvaraConfig = {
    rules: {},
    names: { you: 'Ти', georgi: 'Георги', maria: 'Мария' },
    texts: {
        title: 'СВАРА',
        subtitle: 'Три карти · най-много точки',
        chips: (n) => `${n.toLocaleString('bg-BG')} чипа`,
        pot: 'Пот',
        stages: { bet: 'Залагане', showdown: 'Разкриване', svara: 'Свара!' },
        hints: {
            yourBet: 'Твой ход',
            botTurn: (name) => `${name} мисли…`,
            won: 'Ти взе пота',
            lost: 'Потът отива при друг',
            folded: 'Ти се отказа',
            svara: 'Равни точки – свара за целия пот',
            rules: 'Боя: сбор · 2 аса 22 · 7♣ е жокер 11 · 3 седмици 34',
        },
        actions: {
            check: 'Пас',
            bet: (n) => `Заложи ${n}`,
            call: (n) => `Плати ${n}`,
            raise: (n) => `Вдигни до ${n}`,
            fold: 'Откажи се',
            next: 'Следваща ръка',
            svara: 'Играй сварата',
            newGame: 'Нова игра',
        },
        says: { check: 'Пас', bet: (n) => `Залог ${n}`, call: 'Плаща', raise: (n) => `Вдига до ${n}`, fold: 'Отказва се' },
        points: (points, category) => (CATEGORY[category] ? `${CATEGORY[category]} · ${points}` : `${points} точки`),
        result: {
            win: (n) => `Печелиш ${n} чипа!`,
            lose: (name) => `${name} печели`,
            byFold: 'Другите се отказаха',
            svara: (names) => `Свара: ${names}`,
            svaraSub: 'Равните играят нова ръка за пота',
            gameWon: 'Ти спечели играта!',
            gameLost: 'Играта приключи',
            gameHint: 'Започни нова игра',
        },
        dealer: 'Раздава',
    },
    assetPack: 'gold',
};
