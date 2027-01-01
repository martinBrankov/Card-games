import type { HeartsRules, PassDirection, Seat } from './rules';

/** Input layer of „Сърца“: rules, names, texts (Bulgarian) and the asset pack. */
export interface HeartsConfig {
    rules: Partial<HeartsRules>;
    names: Record<Seat, string>;
    texts: {
        /** Where the three cards go. */
        directions: Record<PassDirection, string>;
        /** A seat's label: {name} {points}. */
        seatLabel: string;
        hints: {
            /** {hand} {direction} */
            pass: string;
            /** {hand} – a hand without passing. */
            noPass: string;
            /** {direction} {n} – chosen so far. */
            passCount: string;
            /** {cards} */
            received: string;
            lead: string;
            leadTwo: string;
            follow: string;
            /** {name} */
            botTurn: string;
            broken: string;
            handOver: string;
            gameOver: string;
        };
        actions: { pass: string; next: string; newGame: string };
        /** {points} – said by the seat that took a trick with points. */
        trickPoints: string;
        result: {
            /** {points} – your points this hand; {total} */
            hand: string;
            /** {name} */
            moon: string;
            won: string;
            /** {names} */
            lost: string;
            /** {list} – everybody's totals */
            totals: string;
        };
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
    };
    assetPack: string;
}

export const DEFAULT_HEARTS_CONFIG: HeartsConfig = {
    rules: {},
    names: { south: 'Ти', west: 'Георги', north: 'Иван', east: 'Мария' },
    texts: {
        directions: { left: 'наляво', right: 'надясно', across: 'отсреща', none: '' },
        seatLabel: '{name} · {points}',
        hints: {
            pass: 'Ръка {hand} · избери 3 карти за подаване {direction}',
            noPass: 'Ръка {hand} · без подаване',
            passCount: 'Подаваш {direction} · избрани {n} от 3',
            received: 'Получи: {cards}',
            lead: 'Твой ход – водиш',
            leadTwo: 'Твой ход – започни с 2♣',
            follow: 'Твой ход – докосни карта два пъти',
            botTurn: '{name} мисли…',
            broken: 'Купите са разбити',
            handOver: 'Ръката свърши',
            gameOver: 'Играта свърши',
        },
        actions: { pass: 'Подай 3 карти', next: 'Следваща ръка', newGame: 'Нова игра' },
        trickPoints: '+{points} ♥',
        result: {
            hand: 'Тази ръка: {points} · общо {total}',
            moon: '{name} взе всичко – по 26 на останалите!',
            won: 'Ти печелиш играта!',
            lost: 'Печели {names}',
            totals: '{list}',
        },
        menu: { title: 'Сърца', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        rules: [
            'Четирима, по 13 карти. Всяка купа носи 1 точка, дамата пика – 13. Целта е да събереш най-малко точки.',
            'Преди ръката подаваш 3 карти: наляво, надясно, отсреща; всяка четвърта ръка – без подаване.',
            'Започва този с 2♣. Трябва да играеш от боята, с която се води; ако нямаш – каквато искаш (но в първата взятка без купи и дама пика).',
            'Купа не се води, докато купите не са разбити (някой е хвърлил купа), освен ако имаш само купи.',
            'Най-голямата карта от водената боя взима взятката и води следващата.',
            'Който вземе всички 26 точки („удар в луната“), получава 0, а всеки друг – 26.',
            'Играта свършва, когато някой стигне 100 точки; печели този с най-малко.',
        ].join('\n'),
    },
    assetPack: 'gold',
};
