import type { MacaoRules, Seat } from './rules';

/** Input layer of „Макао“: rules, names, texts (Bulgarian) and the asset pack. */
export interface MacaoConfig {
    rules: Partial<MacaoRules>;
    names: Record<Seat, string>;
    texts: {
        /** {round} {wins} */
        header: string;
        /** A seat's label: {name} {cards}. */
        seatLabel: string;
        stock: string;
        pile: string;
        suits: Record<string, string>;
        hints: {
            play: string;
            /** {n} */
            attack: string;
            skip: string;
            /** {rank} */
            demand: string;
            /** {suit} */
            suit: string;
            drawn: string;
            chooseSuit: string;
            chooseRank: string;
            /** {name} */
            botTurn: string;
            roundOver: string;
        };
        actions: { draw: string; drawN: string; stand: string; pass: string; noDemand: string; next: string };
        says: { macao: string; draws: string; stands: string };
        result: { won: string; lost: string; wins: string };
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
    };
    assetPack: string;
}

export const DEFAULT_MACAO_CONFIG: MacaoConfig = {
    rules: {},
    names: { south: 'Ти', west: 'Георги', north: 'Иван', east: 'Мария' },
    texts: {
        header: 'Рунд {round} · твоите победи: {wins}',
        seatLabel: '{name} · {cards}',
        stock: 'Тесте',
        pile: 'Купчина',
        suits: { S: '♠', H: '♥', D: '♦', C: '♣' },
        hints: {
            play: 'Твой ход – карта от същата боя или ранг (докосни два пъти)',
            attack: 'Атака: отговори с 2, 3 или поп ♥/♠ – или тегли {n}',
            skip: 'Четворка: отговори с 4 – или стой един ход',
            demand: 'Искане: {rank} – играй {rank} или вале, или тегли',
            suit: 'Асото иска {suit} – играй {suit} или асо',
            drawn: 'Изтеглената карта става – изиграй я или „Пас“',
            chooseSuit: 'Избери боя за асото',
            chooseRank: 'Какво иска валето?',
            botTurn: '{name} мисли…',
            roundOver: 'Рундът свърши',
        },
        actions: { draw: 'Тегли', drawN: 'Тегли {n}', stand: 'Стой', pass: 'Пас', noDemand: 'Нищо', next: 'Нов рунд' },
        says: { macao: 'Макао!', draws: 'Тегли {n}', stands: 'Стои' },
        result: { won: 'Ти излезе пръв!', lost: '{name} излезе пръв', wins: 'Победи: {list}' },
        menu: { title: 'Макао', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        rules: [
            'Четирима, по 5 карти. На ход играеш карта от същата боя или ранг като горната; ако нямаш – теглиш една (и ако става, можеш да я изиграеш).',
            '2 и 3: следващият тегли 2 / 3, освен ако отговори с атака (2, 3, поп купа или пика) – тогава се събират.',
            'Поп купа: следващият тегли 5. Поп пика: предишният тегли 5.',
            '4: следващият стои един ход, освен ако отговори с 4.',
            'Вале: искаш ранг (5 – 10) за една обиколка – всички играят този ранг или вале, или теглят.',
            'Асо: сменяш боята.',
            'С една карта в ръка се казва „Макао!“. Печели първият без карти.',
        ].join('\n'),
    },
    assetPack: 'gold',
};
