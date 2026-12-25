import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Дузпи“: texts and the asset pack. */
export interface PenaltiesConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        you: string;
        opponent: string;
        newGame: string;
        shoot: string;
        keep: string;
        /** The other player has the ball (at a table of the server). */
        wait: string;
        goal: string;
        saved: string;
        wide: string;
        over: string;
        post: string;
        conceded: string;
        kept: string;
        missedByThem: string;
        won: string;
        lost: string;
        /** {you} {them} */
        score: string;
        /** {n} */
        wins: string;
    };
}

export const DEFAULT_PENALTIES_CONFIG: PenaltiesConfig = {
    level: 'easy',
    assetPack: 'gold',
    texts: {
        title: 'ДУЗПИ',
        menu: { title: 'Дузпи', newGame: 'Нова серия', rules: 'Правила', back: 'Назад' },
        levels: { easy: 'Слаб вратар', medium: 'Добър вратар', hard: 'Отличен вратар' },
        rules: [
            'Серия дузпи срещу Ники: по пет удара, редувате се – ти биеш първи. Ако единият вече не може да догони, серията свършва; при равенство след петте – по един удар до разлика.',
            'Когато биеш: плъзни пръст от топката нагоре към вратата и го пусни там, където искаш да влезе. Колкото по-бързо плъзнеш, толкова по-силен е ударът – но много силният е и по-неточен.',
            'Когато пазиш: докосни вратата там, където да скочи вратарят. Наклонът на засилването подсказва посоката – не винаги вярно.',
            'Ъглите са трудни за вратаря; ударът в него е спасен, а ударът извън рамката е пропуснат.',
        ].join('\n'),
        you: 'ТИ',
        opponent: 'НИКИ',
        newGame: 'Нова серия',
        shoot: 'Плъзни от топката към вратата',
        keep: 'Пазиш: докосни вратата там, където да скочиш',
        wait: 'Ники се прицелва…',
        goal: 'ГОЛ!',
        saved: 'Спасено от вратаря',
        wide: 'Покрай вратата',
        over: 'Над гредата',
        post: 'В гредата!',
        conceded: 'Ники вкара',
        kept: 'Спаси!',
        missedByThem: 'Ники не уцели',
        won: 'Печелиш серията!',
        lost: 'Ники печели серията',
        score: 'Ти {you} : {them} Ники',
        wins: ' · победи на това ниво: {n}',
    },
};
