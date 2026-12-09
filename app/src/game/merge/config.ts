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
            'Плъзгай пръст в светлата ивица горе – щипката се мести с него.',
            'Тапни в сандъка под ивицата – съкровището пада от щипката.',
            'Две еднакви, които се допрат, се сливат в следващото по-голямо и носят точки.',
            'Монета → сребро → злато → перла → кехлибар → нефрит → рубин → сапфир → изумруд → медальон → диамантено кълбо.',
            'Горе вдясно е следващото. Не препълвай над червената линия.',
        ].join('\n'),
        score: 'ТОЧКИ',
        best: 'РЕКОРД',
        newGame: 'НОВА ИГРА',
        hint: 'Горе мести щипката · тап долу я пуска',
        over: 'Сандъкът е пълен',
        overDetails: '{score} точки',
        record: 'Нов рекорд! {score} точки',
    },
};
