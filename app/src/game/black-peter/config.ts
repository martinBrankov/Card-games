/** Input layer of Black Peter: names, texts, timing and the asset pack. */
export interface BlackPeterConfig {
    /** Names of the seats in the order of play: you, then the three bots left to right. */
    names: [string, string, string, string];
    texts: {
        title: string;
        subtitle: string;
        /** "{name}" = the player the card is drawn from. */
        drawFrom: string;
        /** "{name}" = who draws, "{from}" = who they draw from. */
        botDraws: string;
        /** Shown on a seat whose hand is empty. */
        done: string;
        /** Short note on a seat that just laid down a pair. */
        pair: string;
        /** "{name}" = the player left with Black Peter. */
        loser: string;
        loserYou: string;
        discard: string;
        newGame: string;
    };
    /** Timing (ms), passed to the logic. */
    botDelay: number;
    settleDelay: number;
    /** Asset pack of the table and cards. The Black Peter face comes from the `black-peter` pack. */
    assetPack: string;
}

export const DEFAULT_BLACK_PETER_CONFIG: BlackPeterConfig = {
    names: ['Ти', 'Георги', 'Мария', 'Иван'],
    texts: {
        title: 'Черен Петър',
        subtitle: 'Не остана с последната карта',
        drawFrom: 'Изтегли карта от {name}',
        botDraws: '{name} тегли от {from}',
        done: 'Готово',
        pair: 'Двойка!',
        loser: '{name} остана с Черен Петър',
        loserYou: 'Ти остана с Черен Петър',
        discard: 'Двойки',
        newGame: 'Нова игра',
    },
    botDelay: 900,
    settleDelay: 800,
    assetPack: 'gold',
};

/** The pack with the picture of the special card, and the role of that picture. */
export const PETER_PACK = 'black-peter';
export const PETER_FACE_ROLE = 'blackPeterFace';

/** "{name}" style templates. */
export function fill(template: string, values: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}
