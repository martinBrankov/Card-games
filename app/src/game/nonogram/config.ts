import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Японски кръстословици“: texts, the board's measures per level, the asset pack. */
export interface NonogramConfig extends PuzzleConfig {
    /** Per level: a square and a clue slot, px; a thicker line every `block` squares. */
    measures: Record<string, { cell: number; clueCell: number; block: number }>;
    texts: PuzzleTexts & {
        time: string;
        fill: string;
        cross: string;
        hint: string;
        undo: string;
        newGame: string;
        status: string;
        won: string;
        /** {name} {time} */
        wonPicture: string;
        /** {time} */
        wonPattern: string;
    };
}

export const DEFAULT_NONOGRAM_CONFIG: NonogramConfig = {
    level: 'easy',
    assetPack: 'gold',
    measures: {
        easy: { cell: 56, clueCell: 24, block: 0 },
        medium: { cell: 28, clueCell: 16, block: 5 },
        hard: { cell: 23, clueCell: 14, block: 4 },
    },
    texts: {
        title: 'ЯПОНСКИ КРЪСТОСЛОВИЦИ',
        menu: { title: 'Японски кръстословици', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: '5 × 5', medium: '10 × 10', hard: '12 × 12' },
        rules: [
            'В мрежата е скрита картинка. Числата до реда и над колоната са дължините на запълнените отсечки в нея, по ред; между две отсечки има поне едно празно поле.',
            'Пример: „3 1“ – три запълнени подред, после поне едно празно, после още едно.',
            'Режим „■“ запълва, режим „X“ отбелязва поле, което със сигурност е празно. Плъзни по ред или колона, за да запълниш много наведнъж.',
            'Изпълненият ред или колона избледнява. Всяка задача се решава само с логика, без налучкване.',
        ].join('\n'),
        time: 'ВРЕМЕ',
        fill: '■ Запълни',
        cross: 'X Празно',
        hint: 'Подсказка',
        undo: 'Върни',
        newGame: 'Нова',
        status: 'Числата казват отсечките в реда и колоната',
        won: 'Готово!',
        wonPicture: '{name} · за {time}',
        wonPattern: 'за {time}',
    },
};
