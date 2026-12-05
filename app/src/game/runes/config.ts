import type { RuneColor, RuneSymbol } from './types';

/** Input layer of „Руни“: names, texts, colours, timing and the asset pack. */
export interface RunesConfig {
    /** Names of the seats in the order of play: you, then the three bots left to right. */
    names: [string, string, string, string];
    texts: {
        title: string;
        subtitle: string;
        yourTurn: string;
        /** "{name}" = the bot to move. */
        botTurn: string;
        /** "{color}" = name and code of the colour, e.g. „Кехлибар · I“. */
        seal: string;
        echo: string;
        /** You may not play: draw. */
        noMove: string;
        /** Added after the „Печат“ line when you have to draw. */
        drawHint: string;
        /** Nothing left to draw: the turn is skipped. */
        skip: string;
        lastCard: string;
        /** "{name}" = winner. */
        winner: string;
        winnerYou: string;
        tie: string;
        draw: string;
        endTurn: string;
        menu: string;
        newRound: string;
        rules: string;
        close: string;
        drawPile: string;
        discard: string;
        /** Text of the rules dialog (lines). */
        rulesText: string[];
    };
    /** Names of the colours (with their codes they tell the colours apart without colour vision). */
    colors: Record<RuneColor, string>;
    /** Names of the symbols, for the rules. */
    symbols: Record<RuneSymbol, string>;
    /** Timing (ms), passed to the logic. */
    botDelay: number;
    /** Asset pack of the table and the cards. */
    assetPack: string;
}

export const DEFAULT_RUNES_CONFIG: RunesConfig = {
    names: ['Ти', 'Георги', 'Мария', 'Иван'],
    texts: {
        title: 'Руни',
        subtitle: 'Цвят или руна · празна ръка печели',
        yourTurn: 'Твой ход',
        botTurn: 'Ход на {name}',
        seal: 'Печат · само {color}',
        echo: 'Ехо · избери още една карта',
        noMove: 'Няма подходяща карта · тегли',
        drawHint: 'тегли',
        skip: '{name} пропуска',
        lastCard: 'Последна карта',
        winner: '{name} печели рунда',
        winnerYou: 'Ти печелиш рунда!',
        tie: 'Равенство',
        draw: 'Тегли',
        endTurn: 'Край на хода',
        menu: 'Меню',
        newRound: 'Нов рунд',
        rules: 'Правила',
        close: 'Продължи',
        drawPile: 'Тесте',
        discard: 'Открита',
        rulesText: [
            'Играй карта със същия цвят или същия символ като горната.',
            'Цветове: I кехлибар · II мента · III виолетово · IV розово.',
            'Печат: следващият играч може да играе само същия цвят.',
            'Ехо: веднага добави една обикновена карта в същия цвят или „Край на хода“.',
            'Без подходяща карта: „Тегли“ и редът минава. Първият с празна ръка печели.',
        ],
    },
    colors: { amber: 'Кехлибар · I', teal: 'Мента · II', iris: 'Виолетово · III', rose: 'Розово · IV' },
    symbols: { sun: 'Слънце', moon: 'Луна', star: 'Звезда', wave: 'Вълна', seal: 'Печат', echo: 'Ехо' },
    botDelay: 900,
    assetPack: 'runes',
};

/** "{name}" style templates. */
export function fill(template: string, values: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}
