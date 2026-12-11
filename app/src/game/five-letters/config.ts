import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Дума от 5 букви“: texts, the colours of the marks, the asset pack. */
export interface FiveLettersConfig extends PuzzleConfig {
    colors: { hit: number; near: number; miss: number; ink: number; light: number; dim: number };
    texts: PuzzleTexts & {
        tries: string;
        streak: string;
        erase: string;
        guess: string;
        newGame: string;
        start: string;
        short: string;
        /** {word} */
        unknown: string;
        won: string;
        /** {tries} */
        wonDetails: string;
        lost: string;
        /** {word} */
        lostDetails: string;
    };
}

export const DEFAULT_FIVE_LETTERS_CONFIG: FiveLettersConfig = {
    level: 'medium',
    assetPack: 'gold',
    colors: { hit: 0xe2b85a, near: 0x2f8f8a, miss: 0x3a3a32, ink: 0x2b1a0a, light: 0xf8f3e6, dim: 0xb8b2a0 },
    texts: {
        title: 'ДУМА ОТ 5 БУКВИ',
        menu: { title: 'Дума от 5 букви', newGame: 'Нова дума', rules: 'Правила', back: 'Назад' },
        levels: { easy: '7 опита', medium: '6 опита', hard: '5 опита' },
        rules: [
            'Познай тайната дума от 5 букви. Напиши дума и натисни „Провери“.',
            'Злато – буквата е на мястото си. Тюркоаз – има я в думата, но другаде. Тъмно – няма я.',
            'Ако дадена буква е веднъж в тайната дума, само едно поле с нея светва.',
            'Думи, които ги няма в списъка на играта, се приемат, ако натиснеш „Провери“ още веднъж.',
        ].join('\n'),
        tries: 'ОПИТ',
        streak: 'СЕРИЯ',
        erase: '⌫',
        guess: 'ПРОВЕРИ',
        newGame: 'Нова дума',
        start: 'Напиши дума от 5 букви',
        short: 'Думата е от 5 букви',
        unknown: '„{word}“ я няма в списъка – „Провери“ пак, за да я пробваш',
        won: 'Позна!',
        wonDetails: 'от {tries}-ия опит',
        lost: 'Опитите свършиха',
        lostDetails: 'Думата беше {word}',
    },
};
