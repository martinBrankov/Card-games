/** Tiny DOM helpers for the docs site (no framework). */

type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | number | boolean | ((event: Event) => void) | undefined>;

/** h('a', { href: '#/x', class: 'link' }, 'text', child) */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
        if (value === undefined || value === false) continue;
        if (typeof value === 'function') el.addEventListener(key.replace(/^on/, ''), value);
        else if (key === 'html') el.innerHTML = String(value);
        else el.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children.flat()) if (child) el.append(child);
    return el;
}

export function escapeHtml(text: string): string {
    return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** First paragraph of a doc comment. */
export function summary(doc: string): string {
    return doc.split(/\n\s*\n/)[0].replace(/\s*\n\s*/g, ' ').trim();
}

/** A doc comment as HTML: paragraphs, `code`, bullet lines. */
export function docHtml(doc: string): string {
    return doc
        .split(/\n\s*\n/)
        .map((block) => {
            const lines = block.split('\n');
            if (lines.every((l) => /^\s*[-•]/.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-•]\s*/, ''))}</li>`).join('')}</ul>`;
            return `<p>${inline(block)}</p>`;
        })
        .join('');
}

function inline(text: string): string {
    return escapeHtml(text)
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\{@link\s+([^}]+)\}/g, '<code>$1</code>')
        .replace(/\n/g, '<br>');
}
