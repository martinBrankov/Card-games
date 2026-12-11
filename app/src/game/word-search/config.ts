import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import { DEFAULT_HANGMAN_CONFIG } from '../hangman/config';

/** Input layer of „Търсене на думи“: the themes and their words, the cell size per level, the colours of found words. */
export interface WordSearchConfig extends PuzzleConfig {
    /** Theme → words (capital letters; words with spaces or hyphens are left out). */
    themes: Record<string, string[]>;
    cells: Record<string, number>;
    /** Background of each found word, in turn. */
    marks: number[];
    texts: PuzzleTexts & {
        /** {theme} */
        theme: string;
        found: string;
        hint: string;
        newGame: string;
        start: string;
        /** {letters} */
        marking: string;
        /** {word} */
        foundWord: string;
        missed: string;
        hinted: string;
        won: string;
        /** {time} */
        wonDetails: string;
    };
}

export const DEFAULT_WORD_SEARCH_CONFIG: WordSearchConfig = {
    level: 'easy',
    assetPack: 'gold',
    // the words of „Бесеница“ by theme
    themes: DEFAULT_HANGMAN_CONFIG.words,
    cells: { easy: 44, medium: 36, hard: 30 },
    marks: [0xf6d365, 0xa8e6cf, 0xffb3ba, 0xbae1ff, 0xd5baff, 0xffdfba, 0xc3f0ca, 0xf9c6c9, 0xb5ead7, 0xe2f0cb],
    texts: {
        title: 'ТЪРСЕНЕ НА ДУМИ',
        menu: { title: 'Търсене на думи', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'В мрежата са скрити думи от една тема – списъкът им е под нея.',
            'Плъзни пръст по буквите на дума от първата до последната (или докосни първата, после последната).',
            'Лесно: думите вървят надясно и надолу. Средно: и по диагонал. Трудно: и наобратно.',
            '„Подсказка“ показва първата буква на дума, която още не си намерил.',
        ].join('\n'),
        theme: 'ТЕМА: {theme}',
        found: 'НАМЕРЕНИ',
        hint: 'Подсказка',
        newGame: 'Нова',
        start: 'Плъзни по буквите на дума',
        marking: '{letters}',
        foundWord: '{word} ✓',
        missed: 'Няма такава дума тук',
        hinted: 'Една дума започва от светналата буква',
        won: 'Всички думи!',
        wonDetails: 'за {time}',
    },
};
