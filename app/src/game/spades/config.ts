import type { Seat, SpadesRules, Team } from './rules';

/** Input layer of „Пика“: rules, names, texts (Bulgarian) and the asset pack. */
export interface SpadesConfig {
    rules: Partial<SpadesRules>;
    names: Record<Seat, string>;
    teams: Record<Team, string>;
    texts: {
        /** {hand} {us} {them} */
        header: string;
        /** A seat's label while playing: {name} {tricks} {bid}. */
        seatPlaying: string;
        nil: string;
        hints: {
            bidOnline: string;
            /** {n} – the suggested bid. */
            bid: string;
            /** {name} */
            botBid: string;
            lead: string;
            follow: string;
            botTurn: string;
            broken: string;
            handOver: string;
            gameOver: string;
        };
        actions: { minus: string; plus: string; bid: string; nilBid: string; next: string; newGame: string };
        /** Said by a bot: {n} / nil. */
        says: { bid: string; nil: string };
        result: {
            /** {team} {bid} {tricks} {points} */
            team: string;
            nilMade: string;
            nilLost: string;
            bags: string;
            /** {team} */
            won: string;
            lost: string;
        };
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
    };
    assetPack: string;
}

export const DEFAULT_SPADES_CONFIG: SpadesConfig = {
    rules: {},
    names: { south: 'Ти', west: 'Георги', north: 'Иван', east: 'Мария' },
    teams: { us: 'Ние', them: 'Те' },
    texts: {
        header: 'Ръка {hand} · Ние {us} · Те {them}',
        seatPlaying: '{name} · {tricks}/{bid}',
        nil: 'нула',
        hints: {
            bid: 'Колко взятки ще вземеш? (0 = нула; съвет: {n})',
            bidOnline: 'Колко взятки ще вземеш? (0 = нула)',
            botBid: '{name} обявява…',
            lead: 'Твой ход – водиш',
            follow: 'Твой ход – докосни карта два пъти',
            botTurn: '{name} мисли…',
            broken: 'Пиката е разбита',
            handOver: 'Ръката свърши',
            gameOver: 'Играта свърши',
        },
        actions: { minus: '−', plus: '+', bid: 'Обяви {n}', nilBid: 'Обяви нула', next: 'Следваща ръка', newGame: 'Нова игра' },
        says: { bid: '{n}', nil: 'Нула!' },
        result: {
            team: '{team}: обявени {bid}, взети {tricks} → {points}',
            nilMade: 'нулата мина',
            nilLost: 'нулата падна',
            bags: '10 излишни −100',
            won: 'Ти и Иван печелите!',
            lost: 'Георги и Мария печелят',
        },
        menu: { title: 'Пика', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        rules: [
            'Двама срещу двама: ти и Иван (отсреща) срещу Георги и Мария. По 13 карти.',
            'Всеки обявява колко взятки ще вземе (0 = „нула“: обещаваш да не вземеш нито една). Обявите на двамата се събират.',
            'Играеш от водената боя, ако имаш; иначе каквото искаш. Пиката винаги е коз и бие всичко. Пика не се води, докато не е разбита.',
            'Изпълнена обява: 10 точки на обявена взятка + 1 за всяка излишна. Неизпълнена: −10 на обявена взятка.',
            'Нула: +100, ако играчът не вземе взятка, −100 ако вземе. Всеки 10 излишни взятки струват −100.',
            'Печели отборът, който стигне 300 точки (а пада този на −200).',
        ].join('\n'),
    },
    assetPack: 'gold',
};
