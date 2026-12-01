/**
 * The finished games, as plain data (no Pixi, no game code), so the docs site can list them.
 * `launch.ts` turns an id into a running game.
 */

export type GameId = 'belot' | 'santase' | 'blackjack';

export interface GameInfo {
    id: GameId;
    name: string;
    tagline: string;
    description: string;
    /** The most important rules, one line each. */
    rules: string[];
    /** Asset pack used when none is chosen. */
    defaultPack: string;
    /** The deck it is played with (`decks` in asset-packs/index.json, `DeckKind` in components). */
    deck: 'full' | '7-A' | '9-A';
    /** Folder in the game package. */
    folder: string;
}

export const GAMES: readonly GameInfo[] = [
    {
        id: 'belot',
        name: 'Белот',
        tagline: 'Двама срещу двама · игра до 151',
        description: 'Българският белот за четирима: ти и партньор срещу двама противници. Наддаване, анонси, белот, контра. Дизайнът е от GPT.',
        rules: [
            '32 карти; раздават се 5, наддава се, после още по 3.',
            'Наддаване: ♣ ♦ ♥ ♠, Без коз, Всичко коз; Контра и Ре-контра.',
            'Отговаряш на боя; в коза качваш; нямаш боя → цакаш (освен ако партньорът държи).',
            'Анонси: терца, кварта, квинта, каре, белот. Последна ръка +10, капо +90.',
            'Който е наддал, трябва да има повече точки, иначе е „вътре“.',
            'Игра до 151: печели отборът, който първи стигне 151 и има повече точки; при равенство – още едно раздаване; играта не свършва с раздаване, завършило с капо.',
            'Карта се играе с две докосвания.',
        ],
        defaultPack: 'gold',
        deck: '7-A',
        folder: 'game/belot',
    },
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
        defaultPack: 'gold',
        deck: '9-A',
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
        defaultPack: 'gold',
        deck: 'full',
        folder: 'game/blackjack',
    },
];

export function gameInfo(id: string): GameInfo | null {
    return GAMES.find((g) => g.id === id) ?? null;
}
