import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Пъзел 15“: texts, the first level, the tile size per board size, the asset pack. */
export interface FifteenConfig extends PuzzleConfig {
    /** Board size → tile size (px of the phone frame). */
    tiles: Record<number, number>;
    texts: PuzzleTexts & {
        moves: string;
        time: string;
        won: string;
        /** {moves} {time} */
        wonDetails: string;
    };
}

export const DEFAULT_FIFTEEN_CONFIG: FifteenConfig = {
    level: 'medium',
    assetPack: 'gold',
    tiles: { 3: 100, 4: 75, 5: 58 },
    texts: {
        title: 'ПЪЗЕЛ 15',
        menu: { title: 'Пъзел 15', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно · 3 × 3', medium: 'Класика · 4 × 4', hard: 'Трудно · 5 × 5' },
        rules: [
            'Подреди плочките по ред – 1, 2, 3… – с празното място долу вдясно.',
            'Докосни плочка в реда или колоната на празното място – тя и тези между тях се плъзгат към него.',
            'Плочка на правилното си място е по-светла.',
            'Всяка подредба може да се реши.',
        ].join('\n'),
        moves: 'ХОДОВЕ',
        time: 'ВРЕМЕ',
        won: 'Подредено!',
        wonDetails: '{moves} хода за {time}',
    },
};
