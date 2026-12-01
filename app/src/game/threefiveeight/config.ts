import type { PlayingCardAssets, Suit } from '../../components';
import type { Seat, ThreeFiveEightRules } from './rules';

/** Input layer of 3-5-8: rules, names, texts, card look and the asset pack. */
export interface ThreeFiveEightConfig {
    rules: Partial<ThreeFiveEightRules>;
    names: Record<Seat, string>;
    texts: {
        title: string;
        subtitle: string;
        suits: Record<Suit, string>;
        noTrumps: string;
        /** On the dealer's portrait when there are no trumps. */
        noTrumpsMark: string;
        buttons: { confirm: string; nextHand: string; newMatch: string };
        /** `{name}`: who gets the card. */
        giveHint: string;
        trumpHint: string;
        /** The kitty above your hand: title and how to swap. */
        kittyHint: { title: string; subtitle: string };
        /** A card you got / you got back: `{from}`, `{to}`, `{given}`, `{returned}`. */
        receiveHint: { title: string; subtitle: string };
        returnedHint: { title: string; subtitle: string };
        playHint: string;
        /** Bubble of a bot that gives / lays down / chooses. */
        gives: string;
        laysDown: string;
        trump: string;
        /** `{from}`, `{to}`, `{given}`, `{returned}`. */
        dealer: string;
        handOver: string;
        /** `{names}` of the winners. */
        matchWon: string;
        matchLost: string;
        scoreTitle: string;
        total: string;
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
    };
    cards: Partial<PlayingCardAssets>;
    assetPack: string;
}

export const DEFAULT_THREE_FIVE_EIGHT_CONFIG: ThreeFiveEightConfig = {
    rules: {},
    names: { south: 'Вие', east: 'Елена', west: 'Георги' },
    texts: {
        title: '3 · 5 · 8',
        subtitle: 'Трима · 9 раздавания',
        suits: { S: '♠', H: '♥', D: '♦', C: '♣' },
        noTrumps: 'Без коз',
        noTrumpsMark: 'БК',
        buttons: { confirm: 'Потвърди', nextHand: 'Следващо раздаване', newMatch: 'Нова игра' },
        giveHint: 'Дай карта на {name}: докосни я 2 пъти',
        trumpHint: 'Вие раздавате: изберете коз',
        kittyHint: { title: 'Талонът', subtitle: 'Карта горе + карта от ръката = размяна. После „Потвърди“' },
        receiveHint: { title: '{from} ви даде {given}', subtitle: 'Връщате {returned} – най-силната от боята' },
        returnedHint: { title: '{to} ви върна {returned}', subtitle: '„Потвърди“ и картата влиза в ръката' },
        playHint: 'Карта се играе с 2 докосвания',
        gives: 'Давам карта',
        laysDown: 'Свалих',
        trump: 'Коз',
        dealer: 'Р',
        handOver: 'Раздаването свърши',
        matchWon: 'Печелите играта!',
        matchLost: 'Печели {names}',
        scoreTitle: 'Над / под задачата',
        total: 'Общо',
        menu: { title: '3 · 5 · 8', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        rules: [
            'Трима играчи, 52 карти, асото е най-силно. По 16 карти, 4 в талона.',
            'Задачи: раздаващият взима 8 ръце, следващият 5, третият 3.',
            'Талонът (4 карти) стои на масата с гръб. Раздаващият обявява коз или без коз и разменя карти от ръката си с картите от талона; свалените 4 не се показват.',
            'Отговаря се на боята; ако нямате – каквото искате. Взима най-високият коз или най-високата карта от боята.',
            'Точки: взети ръце минус задачата.',
            'От второто раздаване: който е бил над задачата, дава по карта за всяка ръка отгоре на онзи, който е бил под; той връща най-силната си карта от същата боя.',
            'Играта е 9 раздавания; печели този с най-много точки.',
        ].join('\n'),
    },
    cards: { paper: 0xf6eedb, border: 0xb8a582, court: 0xf0dca6, red: 0xb3261e, black: 0x1d1a16 },
    assetPack: 'gold',
};
