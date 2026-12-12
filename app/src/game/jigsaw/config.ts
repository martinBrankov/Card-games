import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Пъзел с парчета“: texts and the asset pack (the pictures are roles `jigsawPicture1` …). */
export interface JigsawConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        pieces: string;
        time: string;
        hint: string;
        ghost: string;
        scatter: string;
        newGame: string;
        start: string;
        /** {n} */
        left: string;
        lastOne: string;
        won: string;
        /** {time} {picture} {total} */
        wonDetails: string;
        /** Added when hints were used: {hints} */
        wonHints: string;
    };
}

export const DEFAULT_JIGSAW_CONFIG: JigsawConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ПЪЗЕЛ С ПАРЧЕТА',
        menu: { title: 'Пъзел с парчета', newGame: 'Нова картина', rules: 'Правила', back: 'Назад' },
        levels: { easy: '9 парчета', medium: '16 парчета', hard: '36 парчета' },
        rules: [
            'Подреди картината: влачи всяко парче от тавата до мястото му в рамката.',
            'Пуснеш ли парче близо до неговото място, то щраква там; другаде остава, където го оставиш.',
            '„Картина“ показва бледо цялата картина в рамката, „Разбъркай“ подрежда наново парчетата в тавата, „Подсказка“ поставя едно парче.',
            'Всяка нова игра е със следващата картина.',
        ].join('\n'),
        pieces: 'ПАРЧЕТА',
        time: 'ВРЕМЕ',
        hint: 'Подсказка',
        ghost: 'Картина',
        scatter: 'Разбъркай',
        newGame: 'Нова',
        start: 'Влачи парче от тавата до мястото му в рамката',
        left: 'Остават {n} парчета',
        lastOne: 'Остава едно парче!',
        won: 'Картината е готова!',
        wonDetails: 'Време {time} · картина {picture} от {total}',
        wonHints: ' · подсказки: {hints}',
    },
};
