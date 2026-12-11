/**
 * „Дума от 5 букви“ as pure functions: a secret word of five letters; each guess marks its letters – in place,
 * in the word but elsewhere, not in it (a letter counted only as often as the secret has it).
 */
import { SECRETS } from './words';

export type Mark = 'hit' | 'near' | 'miss';

export const LENGTH = 5;
/** Guesses allowed, by level. */
export const TRIES: Readonly<Record<string, number>> = { easy: 7, medium: 6, hard: 5 };

/** The marks of a guess against the secret: places first, then the letters left over, each once. */
export function score(secret: string, guess: string): Mark[] {
    const marks: Mark[] = new Array<Mark>(guess.length).fill('miss');
    const left = new Map<string, number>();
    for (let i = 0; i < secret.length; i++) {
        if (guess[i] === secret[i]) marks[i] = 'hit';
        else left.set(secret[i], (left.get(secret[i]) ?? 0) + 1);
    }
    for (let i = 0; i < guess.length; i++) {
        if (marks[i] === 'hit') continue;
        const n = left.get(guess[i]) ?? 0;
        if (n > 0) {
            marks[i] = 'near';
            left.set(guess[i], n - 1);
        }
    }
    return marks;
}

/** The best a letter has shown so far (hit over near over miss), for the keys. */
export function keyStates(guesses: readonly { word: string; marks: Mark[] }[]): Record<string, Mark> {
    const rank: Record<Mark, number> = { miss: 0, near: 1, hit: 2 };
    const out: Record<string, Mark> = {};
    for (const g of guesses)
        g.marks.forEach((m, i) => {
            const l = g.word[i];
            if (!out[l] || rank[m] > rank[out[l]]) out[l] = m;
        });
    return out;
}

export function pickSecret(random: () => number, avoid: string | null = null): string {
    const pool = SECRETS.filter((w) => w !== avoid);
    return pool[Math.floor(random() * pool.length) % pool.length];
}
