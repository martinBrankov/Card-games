import type { HoldemRules } from './rules';

/** Input layer of the Texas Hold'em game: rules, texts and the asset pack. */
export interface HoldemConfig {
    rules: Partial<HoldemRules>;
    /** Names of the four seats: you, west, north, east. */
    names: [string, string, string, string];
    currency: string;
    texts: {
        title: string;
        subtitle: string;
        deck: string;
        discard: string;
        pot: string;
        actions: { fold: string; check: string; call: string; raise: string; allIn: string; next: string; newGame: string };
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

export const DEFAULT_HOLDEM_CONFIG: HoldemConfig = {
    rules: {},
    names: ['Ти', 'Георги', 'Иван', 'Елена'],
    currency: '€',
    texts: {
        title: 'Тексас холдем',
        subtitle: 'Без лимит · блайндове 10 / 20',
        deck: 'Тесте',
        discard: 'Изиграни',
        pot: 'Пот',
        actions: { fold: 'Пас', check: 'Чек', call: 'Изравни', raise: 'Вдигни', allIn: 'Ол-ин', next: 'Нова ръка', newGame: 'Нова игра' },
        status: { fold: 'пас', check: 'чек', call: 'изравни', raise: 'вдига', allIn: 'ол-ин', smallBlind: 'малък блайнд', bigBlind: 'голям блайнд' },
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
