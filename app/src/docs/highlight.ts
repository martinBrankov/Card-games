import { escapeHtml } from './dom';

/** A small TypeScript highlighter: comments, strings, numbers, keywords, types. Returns one HTML string per line. */

const KEYWORDS = new Set(
    'import export from const let var function class extends implements interface type return if else for while do of in new this super private protected public readonly static abstract override async await void null undefined true false as typeof keyof declare get set switch case default break continue throw try catch finally instanceof enum never unknown any string number boolean satisfies yield'.split(' '),
);

const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\[\s\S]|[^`\\])*`)|(\b0x[0-9a-fA-F_]+\b|\b\d[\d_]*(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)/g;

interface Token {
    text: string;
    cls: string | null;
}

function tokenize(source: string): Token[] {
    const tokens: Token[] = [];
    let last = 0;
    for (const match of source.matchAll(TOKEN)) {
        const index = match.index ?? 0;
        if (index > last) tokens.push({ text: source.slice(last, index), cls: null });
        const [text, comment, string, number, word] = match;
        let cls: string | null = null;
        if (comment) cls = 'c-comment';
        else if (string) cls = 'c-string';
        else if (number) cls = 'c-number';
        else if (word && KEYWORDS.has(word)) cls = 'c-keyword';
        else if (word && /^[A-Z]/.test(word)) cls = 'c-type';
        else if (word && source[index + word.length] === '(') cls = 'c-call';
        tokens.push({ text, cls });
        last = index + text.length;
    }
    if (last < source.length) tokens.push({ text: source.slice(last), cls: null });
    return tokens;
}

/** Highlighted lines (tokens spanning lines are split, so every line stands alone). */
export function highlightLines(source: string): string[] {
    const lines: string[] = [''];
    for (const token of tokenize(source)) {
        token.text.split('\n').forEach((part, i) => {
            if (i > 0) lines.push('');
            if (!part) return;
            const html = escapeHtml(part);
            lines[lines.length - 1] += token.cls ? `<span class="${token.cls}">${html}</span>` : html;
        });
    }
    return lines;
}
