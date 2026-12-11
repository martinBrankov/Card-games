/**
 * „Бикове и крави“ as pure functions: a secret of different digits (0–9, a leading 0 allowed); each guess
 * scores bulls (a right digit in the right place) and cows (a right digit in another place).
 */

export interface BullsCowsLevel {
    /** Digits in the secret. */
    digits: number;
    /** Guesses allowed. */
    tries: number;
}

export const LEVELS: Readonly<Record<string, BullsCowsLevel>> = {
    easy: { digits: 3, tries: 10 },
    medium: { digits: 4, tries: 10 },
    hard: { digits: 5, tries: 12 },
};

export const levelOf = (level: string): BullsCowsLevel => LEVELS[level] ?? LEVELS.medium;

export interface Score {
    bulls: number;
    cows: number;
}

export function score(secret: string, guess: string): Score {
    let bulls = 0;
    let cows = 0;
    for (let i = 0; i < guess.length; i++) {
        if (secret[i] === guess[i]) bulls++;
        else if (secret.includes(guess[i])) cows++;
    }
    return { bulls, cows };
}

/** `digits` different digits, no other characters. */
export function validCode(code: string, digits: number): boolean {
    return code.length === digits && /^[0-9]+$/.test(code) && new Set(code).size === digits;
}

/** A secret of `digits` different digits from a source of random numbers (a shuffle of 0–9). */
export function randomSecret(digits: number, random: () => number): string {
    const pool = '0123456789'.split('');
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, digits).join('');
}

/** Every possible secret of `digits` digits (for the test's solver). */
export function allCodes(digits: number): string[] {
    const out: string[] = [];
    const walk = (code: string) => {
        if (code.length === digits) return void out.push(code);
        for (const d of '0123456789') if (!code.includes(d)) walk(code + d);
    };
    walk('');
    return out;
}
