import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Танграм“: texts and the asset pack. */
export interface TangramConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        time: string;
        solved: string;
        hint: string;
        reset: string;
        newGame: string;
        start: string;
        /** {n} */
        progress: string;
        won: string;
        /** {time} {moves} */
        wonDetails: string;
        /** Added when hints were used: {hints} */
        wonHints: string;
    };
}

export const DEFAULT_TANGRAM_CONFIG: TangramConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ТАНГРАМ',
        menu: { title: 'Танграм', newGame: 'Нова фигура', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'С линии', medium: 'Без линии', hard: 'Трудни фигури' },
        rules: [
            'Съедини частите на орнамента. Всяка част има точно място и посока.',
            'Покрий тъмната фигура със седемте парчета – без застъпване и без празно място.',
            'Влачи парче, за да го местиш (то застава на решетката). Докосни го, за да го завъртиш; успоредникът при завъртане се и обръща.',
            'С „С линии“ се виждат границите на парчетата във фигурата; „Трудни фигури“ са с повече ръце и ъгли.',
            '„Подсказка“ слага едно парче на мястото му, „Отначало“ връща всички долу.',
        ].join('\n'),
        time: 'ВРЕМЕ',
        solved: 'РЕШЕНИ',
        hint: 'Подсказка',
        reset: 'Отначало',
        newGame: 'Нова',
        start: 'Влачи парчетата във фигурата; докосване ги върти',
        progress: 'Парчета във фигурата: {n} от 7',
        won: 'Фигурата е готова!',
        wonDetails: 'Време {time} · ходове {moves}',
        wonHints: ' · подсказки: {hints}',
    },
};
