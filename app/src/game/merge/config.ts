import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Сливане“: texts (Bulgarian) and the asset pack. */
export interface MergeConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        score: string;
        best: string;
        newGame: string;
        hint: string;
        over: string;
        overDetails: string;
        record: string;
    };
}

export const DEFAULT_MERGE_CONFIG: MergeConfig = {
    level: 'normal',
    assetPack: 'gold',
    texts: {
        title: 'СЛИВАНЕ',
        menu: { title: 'Сливане', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Плъзни пръст където и да е – щипката се мести с него (без да пуска).',
            'Тапни където и да е – съкровището пада от щипката там, където е.',
            'Две еднакви, които се допрат, се сливат в следващото по-голямо и носят точки.',
            'Монета → сребро → злато → перла → кехлибар → нефрит → рубин → сапфир → изумруд → медальон → диамантено кълбо.',
            'Горе вдясно е следващото. Не препълвай над червената линия.',
        ].join('\n'),
        score: 'ТОЧКИ',
        best: 'РЕКОРД',
        newGame: 'НОВА ИГРА',
        hint: 'Плъзни – мести щипката · тап – пуска',
        over: 'Сандъкът е пълен',
        overDetails: '{score} точки',
        record: 'Нов рекорд! {score} точки',
    },
};
