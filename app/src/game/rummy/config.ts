import type { RummyRules, Seat } from './rules';

/** Input layer of „Руми“: rules, names, texts (Bulgarian) and the asset pack. */
export interface RummyConfig {
    rules: Partial<RummyRules>;
    names: Record<Seat, string>;
    texts: {
        /** {hand} {you} {georgi} */
        header: string;
        stock: string;
        discard: string;
        hints: {
            draw: string;
            /** {points} – your deadwood now; {melds} – how many melds. */
            discard: string;
            /** {points} after throwing the chosen card. */
            chosen: string;
            /** {points} */
            canKnock: string;
            /** {name} */
            botTurn: string;
            /** {name} {card} */
            botTook: string;
            handOver: string;
            gameOver: string;
        };
        actions: { discard: string; knock: string; gin: string; next: string; newGame: string };
        result: {
            /** {name} */
            knock: string;
            gin: string;
            undercut: string;
            /** {name} {points} */
            scores: string;
            /** {k} {d} – the deadwood of the knocker and the defender after laying off */
            details: string;
            void: string;
            won: string;
            lost: string;
        };
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
    };
    assetPack: string;
}

export const DEFAULT_RUMMY_CONFIG: RummyConfig = {
    rules: {},
    names: { you: 'Ти', georgi: 'Георги' },
    texts: {
        header: 'Ръка {hand} · Ти {you} · Георги {georgi}',
        stock: 'Тесте',
        discard: 'Хвърлени',
        hints: {
            draw: 'Изтегли: докосни тестето или горната хвърлена карта',
            discard: 'Избери карта за хвърляне · неподредени {points}',
            chosen: 'Без нея остават {points} неподредени',
            canKnock: 'Можеш да почукаш – остават {points}',
            botTurn: '{name} мисли…',
            botTook: '{name} взе {card}',
            handOver: 'Ръката свърши',
            gameOver: 'Играта свърши',
        },
        actions: { discard: 'Хвърли', knock: 'Почукай', gin: 'Джин!', next: 'Следваща ръка', newGame: 'Нова игра' },
        result: {
            knock: '{name} почука',
            gin: 'Джин – {name} подреди всичко!',
            undercut: 'Подрязване!',
            scores: '{name} печели {points} точки',
            details: 'Неподредени: {k} срещу {d}',
            void: 'Тестето свърши – ничия',
            won: 'Ти печелиш играта!',
            lost: 'Георги печели играта',
        },
        menu: { title: 'Руми', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        rules: [
            'Ти срещу Георги, по 10 карти. На ход теглиш карта (от тестето или горната хвърлена) и хвърляш една.',
            'Подреждаш комбинации: три или четири еднакви карти или три и повече поредни от една боя (асото е най-малко).',
            'Неподредените карти са „дърва“: А = 1, 2 – 10 по номер, J, Q, K = 10. Картите ти се подреждат сами – комбинациите отпред.',
            'Когато неподредените ти без хвърлената карта са 10 или по-малко, можеш да почукаш. Без нито една – „Джин“.',
            'Противникът показва картите си и добавя каквото може към твоите комбинации. По-малко дърва печели разликата; при джин +25.',
            'Ако противникът има колкото теб или по-малко – подрязване: той печели разликата + 25.',
            'Играта е до 100 точки. Ако тестето свърши без почукване, ръката е ничия.',
        ].join('\n'),
    },
    assetPack: 'gold',
};
