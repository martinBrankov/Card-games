/**
 * The finished games, as plain data (no Pixi, no game code), so the docs site can list them.
 * `launch.ts` turns an id into a running game.
 */

export type GameId = 'santase' | 'blackjack';

export interface GameInfo {
    id: GameId;
    name: string;
    tagline: string;
    description: string;
    /** The most important rules, one line each. */
    rules: string[];
    /** Asset pack used when none is chosen. */
    defaultPack: string;
    /** Folder in the game package. */
    folder: string;
}

export const GAMES: readonly GameInfo[] = [
    {
        id: 'santase',
        name: 'Сантасе',
        tagline: '66 срещу бот · мач до 11',
        description: 'Класическото българско сантасе с 24 карти. Обявяване на 20 и 40, смяна на деветката, затваряне на талона.',
        rules: [
            'Раздават се по 3 карти, обръща се коз, после още по 3.',
            'Докато талонът е отворен, няма задължение за боя.',
            'Затворен или свършил талон: отговаряш на боя и качваш, иначе цакаш.',
            'Първият с 66 точки печели раздаването: 3, 2 или 1 игрова точка.',
            'Карта се играе с две докосвания.',
        ],
        defaultPack: 'blue-night',
        folder: 'game/santase',
    },
    {
        id: 'blackjack',
        name: 'Блекджек',
        tagline: 'Срещу крупието · 3 към 2',
        description: 'Залагаш чипове и играеш срещу крупието: още, стоп или удвояване. Крупието тегли до 17.',
        rules: [
            'Целта е да си по-близо до 21 от крупието, без да минеш 21.',
            'Блекджек (A + 10) плаща 3 към 2.',
            'Удвояване на първите две карти: още една карта и двоен залог.',
            'Крупието тегли до 16 и спира на 17.',
        ],
        defaultPack: 'green-classic',
        folder: 'game/blackjack',
    },
];

export function gameInfo(id: string): GameInfo | null {
    return GAMES.find((g) => g.id === id) ?? null;
}
