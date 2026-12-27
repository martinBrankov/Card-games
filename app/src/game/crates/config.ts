import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Бутни сандъците“: texts and the asset pack (the rooms are in `levels.ts`). */
export interface CratesConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        room: string;
        moves: string;
        undo: string;
        reset: string;
        hint: string;
        next: string;
        start: string;
        /** {n} */
        left: string;
        oneLeft: string;
        hinted: string;
        stuck: string;
        won: string;
        /** {moves} {fewest} */
        wonDetails: string;
        perfect: string;
    };
}

export const DEFAULT_CRATES_CONFIG: CratesConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'БУТНИ САНДЪЦИТЕ',
        menu: { title: 'Бутни сандъците', newGame: 'Нова стая', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Лесно', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Бутни всеки сандък на червено кръгче – тогава сандъкът става златен.',
            'Ходиш със стрелките или като плъзнеш пръст по склада; докоснеш ли празно поле, отиваш дотам сам.',
            'Сандък се бута, не се тегли, и само един наведнъж. Сандък в ъгъл остава там завинаги – „Върни“ е твой приятел.',
            'Всяко ниво има 4 стаи; „Подсказка“ показва следващата крачка от най-краткия път.',
        ].join('\n'),
        room: 'СТАЯ',
        moves: 'ХОДОВЕ',
        undo: 'Върни',
        reset: 'Отначало',
        hint: 'Подсказка',
        next: 'Следваща стая',
        start: 'Плъзни пръст или натисни стрелка',
        left: 'Остават {n} сандъка',
        oneLeft: 'Остава 1 сандък',
        hinted: 'Следващата крачка е светнала',
        stuck: 'Заклещено е – „Върни“ или „Отначало“',
        won: 'Всичко е на мястото си!',
        wonDetails: '{moves} хода · най-малко {fewest}',
        perfect: 'С най-малко ходове!',
    },
};
