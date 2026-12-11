import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Убийствено судоку“: texts, the first level, the mistakes allowed and the asset pack. */
export interface KillerSudokuConfig extends PuzzleConfig {
    /** Mistakes that end a game; 0 = no limit. */
    maxMistakes: number;
    texts: PuzzleTexts & {
        mistakes: string;
        time: string;
        erase: string;
        notes: string;
        notesOn: string;
        hint: string;
        undo: string;
        won: string;
        /** {time} {mistakes} */
        wonDetails: string;
        lost: string;
        lostDetails: string;
        /** {sum} {cells} */
        cage: string;
        pick: string;
    };
}

export const DEFAULT_KILLER_SUDOKU_CONFIG: KillerSudokuConfig = {
    level: 'easy',
    maxMistakes: 3,
    assetPack: 'gold',
    texts: {
        title: 'УБИЙСТВЕНО СУДОКУ',
        menu: { title: 'Убийствено судоку', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Попълни мрежата 9 × 9 така, че във всеки ред, всяка колона и всеки квадрат 3 × 3 да има цифрите от 1 до 9 по веднъж.',
            'Пунктираните групи казват сбора на цифрите си (числото в ъгъла); в една група цифра не се повтаря. Почти няма дадени цифри – сборовете са подсказката.',
            'Докосни празно поле, после цифра. Грешна цифра става червена и е грешка; при 3 грешки играта свършва.',
            '„Бележки“ – малки цифри за възможностите в полето. „Изтрий“ маха цифра или бележки, „Върни“ – последната промяна, „Подсказка“ попълва избраното поле.',
            'Всяка задача има точно едно решение. Сборът на всеки ред, колона и квадрат е 45 – това често помага.',
        ].join('\n'),
        mistakes: 'ГРЕШКИ',
        time: 'ВРЕМЕ',
        erase: 'Изтрий',
        notes: 'Бележки',
        notesOn: 'Бележки ✓',
        hint: 'Подсказка',
        undo: 'Върни',
        won: 'Решено!',
        wonDetails: 'за {time} · грешки: {mistakes}',
        lost: '3 грешки',
        lostDetails: 'Нова игра от менюто',
        cage: 'Група: сбор {sum} в {cells} полета',
        pick: 'Докосни поле – виж групата му',
    },
};
