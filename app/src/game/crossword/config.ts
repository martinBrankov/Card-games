import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Кръстословица“: texts, the cell size per level, the asset pack (the words and clues are in `clues.ts`). */
export interface CrosswordConfig extends PuzzleConfig {
    cells: Record<string, number>;
    texts: PuzzleTexts & {
        time: string;
        words: string;
        erase: string;
        hint: string;
        check: string;
        next: string;
        newGame: string;
        pick: string;
        /** {number} {arrow} {clue} {length} */
        clue: string;
        allRight: string;
        /** {n} */
        wrong: string;
        won: string;
        /** {time} {hints} */
        wonDetails: string;
    };
}

export const DEFAULT_CROSSWORD_CONFIG: CrosswordConfig = {
    level: 'easy',
    assetPack: 'gold',
    cells: { easy: 40, medium: 33, hard: 28 },
    texts: {
        title: 'КРЪСТОСЛОВИЦА',
        menu: { title: 'Кръстословица', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Докосни поле – отгоре излиза определението на думата през него. Докоснеш ли го пак, думата сменя посоката (→ / ↓).',
            'Пиши с буквите отдолу; курсорът сам минава към следващото поле. „Изтрий“ трие, „Следваща“ отива на следващата дума.',
            '„Буква“ попълва една вярна буква в думата, „Провери“ оцветява сгрешените в червено.',
            'Всяка кръстословица се подрежда наново – лесно 7 думи, средно 11, трудно 15.',
        ].join('\n'),
        time: 'ВРЕМЕ',
        words: 'ДУМИ',
        erase: '⌫',
        hint: 'Буква',
        check: 'Провери',
        next: 'Следваща ▸',
        newGame: 'Нова',
        pick: 'Докосни поле, за да видиш определението',
        clue: '{number}{arrow} {clue} ({length})',
        allRight: 'Засега всичко е вярно',
        wrong: 'Грешни букви: {n}',
        won: 'Решено!',
        wonDetails: 'за {time} · подсказки: {hints}',
    },
};
