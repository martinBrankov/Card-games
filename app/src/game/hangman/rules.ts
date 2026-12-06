/**
 * „Бесеница“ as pure functions: a word (capital letters of the Bulgarian alphabet; spaces and
 * hyphens are shown from the start), the letters guessed, the pattern with the unknown letters as „_“.
 */

/** The 30 letters of the Bulgarian alphabet. */
export const ALPHABET = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЬЮЯ';

export const isLetter = (ch: string) => ALPHABET.includes(ch);

/** The different letters of a word that must be guessed. */
export function lettersOf(word: string): string[] {
    return [...new Set([...word].filter(isLetter))];
}

/** The word as shown: guessed letters, „_“ for the others, spaces / hyphens as they are. */
export function pattern(word: string, guessed: readonly string[]): string[] {
    return [...word].map((ch) => (!isLetter(ch) || guessed.includes(ch) ? ch : '_'));
}

export function solved(word: string, guessed: readonly string[]): boolean {
    return lettersOf(word).every((ch) => guessed.includes(ch));
}

/** A random word of a random category, not one of `recent` when there is a choice. */
export function pickWord(words: Record<string, readonly string[]>, recent: readonly string[], random: () => number): { word: string; category: string } {
    const all = Object.entries(words).flatMap(([category, list]) => list.map((word) => ({ word: word.toUpperCase(), category })));
    const fresh = all.filter((w) => !recent.includes(w.word));
    const pool = fresh.length ? fresh : all;
    return pool[Math.floor(random() * pool.length)] ?? { word: 'ДУМА', category: '' };
}
