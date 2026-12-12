import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Блоков пъзел 10 × 10“: texts and the asset pack. */
export interface BlockPuzzleConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        score: string;
        best: string;
        hint: string;
        newGame: string;
        start: string;
        /** {lines} */
        status: string;
        /** {n} */
        combo: string;
        refused: string;
        over: string;
        /** {score} {lines} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_BLOCK_PUZZLE_CONFIG: BlockPuzzleConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'БЛОКОВ ПЪЗЕЛ',
        menu: { title: 'Блоков пъзел 10 × 10', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Леко', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Влачи парчетата от тавата на дъската 10 × 10 (не се въртят).',
            'Пълен ред или колона изчезва. Ако поредните парчета пак изчистват, расте комбото – точките се умножават до 5 пъти.',
            'Когато използваш трите парчета, идват три нови – поне едно от тях влиза. Играта свършва, когато нито едно от останалите не влиза.',
            'Точки: по 1 за квадратче; 1 / 2 / 3 / 4 линии наведнъж – 10 / 30 / 60 / 100 (по комбото). „Подсказка“ показва добро място.',
        ].join('\n'),
        score: 'ТОЧКИ',
        best: 'РЕКОРД',
        hint: 'Подсказка',
        newGame: 'Нова игра',
        start: 'Влачи парче от тавата на дъската',
        status: 'Изчистени линии: {lines}',
        combo: 'Комбо ×{n}!',
        refused: 'Не влиза там',
        over: 'Няма място',
        overDetails: 'Точки {score} · линии {lines}',
        record: ' · нов рекорд!',
    },
};
