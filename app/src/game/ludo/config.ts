import type { LudoRules } from './types';

/** Input layer of „Не се сърди, човече“: rules, names, texts and the asset pack. */
export interface LudoConfig {
    rules: Partial<LudoRules>;
    /** Names by seat: 0 you (bottom-left), 1 top-left, 2 top-right, 3 bottom-right. */
    names: [string, string, string, string];
    texts: {
        roll: string;
        yourRoll: string;
        yourMove: string;
        thinks: string;
        noMove: string;
        again: string;
        knocked: string;
        won: string;
        lost: string;
        newGame: string;
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
    };
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
}

export const DEFAULT_LUDO_CONFIG: LudoConfig = {
    rules: {},
    names: ['Ти', 'Георги', 'Иван', 'Елена'],
    texts: {
        roll: 'ХВЪРЛИ',
        yourRoll: 'ТВОЙ ХОД – хвърли',
        yourMove: 'Избери пул',
        thinks: 'играе…',
        noMove: 'Няма ход',
        again: 'Шестица – още веднъж!',
        knocked: 'Не се сърди!',
        won: 'Печелиш!',
        lost: 'печели',
        newGame: 'НОВА ИГРА',
        menu: { title: 'Не се сърди, човече', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        rules: [
            'Четирима играчи, по 4 пула. Ти си с червените (долу вляво), срещу Георги, Иван и Елена.',
            'С шестица изкарваш пул на стартовото поле. Шестица дава още едно хвърляне.',
            'Ако нямаш пул, който може да мърда, хвърляш до 3 пъти за шестица.',
            'Пулът върви по часовниковата стрелка точно толкова полета, колкото си хвърлил. Докосни светещ пул.',
            'Стъпиш ли на чужд пул, той се връща вкъщи. На свой пул не може да стъпиш.',
            'Накрая пуловете влизат в цветните полета в средата – с точното число. Печели първият с 4 пула там.',
        ].join('\n'),
    },
    assetPack: 'ludo',
};
