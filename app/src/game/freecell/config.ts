import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Свободна клетка“: texts (Bulgarian) and the asset pack. The menu's levels are 4, 3 or 2 free cells. */
export interface FreecellConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        /** {n} – the deal's number. */
        deal: string;
        moves: string;
        /** {time} */
        time: string;
        hint: string;
        noMoves: string;
        /** The game is over: no move leads anywhere. */
        stuck: string;
        stuckDetails: string;
        /** {n} – how many cards could move together. */
        tooMany: string;
        undo: string;
        hintButton: string;
        restart: string;
        won: string;
        /** {moves} {time} {best} */
        wonDetails: string;
    };
}

export const DEFAULT_FREECELL_CONFIG: FreecellConfig = {
    level: 'four',
    assetPack: 'gold',
    texts: {
        title: 'СВОБОДНА КЛЕТКА',
        menu: { title: 'Свободна клетка', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { four: '4 клетки', three: '3 клетки', two: '2 клетки' },
        rules: [
            'Всички 52 карти са открити в осем колони. Подреди ги на четирите места горе вдясно – всяка боя от асо до поп.',
            'В колоните карта ляга върху една по-голяма от другия цвят. Празна колона приема всяка карта.',
            'Горе вляво са свободните клетки: във всяка може да остане по една карта.',
            'Наведнъж се местят толкова карти, колкото позволяват празните клетки и колони: (клетки + 1) × 2 за всяка празна колона.',
            'Плъзни карта или поредица, или я докосни – отива където става. Сигурните карти се качват горе сами.',
            '„Върни“ връща хода, „Отначало“ започва същата игра пак. Почти всяка игра с 4 клетки може да се реди.',
        ].join('\n'),
        deal: 'ИГРА №{n}',
        moves: 'ХОДОВЕ {n}',
        time: 'ВРЕМЕ {time}',
        hint: 'Плъзни карта или поредица, или я докосни',
        noMoves: 'Няма полезен ход – „Върни“ или нова игра от менюто',
        stuck: 'Няма повече ходове',
        stuckDetails: '„Върни“ или „Отначало“',
        tooMany: 'Наведнъж може най-много {n} карти',
        undo: '↶ ВЪРНИ',
        hintButton: 'ПОДСКАЗКА',
        restart: 'ОТНАЧАЛО',
        won: 'Подредено!',
        wonDetails: '{moves} хода · {time} · рекорд {best}',
    },
};
