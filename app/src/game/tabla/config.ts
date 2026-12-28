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
            'Класическата табла и Накгамон са с по 15 пула. В Накгамон по един пул от 6 и 13 започва на 23. Хипергамон е с по три пула на 22, 23 и 24.',
            'Ти си със светлите пулове и местиш от 24 към 1; Георги – обратно. Мачът е до 5 точки.',
            'Хвърляш два зара и местиш с всеки (чифт – четири пъти). Докосни пул, после жълтата точка. „↶“ връща хода, „ХОД“ го потвърждава.',
            'Не можеш да спреш на поле с 2+ чужди пула; самотен чужд пул го вземаш – отива на бара и трябва да влезе отново, преди всичко друго.',
            'Когато всичките ти пулове са в дома (1 – 6), ги изнасяш (жълтата лента вдясно).',
            'Победа = 1 т., марс (противникът не е изнесъл нито един) = 2 т., двоен марс (има пул на бара или в твоя дом) = 3 т. – по залога.',
            '„Удвои“ преди хвърляне: противникът приема (залогът ×2) или отказва (губи текущия залог).',
        ].join('\n'),
    },
    assetPack: 'tabla',
};
