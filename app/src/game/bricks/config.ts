import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Тухлички“: texts and the asset pack. */
export interface BricksConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        score: string;
        /** {stage} {lives} */
        state: string;
        launch: string;
        next: string;
        newGame: string;
        /** {name} */
        stageName: string;
        start: string;
        wide: string;
        slow: string;
        life: string;
        lost: string;
        cleared: string;
        /** {bonus} */
        clearedDetails: string;
        over: string;
        /** {score} {stage} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_BRICKS_CONFIG: BricksConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ТУХЛИЧКИ',
        menu: { title: 'Тухлички', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Леко', medium: 'Средно', hard: 'Трудно' },
        rules: [
            'Чупи тухличките с топката. Хилката долу следва пръста ти – плъзни го наляво и надясно по полето; вдигнеш ли пръста, топката тръгва.',
            'Където топката удари хилката, натам отскача: от средата – право нагоре, от ръба – встрани.',
            'Сините тухли падат от 1 удар, лилавите от 2, златните от 3; железните (на „Трудно“) не се чупят.',
            'Понякога пада капсула: Ш – широка хилка, Б – бавна топка, ♥ – живот. Изпуснеш ли топката, губиш живот.',
            'Осем етапа; след последния започват отначало – по-бързо.',
        ].join('\n'),
        score: 'ТОЧКИ',
        state: 'ЕТАП {stage} · ♥ {lives}',
        launch: 'Пусни топката',
        next: 'Следващ етап',
        newGame: 'Нова игра',
        stageName: 'Етап: {name}',
        start: 'Плъзни пръст по полето – хилката го следва; вдигни го – топката тръгва',
        wide: 'Широка хилка!',
        slow: 'Бавна топка!',
        life: 'Още един живот!',
        lost: 'Изпусна топката',
        cleared: 'Етапът е изчистен!',
        clearedDetails: 'Бонус {bonus} точки',
        over: 'Край на играта',
        overDetails: 'Точки {score} · етап {stage}',
        record: ' · нов рекорд!',
    },
};
