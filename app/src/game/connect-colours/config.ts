import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Свържи цветовете“: texts and the asset pack. */
export interface ConnectColoursConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        joined: string;
        filled: string;
        hint: string;
        clear: string;
        newGame: string;
        start: string;
        /** {n} */
        left: string;
        fill: string;
        won: string;
        /** {moves} */
        wonDetails: string;
        /** Added when hints were used: {hints} */
        wonHints: string;
    };
}

export const DEFAULT_CONNECT_COLOURS_CONFIG: ConnectColoursConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'СВЪРЖИ ЦВЕТОВЕТЕ',
        menu: { title: 'Свържи цветовете', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: '5 × 5', medium: '7 × 7', hard: '9 × 9' },
        rules: [
            'Свържи всяка двойка еднакви точки с линия: плъзни пръст от едната до другата през съседни полета.',
            'Линиите не се пресичат. Минеш ли през чужда линия, тя се къса; върнеш ли се по своята, тя се скъсява.',
            'Победа е, когато всички двойки са свързани и няма празно поле.',
            '„Подсказка“ полага една линия така, както е измислена задачата.',
        ].join('\n'),
        joined: 'СВЪРЗАНИ',
        filled: 'ЗАПЪЛНЕНО',
        hint: 'Подсказка',
        clear: 'Изчисти',
        newGame: 'Нова',
        start: 'Плъзни пръст от точка до точката със същия цвят',
        left: 'Още {n} двойки за свързване',
        fill: 'Всички са свързани – запълни и празните полета',
        won: 'Всичко е свързано!',
        wonDetails: 'Начертани линии: {moves}',
        wonHints: ' · подсказки: {hints}',
    },
};
