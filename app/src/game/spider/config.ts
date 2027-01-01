import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Паяк“: texts (Bulgarian) and the asset pack. The menu's levels are one, two or four suits. */
export interface SpiderConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        /** {n} */
        score: string;
        moves: string;
        /** {time} */
        time: string;
        hint: string;
        dealHint: string;
        fillFirst: string;
        stockEmpty: string;
        noMoves: string;
        /** The game is over: no move leads anywhere. */
        stuck: string;
        stuckDetails: string;
        /** A run went off the table. */
        run: string;
        undo: string;
        hintButton: string;
        /** {n} – the deals left. */
        deal: string;
        won: string;
        /** {moves} {time} {score} {best} */
        wonDetails: string;
    };
}

export const DEFAULT_SPIDER_CONFIG: SpiderConfig = {
    level: 'one',
    assetPack: 'gold',
    texts: {
        title: 'ПАЯК',
        menu: { title: 'Паяк', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { one: 'една боя', two: 'две бои', four: 'четири бои' },
        rules: [
            'Две тестета (104 карти) в десет колони. Подреди осем пълни поредици от поп до асо в една боя – всяка изчезва от масата сама.',
            'Карта ляга върху една с едно по-голяма, от която и да е боя. Заедно се местят само карти от една боя, подредени надолу.',
            'Празна колона приема всяка карта или поредица.',
            'Тестето горе вляво раздава по една карта на всяка колона (5 пъти) – само когато няма празна колона.',
            'Плъзни карта или поредица, или я докосни – отива където става (първо върху своята боя).',
            'Точки: 500 в началото, −1 за всеки ход, +100 за всяка пълна поредица.',
            'Една боя е най-лесно, четири бои – най-трудно.',
        ].join('\n'),
        score: 'ТОЧКИ {n}',
        moves: 'ХОДОВЕ {n}',
        time: 'ВРЕМЕ {time}',
        hint: 'Плъзни поредица от една боя или докосни карта',
        dealHint: 'Раздай нов ред от тестето',
        fillFirst: 'Първо запълни празните колони',
        stockEmpty: 'Тестето свърши',
        noMoves: 'Няма полезен ход – „Върни“ или нова игра от менюто',
        stuck: 'Няма повече ходове',
        stuckDetails: '„Върни“ или нова игра',
        run: 'Пълна поредица – +100!',
        undo: '↶ ВЪРНИ',
        hintButton: 'ПОДСКАЗКА',
        deal: 'РАЗДАЙ · {n}',
        won: 'Паякът е подреден!',
        wonDetails: '{moves} хода · {time} · {score} точки · рекорд {best}',
    },
};
