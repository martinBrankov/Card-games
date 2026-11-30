/**
 * Which characters an input accepts.
 *  - 'all'     – letters, digits, symbols, space
 *  - 'letters' – letters only (any alphabet: Cyrillic, Latin…), no space
 *  - 'digits'  – 0-9 only
 *  - RegExp    – custom, tested per character, e.g. /[A-Z0-9]/
 */
export type Charset = 'all' | 'letters' | 'digits' | RegExp;

const LETTER = /^\p{L}$/u;
const DIGIT = /^[0-9]$/;
const CONTROL = /[\u0000-\u001f\u007f]/;

export function isCharAllowed(ch: string, charset: Charset): boolean {
    if (!ch || CONTROL.test(ch)) return false;
    switch (charset) {
        case 'all':
            return true;
        case 'letters':
            return LETTER.test(ch);
        case 'digits':
            return DIGIT.test(ch);
        default:
            charset.lastIndex = 0;
            return charset.test(ch);
    }
}

/**
 * The character to actually insert: `ch` if allowed, otherwise its other-case
 * version if that one is allowed (e.g. "a" → "A" for /[A-Z]/), otherwise null.
 */
export function normalizeChar(ch: string, charset: Charset): string | null {
    if (isCharAllowed(ch, charset)) return ch;
    const upper = ch.toLocaleUpperCase();
    if (upper !== ch && isCharAllowed(upper, charset)) return upper;
    const lower = ch.toLocaleLowerCase();
    if (lower !== ch && isCharAllowed(lower, charset)) return lower;
    return null;
}

/** Split into characters (emoji-safe) and keep only the allowed ones (case-corrected if needed). */
export function filterText(text: string, charset: Charset): { kept: string; rejected: number } {
    let kept = '';
    let rejected = 0;
    for (const ch of text) {
        const n = normalizeChar(ch, charset);
        if (n !== null) kept += n;
        else rejected++;
    }
    return { kept, rejected };
}

export function charLength(text: string): number {
    return [...text].length;
}
