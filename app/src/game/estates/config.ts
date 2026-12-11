import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Игра с имоти“: the names of the spaces, the cards' texts, the messages, Георги's pause. */
export interface EstatesConfig extends PuzzleConfig {
    botDelay: number;
    /** Band colours of the 8 pairs of towns. */
    groupColors: number[];
    texts: PuzzleTexts & {
        /** The 24 spaces from the start. */
        spaces: string[];
        /** The second line of the non-town spaces, by kind. */
        signs: { start: string; chance: string; tax: string; rest: string; fair: string; customs: string };
        /** The 10 „Късмет“ cards. */
        cards: string[];
        you: string;
        bot: string;
        round: string;
        roll: string;
        buy: string;
        skip: string;
        build: string;
        yourTurn: string;
        /** {name} {price} */
        offer: string;
        /** {who} {a} {b} {name} */
        rolled: string;
        passed: string;
        /** {price} */
        bought: string;
        /** {amount} {to} */
        paidRent: string;
        /** {amount} */
        paidTax: string;
        collected: string;
        /** {text} */
        card: string;
        /** {name} {houses} */
        built: string;
        sold: string;
        /** {name} {price} {rent} {owner} */
        info: string;
        free: string;
        botWho: string;
        youWho: string;
        houses: string;
        wonBankrupt: string;
        lostBankrupt: string;
        wonRounds: string;
        lostRounds: string;
        draw: string;
        /** {you} {bot} */
        finalWorth: string;
    };
}

export const DEFAULT_ESTATES_CONFIG: EstatesConfig = {
    level: 'medium',
    botDelay: 900,
    assetPack: 'gold',
    groupColors: [0x8b5a2b, 0x7ec8e3, 0xd36ba6, 0xe8873a, 0xd0403a, 0xe8c840, 0x3f9b5a, 0x2b4c9b],
    texts: {
        title: 'ИМОТИ',
        menu: { title: 'Игра с имоти', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Хвърляш два зара и обикаляш. Минеш ли през СТАРТ, взимаш 200.',
            'Свободен град можеш да купиш. На чужд град плащаш наем: една десета от цената, двойно, ако собственикът има и двата града от цвета.',
            'Имаш ли двата града от един цвят – докосни град и „Построй“ (преди хвърлянето): до 3 къщи, равномерно; наемът става ×5, ×15, ×35.',
            'КЪСМЕТ тегли карта. ДАНЪК (100) и МИТНИЦА (50) отиват в касата, а който стъпи на ПАНАИР, я взима.',
            'Не стигнат ли парите, продаваш къщи и градове наполовина; фалиралият губи. След 30 кръга печели по-богатият (пари, градове, къщи).',
        ].join('\n'),
        spaces: ['СТАРТ', 'Лом', 'КЪСМЕТ', 'Видин', 'Враца', 'ДАНЪК', 'ПОЧИВКА', 'Плевен', 'Ловеч', 'Габрово', 'КЪСМЕТ', 'Търново', 'ПАНАИР', 'Русе', 'Шумен', 'Варна', 'ДАНЪК', 'Бургас', 'МИТНИЦА', 'Сливен', 'Ямбол', 'Пловдив', 'Хасково', 'София'],
        signs: { start: '+200', chance: '?', tax: '−100', rest: '☕', fair: 'каса', customs: '−50' },
        cards: [
            'Наследство от леля: +150',
            'Глоба за превишена скорост: −60',
            'Ремонт на покривите: −40 за всяка къща',
            'Към СТАРТ (+200)',
            'Три полета назад',
            'Рожден ден: другият ти дава 50',
            'Печеливш билет: +80',
            'Застраховка: −90',
            'Към ПАНАИРА',
            'Дивидент: +50',
        ],
        you: 'ТИ',
        bot: 'ГЕОРГИ',
        round: 'КРЪГ',
        roll: 'ХВЪРЛИ',
        buy: 'КУПИ',
        skip: 'НЕ',
        build: 'ПОСТРОЙ',
        yourTurn: 'Твой ред – хвърли заровете',
        offer: '{name} е свободен – купуваш ли го за {price}?',
        rolled: '{who} {a}+{b} → {name}',
        passed: '+200 от старта',
        bought: 'купи за {price}',
        paidRent: 'наем {amount} на {to}',
        paidTax: 'плати {amount}',
        collected: '+{amount}',
        card: '„{text}“',
        built: 'къща в {name} ({houses})',
        sold: 'продаде {name}',
        info: '{name} · цена {price} · наем {rent} · {owner}',
        free: 'свободен',
        botWho: 'Георги',
        youWho: 'Ти',
        houses: 'къщи',
        wonBankrupt: 'Георги фалира – победа!',
        lostBankrupt: 'Фалира…',
        wonRounds: 'По-богат си – победа!',
        lostRounds: 'Георги е по-богат',
        draw: 'Равни по богатство',
        finalWorth: 'ти {you} · Георги {bot}',
    },
};
