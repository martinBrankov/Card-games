import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Сортирай течностите“: texts and the asset pack. */
export interface LiquidSortConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        moves: string;
        solved: string;
        undo: string;
        reset: string;
        hint: string;
        addTube: string;
        newGame: string;
        start: string;
        picked: string;
        /** {n} {total} */
        progress: string;
        stuck: string;
        stuckNoExtra: string;
        won: string;
        /** {moves} */
        wonDetails: string;
        /** Added when hints were used: {hints} */
        wonHints: string;
    };
}

export const DEFAULT_LIQUID_SORT_CONFIG: LiquidSortConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'СОРТИРАЙ ТЕЧНОСТИТЕ',
        menu: { title: 'Сортирай течностите', newGame: 'Нова задача', rules: 'Правила', back: 'Назад' },
        levels: { easy: '4 цвята', medium: '7 цвята', hard: '10 цвята' },
        rules: [
            'Подреди течностите така, че всяка епруветка да е пълна с един цвят (или празна).',
            'Докосни епруветка, после друга, за да прелееш. Прелива се само горният цвят – в празна епруветка или върху същия цвят, колкото място има.',
            '„Върни“ отменя преливане, „Отначало“ връща задачата, „+ Празна“ добавя още една празна епруветка (веднъж на задача).',
            '„Подсказка“ прелива вместо теб по пътя на решавача.',
        ].join('\n'),
        moves: 'ХОДОВЕ',
        solved: 'РЕШЕНИ',
        undo: 'Върни',
        reset: 'Отначало',
        hint: 'Подсказка',
        addTube: '+ Празна',
        newGame: 'Нова задача',
        start: 'Докосни епруветка, после къде да прелееш',
        picked: 'Сега докосни къде да прелееш',
        progress: 'Подредени епруветки: {n} от {total}',
        stuck: 'Няма ход оттук – „Върни“ или „+ Празна“',
        stuckNoExtra: 'Няма ход оттук – „Върни“ или „Отначало“',
        won: 'Подредено!',
        wonDetails: 'Ходове: {moves}',
        wonHints: ' · подсказки: {hints}',
    },
};
