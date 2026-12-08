import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Плъзни и слей“: texts (Bulgarian), the first level, the place size per board size, the asset pack. */
export interface SlideMergeConfig extends PuzzleConfig {
    /** Board size → size of one place (px of the phone frame). */
    tiles: Record<number, number>;
    texts: PuzzleTexts & {
        score: string;
        best: string;
        newGame: string;
        hint: string;
        /** The goal was made: {name} of the treasure. */
        reached: string;
        reachedDetails: string;
        over: string;
        overDetails: string;
        record: string;
        /** The treasures' names, smallest first (for the goal line). */
        names: string[];
        /** {name} of the goal. */
        goal: string;
    };
}

export const DEFAULT_SLIDE_MERGE_CONFIG: SlideMergeConfig = {
    level: 'medium',
    assetPack: 'gold',
    tiles: { 3: 102, 4: 78, 5: 62 },
    texts: {
        title: 'ПЛЪЗНИ И СЛЕЙ',
        menu: { title: 'Плъзни и слей', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно · 5 × 5', medium: 'Средно · 4 × 4', hard: 'Трудно · 3 × 3' },
        rules: [
            'Плъзни пръст по дъската (или натисни стрелка) – всички съкровища се плъзгат натам докрай.',
            'Две еднакви, които се срещнат, се сливат в следващото по-голямо и носят точки.',
            'След всеки ход се появява нова монета.',
            'Монета → сребро → злато → перла → кехлибар → нефрит → рубин → сапфир → изумруд → медальон → диамантено кълбо. Две кълба изчезват с голям бонус.',
            'Целта на нивото е със златен кръг под дъската. Играта свършва, когато нищо не може да се плъзне.',
        ].join('\n'),
        score: 'ТОЧКИ',
        best: 'РЕКОРД',
        newGame: 'НОВА ИГРА',
        hint: 'плъзни пръст',
        reached: '{name}!',
        reachedDetails: 'Целта е постигната · продължавай',
        over: 'Няма ходове',
        overDetails: '{score} точки',
        record: 'Нов рекорд! {score} точки',
        names: ['Медна монета', 'Сребърна монета', 'Златна монета', 'Перла', 'Кехлибар', 'Нефрит', 'Рубин', 'Сапфир', 'Изумруд', 'Медальон', 'Диамантено кълбо'],
        goal: 'Цел: {name}',
    },
};
