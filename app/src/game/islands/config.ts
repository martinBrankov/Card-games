import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Мостове между острови“: texts and the asset pack. */
export interface IslandsConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        done: string;
        time: string;
        undo: string;
        reset: string;
        hint: string;
        newGame: string;
        start: string;
        picked: string;
        blocked: string;
        /** {n} */
        left: string;
        apart: string;
        won: string;
        /** {time} {moves} */
        wonDetails: string;
        /** Added when hints were used: {hints} */
        wonHints: string;
    };
}

export const DEFAULT_ISLANDS_CONFIG: IslandsConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'МОСТОВЕ МЕЖДУ ОСТРОВИ',
        menu: { title: 'Мостове между острови', newGame: 'Нова задача', rules: 'Правила', back: 'Назад' },
        levels: { easy: '7 × 7', medium: '9 × 9', hard: '11 × 11' },
        rules: [
            'Свържи островите с мостове: числото на всеки остров казва колко моста излизат от него.',
            'Мостовете са прави – хоризонтални или вертикални, най-много два между едни и същи острови – и не се пресичат.',
            'Всички острови трябва да са свързани в една мрежа.',
            'Докосни остров и после съседен остров (или водата между тях, или плъзни от острова към него): 0 → 1 → 2 → 0 моста.',
            'Всяка задача има едно-единствено решение.',
        ].join('\n'),
        done: 'ГОТОВИ',
        time: 'ВРЕМЕ',
        undo: 'Върни',
        reset: 'Отначало',
        hint: 'Подсказка',
        newGame: 'Нова',
        start: 'Докосни остров, после съседен – между тях ще има мост',
        picked: 'Сега докосни съседен остров',
        blocked: 'Мостовете не могат да се пресичат',
        left: 'Още {n} острова чакат мостове',
        apart: 'Числата са изпълнени, но мрежата е разделена',
        won: 'Всички острови са свързани!',
        wonDetails: 'Време {time} · ходове {moves}',
        wonHints: ' · подсказки: {hints}',
    },
};
