import type { TablaRules } from './types';

/** Input layer of the tabla game: rules, names, texts and the asset pack. */
export interface TablaConfig {
    rules: Partial<TablaRules>;
    playerName: string;
    botName: string;
    texts: {
        yourTurn: string;
        commit: string;
        controls: { roll: string; double: string; accept: string; decline: string; undo: string; next: string; rematch: string };
        /** `{n}`: checkers borne off. */
        off: string;
        thinking: string;
        /** `{you}`, `{bot}`: the opening dice. */
        opening: string;
        youStart: string;
        botStarts: string;
        again: string;
        noMove: string;
        /** `{value}`: the cube after the double. */
        youDouble: string;
        botDoubles: string;
        taken: string;
        botTakes: string;
        wins: { normal: string; mars: string; doubleMars: string; dropped: string };
        youWin: string;
        botWins: string;
        /** `{n}`: points of the game. */
        points: string;
        matchWon: string;
        matchLost: string;
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
    };
    assetPack: string;
}

export const DEFAULT_TABLA_CONFIG: TablaConfig = {
    rules: {},
    playerName: 'Ти',
    botName: 'Георги',
    texts: {
        yourTurn: 'Твой ход',
        commit: 'Ход',
        controls: { roll: 'Хвърли', double: 'Удвои', accept: 'Приеми', decline: 'Откажи', undo: '↶', next: 'Нова игра', rematch: 'Реванш' },
        off: 'изнесени: {n}',
        thinking: 'мисли…',
        opening: 'Ти: {you} · Георги: {bot}',
        youStart: 'Започваш ти',
        botStarts: 'Започва Георги',
        again: 'Равни – хвърляме пак',
        noMove: 'Няма ход',
        youDouble: 'Удвояваш на ×{value}',
        botDoubles: 'Георги удвоява на ×{value}',
        taken: 'Прие – залогът е ×{value}',
        botTakes: 'Георги прие – ×{value}',
        wins: { normal: 'Победа', mars: 'Марс!', doubleMars: 'Двоен марс!', dropped: 'Удвояването е отказано' },
        youWin: 'Печелиш',
        botWins: 'Георги печели',
        points: '+{n} т.',
        matchWon: 'Печелиш мача!',
        matchLost: 'Георги печели мача',
        menu: { title: 'Табла', newGame: 'Нов мач', rules: 'Правила', back: 'Назад' },
        rules: [
            'Табла: самотен противников пул се удря и влиза отново от бара. Два или повече пула затварят полето.',
            'Тапа: по 15 пула на 24 и 1. Затискаш самотен противников пул, докато преместиш и последния свой от полето. Затиснатият пул не може да се движи.',
            'Дилбара: по 15 пула на 24 и 12. И двамата се движите в една посока. Дори един чужд пул затваря полето. След първите три хвърляния изигран чифт дава следващия до 6–6. Непълен чифт прекъсва серията.',
            'Светлите се движат от 24 към 1. Използвай възможно най-много зарове. Чифт се играе четири пъти. Докосни пул и после маркирана позиция. „ХОД“ потвърждава хода.',
            'Изнасяш, когато всичките ти пулове са в дома. Победа носи 1 точка, марс 2. Само в класическата табла има двоен марс за 3 точки. Мачът е до 5 точки.',
            '„Удвои“ преди хвърляне предлага двоен залог. При отказ печелиш текущия залог.',
        ].join('\n'),
    },
    assetPack: 'tabla',
};
