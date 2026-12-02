import type { MahjongRules } from './types';

/** Input layer of „Маджонг“ (mahjong solitaire): rules, texts and the asset pack. */
export interface MahjongConfig {
    rules: Partial<MahjongRules>;
    texts: {
        tiles: string;
        pairs: string;
        time: string;
        hint: string;
        shuffle: string;
        undo: string;
        newGame: string;
        noPairs: string;
        noPairsHelp: string;
        deadEnd: string;
        won: string;
        wonDetails: string;
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
    };
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
}

export const DEFAULT_MAHJONG_CONFIG: MahjongConfig = {
    rules: {},
    texts: {
        tiles: 'ПЛОЧКИ',
        pairs: 'ДВОЙКИ',
        time: 'ВРЕМЕ',
        hint: 'ПОДСКАЗКА',
        shuffle: 'РАЗБЪРКАЙ',
        undo: 'ВЪРНИ',
        newGame: 'НОВА ИГРА',
        noPairs: 'Няма двойки',
        noPairsHelp: 'Разбъркай или върни ход',
        deadEnd: 'Върни ходове или нова игра (меню)',
        won: 'Браво!',
        // {time} = време на играта
        wonDetails: 'Изчисти масата за {time}',
        menu: { title: 'Маджонг', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        rules: [
            'Махни всички плочки от масата по двойки.',
            'Докосни две еднакви свободни плочки – те изчезват. Цветята вървят с всяко цвете, сезоните – с всеки сезон.',
            'Плочката е свободна, ако върху нея няма друга и лявата или дясната ѝ страна е открита. Затворените са по-тъмни.',
            '„Подсказка“ показва двойка, „Разбъркай“ размесва останалите плочки, „Върни“ връща последната двойка.',
            'Всяка нова подредба може да се изчисти докрай.',
        ].join('\n'),
    },
    assetPack: 'mahjong',
};
