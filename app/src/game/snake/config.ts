import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Змия“: texts and the asset pack. */
export interface SnakeConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        score: string;
        best: string;
        left: string;
        up: string;
        down: string;
        right: string;
        newGame: string;
        start: string;
        /** {length} {speed} */
        status: string;
        gem: string;
        over: string;
        /** {score} {eaten} */
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_SNAKE_CONFIG: SnakeConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ЗМИЯ',
        menu: { title: 'Змия', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'През стените', medium: 'Със стени', hard: 'Стени и камъни' },
        rules: [
            'Води змията до ябълките: всяка я удължава и носи точки. Плъзни пръст по полето в посоката, в която да завие (или ползвай стрелките).',
            'Змията не може да се обърне назад. Удари ли стена, камък или себе си – край.',
            'На всеки 5 ябълки змията става по-бърза (и точките растат); от време на време се появява камъче – хвани го, преди да изчезне.',
            '„През стените“ – краищата водят от другата страна; „Със стени“ – краищата са стени; „Стени и камъни“ – и камъни по полето.',
        ].join('\n'),
        score: 'ТОЧКИ',
        best: 'РЕКОРД',
        left: '◀︎',
        up: '▲',
        down: '▼',
        right: '▶︎',
        newGame: 'Нова игра',
        start: 'Плъзни пръст по полето, за да тръгне',
        status: 'Дължина {length} · скорост {speed}',
        gem: 'Камъче! Хвани го бързо',
        over: 'Змията се удари',
        overDetails: 'Точки {score} · ябълки {eaten}',
        record: ' · нов рекорд!',
    },
};
