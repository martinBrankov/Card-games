import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Какуро“: texts, the first level, the cell size per level, the mistakes allowed and the asset pack. */
export interface KakuroConfig extends PuzzleConfig {
    /** Mistakes that end a game; 0 = no limit. */
    maxMistakes: number;
    /** Grid cell per level, px. */
    cells: Record<string, number>;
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
        /** {sum} {cells} – the run to the right / below. */
        across: string;
        down: string;
        pick: string;
    };
}

export const DEFAULT_KAKURO_CONFIG: KakuroConfig = {
    level: 'easy',
    maxMistakes: 3,
    cells: { easy: 56, medium: 44, hard: 40 },
    assetPack: 'gold',
    texts: {
        title: 'КАКУРО',
        menu: { title: 'Какуро', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Попълни белите полета с цифри от 1 до 9 – като кръстословица с числа.',
            'Тъмното поле казва сбора на белите след него: числото горе вдясно – надясно, долу вляво – надолу. В една серия цифра не се повтаря.',
            'Някои серии имат само една възможност (напр. 3 в 2 полета = 1 + 2, 4 = 1 + 3, 16 = 7 + 9, 17 = 8 + 9) – започни от тях.',
            'Докосни бяло поле и цифра; „Бележки“ – малки цифри за възможностите. При 3 грешки играта свършва. Понякога една-две цифри са дадени, за да има само едно решение.',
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
        across: '→ {sum} в {cells}',
        down: '↓ {sum} в {cells}',
        pick: 'Докосни бяло поле – виж сборовете му',
    },
};
