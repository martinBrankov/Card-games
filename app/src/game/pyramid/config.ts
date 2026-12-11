import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Пирамида“: texts (Bulgarian) and the asset pack. The menu's levels are how often the stock goes round. */
export interface PyramidConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        /** {n} */
        left: string;
        stock: string;
        /** {time} */
        time: string;
        hint: string;
        drawHint: string;
        /** {n} – a free card chosen, needs its pair. */
        chosen: string;
        noPasses: string;
        undo: string;
        hintButton: string;
        draw: string;
        stuck: string;
        stuckDetails: string;
        won: string;
        /** {moves} {time} {best} */
        wonDetails: string;
    };
}

export const DEFAULT_PYRAMID_CONFIG: PyramidConfig = {
    level: 'medium',
    assetPack: 'gold',
    texts: {
        title: 'ПИРАМИДА',
        menu: { title: 'Пирамида', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'тестето без край', medium: 'тестето 3 пъти', hard: 'тестето 1 път' },
        rules: [
            'Махни всичките 28 карти от пирамидата.',
            'Две открити карти, които правят 13, излизат заедно: А = 1, J = 11, Q = 12 (А + Q, 2 + J, 3 + 10, 4 + 9, 5 + 8, 6 + 7). Попът излиза сам.',
            'Открита е карта, върху която не лежи карта от долния ред. Горната карта до тестето също е открита.',
            'Докосни две карти една след друга (или плъзни едната върху другата). Тестето обръща по една карта.',
            'Тестето може да се обиколи без край (Лесно), три пъти (Средно) или веднъж (Трудно).',
            '„Върни“ връща хода, „Подсказка“ показва двойка.',
        ].join('\n'),
        left: 'ПИРАМИДА {n}',
        stock: 'ТЕСТЕ {n}',
        time: 'ВРЕМЕ {time}',
        hint: 'Две открити карти за 13 – докосни ги; попът излиза сам',
        drawHint: 'Обърни карта от тестето',
        chosen: 'Търси карта за {n} – двете правят 13',
        noPasses: 'Тестето свърши',
        undo: '↶ ВЪРНИ',
        hintButton: 'ПОДСКАЗКА',
        draw: 'ОБЪРНИ',
        stuck: 'Няма повече ходове',
        stuckDetails: '„Върни“ или нова игра от менюто',
        won: 'Пирамидата падна!',
        wonDetails: '{moves} хода · {time} · рекорд {best}',
    },
};
