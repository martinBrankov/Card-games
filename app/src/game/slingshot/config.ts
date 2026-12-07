import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Прашка“: texts (Bulgarian) and the asset pack. The menu's levels are the six ranges. */
export interface SlingshotConfig extends PuzzleConfig {
    /** All still this long ends a shot, s; a shot ends anyway after `maxFlightS`. */
    settleS: number;
    maxFlightS: number;
    texts: PuzzleTexts & {
        level: string;
        stones: string;
        score: string;
        hint: string;
        retry: string;
        next: string;
        won: string;
        wonDetails: string;
        allDone: string;
        failed: string;
        failedDetails: string;
    };
}

export const DEFAULT_SLINGSHOT_CONFIG: SlingshotConfig = {
    level: '0',
    assetPack: 'gold',
    settleS: 0.7,
    maxFlightS: 9,
    texts: {
        title: 'ПРАШКА',
        menu: { title: 'Прашка', newGame: 'Ниво', rules: 'Правила', back: 'Назад' },
        levels: { '0': '1 · Колиба', '1': '2 · Стъклени кули', '2': '3 · Каменна стена', '3': '4 · Пирамида', '4': '5 · Два етажа', '5': '6 · Крепост' },
        rules: [
            'Хвани камъка в прашката, дръпни назад и пусни – точките показват дъгата.',
            'Счупи всички амфори: удар, падане или преобръщане ги чупи.',
            'Стъклото се чупи лесно, дървото – при силен удар, камъкът – никога.',
            'Неизползваните камъни дават по 1000 точки.',
        ].join('\n'),
        level: 'НИВО',
        stones: 'КАМЪНИ',
        score: 'ТОЧКИ',
        hint: 'Дръпни камъка назад и пусни',
        retry: 'ОТНОВО',
        next: 'НАПРЕД',
        won: 'Всички амфори са счупени!',
        wonDetails: '{score} точки · бонус {bonus}',
        allDone: 'Превзе крепостта!',
        failed: 'Камъните свършиха',
        failedDetails: 'Опитай отново',
    },
};
