import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import { KIDS_LEVELS } from '../kids-kit/KidsKit';

/** Input layer of „Азбука“: texts (Bulgarian), the first level, the asset pack. */
export interface AlphabetConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        newGame: string;
        /** The line for each age. */
        hints: { letter: string; blank: string; picture: string };
        /** After a right tile: {word}. */
        right: string;
        won: string;
    };
}

export const DEFAULT_ALPHABET_CONFIG: AlphabetConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'АЗБУКА',
        menu: { title: 'Азбука', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: KIDS_LEVELS,
        rules: [
            'На картата има картинка и дума, а отдолу – големи плочки с букви.',
            'Малки (3+): намери същата буква като голямата на картата.',
            'Средни (4+): на думата ѝ липсва първата буква – намери я.',
            'Големи (5+): има само картинка – намери с коя буква започва думата ѝ.',
            'Грешната плочка само поклаща глава. След всички въпроси – „Браво!“, звезди и нов кръг.',
            'В азбуката има 30 букви: А Б В Г Д Е Ж З И Й К Л М Н О П Р С Т У Ф Х Ц Ч Ш Щ Ъ Ь Ю Я.',
        ].join('\n'),
        newGame: 'НОВ КРЪГ',
        hints: { letter: 'Намери същата буква', blank: 'Коя буква липсва?', picture: 'С коя буква започва?' },
        right: '{word}!',
        won: 'Браво!',
    },
};
