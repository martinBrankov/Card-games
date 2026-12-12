import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Дартс“: texts and the asset pack. */
export interface DartsConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        left: string;
        darts: string;
        next: string;
        newGame: string;
        aim: string;
        /** {list} {sum} */
        visit: string;
        bust: string;
        /** {way} */
        checkout: string;
        won: string;
        /** {darts} */
        wonDetails: string;
        record: string;
    };
}

export const DEFAULT_DARTS_CONFIG: DartsConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ДАРТС',
        menu: { title: 'Дартс', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: '301', medium: '301 с удвояване', hard: '501 с удвояване' },
        rules: [
            'Свали точките от 301 (или 501) до нула с възможно най-малко стрели.',
            'Задръж пръст върху мишената – над него се появява мерник, който леко трепери; пусни, за да хвърлиш.',
            'Тесният външен пръстен удвоява, вътрешният утроява; зеленият център е 25, червеният – 50.',
            'Хвърляш по три стрели. Ако минеш под нулата – „бюст“: тези три не се броят. „С удвояване“ – последната стрела трябва да е в удвояващия пръстен (или в 50); тогава и 1 е бюст.',
            'Когато можеш да затвориш, долу пише с кои стрели.',
        ].join('\n'),
        left: 'ОСТАВАТ',
        darts: 'СТРЕЛИ',
        next: 'Следващи три',
        newGame: 'Нова игра',
        aim: 'Задръж пръст върху мишената и го пусни, за да хвърлиш',
        visit: '{list} = {sum}',
        bust: 'Бюст! Тези стрели не се броят',
        checkout: 'Затваряне: {way}',
        won: 'Нула!',
        wonDetails: 'Със {darts} стрели',
        record: ' · нов рекорд!',
    },
};
