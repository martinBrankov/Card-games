import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Бикове и крави“: texts, the size of a grid cell per level, the asset pack. */
export interface BullsCowsConfig extends PuzzleConfig {
    /** Grid cell per level, px (more digits and tries → smaller cells). */
    cells: Record<string, number>;
    texts: PuzzleTexts & {
        tries: string;
        best: string;
        back: string;
        guess: string;
        newGame: string;
        /** {digits} */
        type: string;
        /** {n} {tries} */
        typing: string;
        legend: string;
        bull: string;
        cow: string;
        short: string;
        repeat: string;
        /** {tries} */
        won: string;
        lost: string;
        /** {secret} */
        secret: string;
    };
}

export const DEFAULT_BULLS_COWS_CONFIG: BullsCowsConfig = {
    level: 'medium',
    assetPack: 'gold',
    cells: { easy: 34, medium: 31, hard: 26 },
    texts: {
        title: 'БИКОВЕ И КРАВИ',
        menu: { title: 'Бикове и крави', newGame: 'Ново число', rules: 'Правила', back: 'Назад' },
        levels: { easy: '3 цифри', medium: '4 цифри', hard: '5 цифри' },
        rules: [
            'Телефонът е намислил число от различни цифри (може да започва с 0). Познай го!',
            'Въведи опит с цифрите и натисни „Провери“. „Б“ – бикове: верни цифри на вярното място; „К“ – крави: верни цифри на друго място.',
            'Пример: тайното е 4071, опитът 1074 → 2Б (0 и 7) и 2К (1 и 4).',
            'Опитите са 10 (12 при 5 цифри). Нивото е колко цифри има числото.',
        ].join('\n'),
        tries: 'ОПИТ',
        best: 'НАЙ-ДОБРО',
        back: '⌫',
        guess: 'ПРОВЕРИ',
        newGame: 'Ново число',
        type: 'Въведи {digits} различни цифри',
        typing: 'Въведени {n} от {digits}',
        legend: 'Б – цифра на място · К – цифра на друго място',
        bull: 'Б',
        cow: 'К',
        short: 'Трябват {digits} различни цифри',
        repeat: 'Този опит вече го има',
        won: 'Позна за {tries} опита!',
        lost: 'Опитите свършиха',
        secret: 'Числото беше {secret}',
    },
};
