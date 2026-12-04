import type { Pair } from '../rules';

/** Words a bot connects with each picture: it gives one as a clue and recognises them in clues. */
export const CARD_WORDS: Record<string, readonly string[]> = {
    'moon-door': ['изход', 'нощна врата', 'мечта', 'тайна стая', 'полумесец'],
    'paper-tide': ['оригами', 'вълни', 'море от писма', 'крехкост', 'прилив'],
    'cloud-stairs': ['небе', 'изкачване', 'амбиция', 'мъгла', 'път нагоре'],
    'sun-key': ['отговор', 'лято', 'начало', 'разгадка', 'светлина'],
    'lantern-rain': ['утеха', 'есен', 'дъжд', 'топлина', 'надежда'],
    'orbit-garden': ['космос', 'растеж', 'планети', 'цикъл', 'градина'],
    'mirror-mountain': ['отражение', 'тишина', 'връх', 'езеро', 'двойник'],
    'hourglass-tree': ['време', 'корени', 'търпение', 'възраст', 'пясък'],
    'kite-window': ['детство', 'свобода', 'вятър', 'копнеж', 'игра'],
    'fish-moon': ['сън', 'прилив', 'плуване', 'нощно море', 'приказка'],
    'thread-island': ['връзка', 'самота', 'шиене', 'остров', 'нишка'],
    'comet-cup': ['чай', 'желание', 'звездопад', 'утро', 'чудо'],
};

/** Names for the bots added in the lobby. */
export const BOT_NAMES = ['Бот Ана', 'Бот Иво', 'Бот Мила', 'Бот Петър', 'Бот Рая'];

/** The leader's move: two different random cards and a word for each. */
export function botClues(table: readonly string[], random: () => number): { cards: Pair; clues: [string, string] } {
    const a = table[Math.floor(random() * table.length)];
    const rest = table.filter((c) => c !== a);
    const b = rest[Math.floor(random() * rest.length)];
    const word = (card: string) => {
        const words = CARD_WORDS[card] ?? ['загадка'];
        return words[Math.floor(random() * words.length)];
    };
    return { cards: [a, b], clues: [word(a), word(b)] };
}

/** A guesser's move: the card whose words appear in the clue, else a random one (always two different cards). */
export function botGuess(table: readonly string[], clues: readonly [string, string], random: () => number): Pair {
    const match = (clue: string, not: string | null) => {
        const text = clue.toLowerCase();
        const known = table.filter((c) => c !== not && (CARD_WORDS[c] ?? []).some((w) => text.includes(w)));
        // A bot is right about two times out of three when it knows the word, so the leader can score.
        if (known.length && random() < 0.67) return known[Math.floor(random() * known.length)];
        const options = table.filter((c) => c !== not);
        return options[Math.floor(random() * options.length)];
    };
    const first = match(clues[0], null);
    const second = match(clues[1], first);
    return [first, second];
}
