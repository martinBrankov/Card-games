import type { CanastaRules, Seat } from './rules';

/** Input layer of „Канаста“: rules, names, texts (Bulgarian) and the asset pack. */
export interface CanastaConfig {
    rules: Partial<CanastaRules>;
    names: Record<Seat, string>;
    texts: {
        /** {hand} {you} {georgi} {target} */
        header: string;
        /** {name} {cards} */
        seatLabel: string;
        stock: string;
        pile: string;
        hints: {
            /** {min} – the first meld's minimum (when not yet laid). */
            draw: string;
            drawOpened: string;
            play: string;
            /** {min} */
            playFirst: string;
            choose: string;
            refused: string;
            /** {name} */
            botTurn: string;
            handOver: string;
            gameOver: string;
        };
        actions: { meld: string; discard: string; next: string; newGame: string };
        result: {
            /** {name} */
            out: string;
            stockGone: string;
            /** {name} {total} {melds} {canastas} {red} {hand} */
            line: string;
            won: string;
            lost: string;
        };
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
    };
    assetPack: string;
}

export const DEFAULT_CANASTA_CONFIG: CanastaConfig = {
    rules: {},
    names: { you: 'Ти', georgi: 'Георги' },
    texts: {
        header: 'Ръка {hand} · Ти {you} · Георги {georgi} · до {target}',
        seatLabel: '{name} · {cards}',
        stock: 'Тесте',
        pile: 'Купчина',
        hints: {
            draw: 'Тегли 2 от тестето – или вземи купчината с 2 еднакви (първа комбинация поне {min})',
            drawOpened: 'Тегли 2 от тестето – или вземи купчината с 2 карти като горната',
            play: 'Избери карти: нова комбинация, докосни своя комбинация, или хвърли една',
            playFirst: 'Първата комбинация трябва да е поне {min} точки',
            choose: 'Избрани {n}',
            refused: 'Не става – виж правилата',
            botTurn: '{name} мисли…',
            handOver: 'Ръката свърши',
            gameOver: 'Играта свърши',
        },
        actions: { meld: 'Нова комбинация', discard: 'Хвърли', next: 'Следваща ръка', newGame: 'Нова игра' },
        result: {
            out: '{name} излезе!',
            stockGone: 'Тестето свърши',
            line: '{name} {total}: подредени {melds}, канасти {canastas}, тройки {red}, в ръка −{hand}',
            won: 'Ти печелиш играта!',
            lost: 'Георги печели играта',
        },
        menu: { title: 'Канаста', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        rules: [
            'Ти срещу Георги, две тестета (двойките са жокери), по 15 карти. На ход теглиш 2 карти или взимаш цялата купчина, подреждаш и хвърляш една.',
            'Комбинация: 3+ карти от един ранг (4 – А), поне 2 истински, жокерите не повече от истинските и най-много 3. Седем карти са канаста: чиста 500, с жокер 300.',
            'Първата комбинация в ръката трябва да е поне 50 точки (под 0 – 15, от 1500 – 90).',
            'Купчината се взима с 2 истински карти като горната – те правят комбинация с нея. Черна тройка я спира.',
            'Червените тройки отиват сами на масата (+100) и се заменят.',
            'Излизаш, когато имаш канаста и останеш без карти (+100). Точки: 2 и А – 20, K – 8 – 10, 7 – 4 – 5; подредените са за теб, останалите в ръка – срещу теб.',
            'Играта е до 2500 точки.',
        ].join('\n'),
    },
    assetPack: 'gold',
};
