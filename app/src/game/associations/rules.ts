/**
 * The rules of „Съзвучия“ as pure data and functions – shared by the authoritative server
 * (`server/Room.ts`, also run in the browser for the demo) and the client.
 */

/** The 12 illustrations (also the role suffixes in the `associations` asset pack). */
export const CARDS = [
    'moon-door',
    'paper-tide',
    'cloud-stairs',
    'sun-key',
    'lantern-rain',
    'orbit-garden',
    'mirror-mountain',
    'hourglass-tree',
    'kite-window',
    'fish-moon',
    'thread-island',
    'comet-cup',
] as const;

export type CardId = (typeof CARDS)[number];

/** Two cards in clue order: [card for clue 1, card for clue 2]. */
export type Pair = readonly [string, string];

export interface AssociationsRules {
    minPlayers: number;
    maxPlayers: number;
    /** Cards on the table every round. */
    tableSize: number;
    /** Characters of a clue after trimming. */
    clueMin: number;
    clueMax: number;
    nameMax: number;
    /** Time limits in ms. */
    clueTime: number;
    guessTime: number;
    revealTime: number;
}

export const DEFAULT_RULES: AssociationsRules = {
    minPlayers: 3,
    maxPlayers: 6,
    tableSize: 6,
    clueMin: 1,
    clueMax: 60,
    nameMax: 16,
    clueTime: 60_000,
    guessTime: 45_000,
    revealTime: 8_000,
};

/** The role of a card's picture in the pack: `art` + the id in camel case (`artMoonDoor`). */
export function cardRole(card: string): string {
    return `art${card.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase())}`;
}

/** Fisher–Yates with an injected random source (tests use a seeded one). */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/**
 * The tables of a game: the shuffled 12 cards are split into two tables of 6 in a row,
 * then the deck is shuffled again for the next two – so every round has 6 different cards.
 */
export function dealTables(rounds: number, random: () => number, cards: readonly string[] = CARDS, size = DEFAULT_RULES.tableSize): string[][] {
    const tables: string[][] = [];
    let deck: string[] = [];
    while (tables.length < rounds) {
        if (deck.length < size) deck = shuffle(cards, random);
        tables.push(deck.splice(0, size));
    }
    return tables;
}

/** A clue after trimming, or null when its length is outside the rules. */
export function cleanClue(text: unknown, rules: AssociationsRules = DEFAULT_RULES): string | null {
    if (typeof text !== 'string') return null;
    const clean = text.replace(/\s+/g, ' ').trim();
    const length = [...clean].length;
    return length >= rules.clueMin && length <= rules.clueMax ? clean : null;
}

/** A player's name after trimming, or null. */
export function cleanName(text: unknown, rules: AssociationsRules = DEFAULT_RULES): string | null {
    if (typeof text !== 'string') return null;
    const clean = text.replace(/\s+/g, ' ').trim();
    const length = [...clean].length;
    return length >= 1 && length <= rules.nameMax ? clean : null;
}

/** Two different cards that are both on the table, or null. */
export function validPair(value: unknown, table: readonly string[]): Pair | null {
    if (!Array.isArray(value) || value.length !== 2) return null;
    const [a, b] = value;
    if (typeof a !== 'string' || typeof b !== 'string' || a === b) return null;
    if (!table.includes(a) || !table.includes(b)) return null;
    return [a, b];
}

/**
 * Points of one round.
 * - A guesser gets 1 point for every card in the right position.
 * - The leader gets 1 point for every clue that at least one submitted answer got right and at least one got wrong.
 * Missing answers (null) score 0 and don't count for the leader.
 */
export function scoreRound(leader: string, target: Pair, guesses: ReadonlyMap<string, Pair | null>): Record<string, number> {
    const gains: Record<string, number> = { [leader]: 0 };
    const answers: Pair[] = [];
    for (const [player, guess] of guesses) {
        if (player === leader) continue;
        gains[player] = guess ? Number(guess[0] === target[0]) + Number(guess[1] === target[1]) : 0;
        if (guess) answers.push(guess);
    }
    for (const i of [0, 1] as const) {
        const right = answers.some((g) => g[i] === target[i]);
        const wrong = answers.some((g) => g[i] !== target[i]);
        if (right && wrong) gains[leader]++;
    }
    return gains;
}

export interface Standing {
    id: string;
    name: string;
    score: number;
    /** 1 = first; equal scores share the place. */
    place: number;
}

/** Final ranking: highest score first, equal scores share the place (1, 1, 3…). */
export function standings(players: readonly { id: string; name: string; score: number }[]): Standing[] {
    const sorted = [...players].sort((a, b) => b.score - a.score);
    return sorted.map((p) => ({ id: p.id, name: p.name, score: p.score, place: sorted.findIndex((q) => q.score === p.score) + 1 }));
}
