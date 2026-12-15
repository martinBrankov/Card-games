import type { EndReason } from './types';
import type { Side, WarRules } from './rules';

/** Input layer of the War game: rules, texts and the asset pack. */
export interface WarConfig {
    rules: Partial<WarRules>;
    names: Record<Side, string>;
    texts: {
        title: string;
        subtitle: string;
        /** „25 карти в тестето“. */
        deckCount: (count: number) => string;
        /** „Резултат 3 : 5 · сравнения 12“. */
        score: (you: number, georgi: number, comparisons: number) => string;
        stake: (cards: number) => string;
        hints: { turn: string; war: (step: number, total: number) => string; reveal: string; busy: string };
        actions: { flip: string; war: string; newGame: string };
        war: { title: string; same: (rankName: string) => string };
        result: { won: (cards: number) => string; lost: (cards: number) => string; warWon: (cards: number) => string; warLost: (cards: number) => string };
        end: { win: string; lose: string; draw: string; reasons: Record<EndReason, (winner: Side | null) => string> };
        /** Names of ranks for the war banner (2 → „двойки“). */
        ranks: Record<string, string>;
    };
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
}

export const DEFAULT_WAR_CONFIG: WarConfig = {
    rules: {},
    names: { you: 'Ти', georgi: 'Георги' },
    texts: {
        title: 'ВОЙНА',
        subtitle: 'По-старшата карта взима всичко',
        deckCount: (n) => `${n} ${n === 1 ? 'карта' : 'карти'} в тестето`,
        score: (a, b, n) => `Резултат ${a} : ${b} · сравнения ${n}`,
        stake: (n) => `На масата: ${n} ${n === 1 ? 'карта' : 'карти'}`,
        hints: {
            turn: 'Твой ход · Докосни тестето или бутона',
            war: (step, total) => `Война · Закрита карта ${step} от ${total}`,
            reveal: 'Война · Обърни решаващата карта',
            busy: 'Георги играе…',
        },
        actions: { flip: 'Обърни карта', war: 'Постави закрита карта', newGame: 'Нова игра' },
        war: { title: 'Война!', same: (r) => `И двете карти са ${r}.` },
        result: {
            won: (n) => `Печелиш ${n} ${n === 1 ? 'карта' : 'карти'}`,
            lost: (n) => `Георги взима ${n} ${n === 1 ? 'карта' : 'карти'}`,
            warWon: (n) => `Печелиш войната: ${n} карти`,
            warLost: (n) => `Георги печели войната: ${n} карти`,
        },
        end: {
            win: 'Ти спечели!',
            lose: 'Георги спечели',
            draw: 'Равна партия',
            reasons: {
                empty: (w) => (w === 'you' ? 'Георги остана без карти.' : 'Ти остана без карти.'),
                shortage: (w) => (w === 'you' ? 'Георги няма карти за война.' : 'Ти нямаш карти за война.'),
                bothShort: () => 'И двамата нямате карти за война.',
                limit: () => 'Достигнат е лимитът от сравнения без победител.',
            },
        },
        ranks: { '2': 'двойки', '3': 'тройки', '4': 'четворки', '5': 'петици', '6': 'шестици', '7': 'седмици', '8': 'осмици', '9': 'деветки', '10': 'десетки', J: 'вальота', Q: 'дами', K: 'попове', A: 'аса' },
    },
    assetPack: 'gold',
};
