import { escapeHtml } from './dom';
import { highlightLines } from './highlight';

/**
 * A small Markdown renderer for the guide (docs/*.md), enough for what those files use:
 * headings, paragraphs, bullet and numbered lists, tables, fenced code (TypeScript is highlighted),
 * `code`, **bold** and [links](url). The text is escaped first, so the HTML is safe.
 *
 * `link(href)` rewrites link targets (other guide pages → #/guide/<page>).
 */
export function renderMarkdown(markdown: string, link: (href: string) => string): string {
    const lines = markdown.replace(/\r\n/g, '\n').split('\n');
    const out: string[] = [];
    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (!line.trim()) {
            i++;
        } else if (line.startsWith('```')) {
            i = codeBlock(lines, i, out);
        } else if (/^#{1,4} /.test(line)) {
            const level = line.indexOf(' ');
            const text = line.slice(level + 1);
            out.push(`<h${level} id="${slugOf(text)}">${inline(text, link)}</h${level}>`);
            i++;
        } else if (line.startsWith('|')) {
            i = table(lines, i, out, link);
        } else if (/^\s*(-|\d+\.) /.test(line)) {
            i = list(lines, i, out, link);
        } else {
            i = paragraph(lines, i, out, link);
        }
    }
    return out.join('\n');
}

/** Headings as anchors: lower case, spaces → dashes. */
export function slugOf(text: string): string {
    return text
        .toLowerCase()
        .replace(/[`*„“"'()[\]:,.?!]/g, '')
        .trim()
        .replace(/\s+/g, '-');
}

function codeBlock(lines: string[], start: number, out: string[]): number {
    const lang = lines[start].slice(3).trim();
    let end = start + 1;
    while (end < lines.length && !lines[end].startsWith('```')) end++;
    const source = lines.slice(start + 1, end).join('\n');
    const html = lang === 'ts' || lang === 'typescript' ? highlightLines(source).join('\n') : escapeHtml(source);
    out.push(`<pre class="md-code"><code>${html}</code></pre>`);
    return end + 1;
}

function table(lines: string[], start: number, out: string[], link: (href: string) => string): number {
    let end = start;
    while (end < lines.length && lines[end].startsWith('|')) end++;
    const rows = lines.slice(start, end).map(cells);
    const isRule = (row: string[]) => row.every((cell) => /^:?-+:?$/.test(cell));
    const head = rows.length > 1 && isRule(rows[1]) ? rows[0] : null;
    const body = head ? rows.slice(2) : rows;
    const tr = (row: string[], tag: string) => `<tr>${row.map((cell) => `<${tag}>${inline(cell, link)}</${tag}>`).join('')}</tr>`;
    out.push(`<div class="md-table"><table>${head ? `<thead>${tr(head, 'th')}</thead>` : ''}<tbody>${body.map((r) => tr(r, 'td')).join('')}</tbody></table></div>`);
    return end;
}

/** The cells of a table row; `\|` is a pipe inside a cell. */
function cells(row: string): string[] {
    return row
        .trim()
        .replace(/^\||\|$/g, '')
        .split(/(?<!\\)\|/)
        .map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

function list(lines: string[], start: number, out: string[], link: (href: string) => string): number {
    const ordered = /^\s*\d+\. /.test(lines[start]);
    const items: string[] = [];
    let i = start;
    while (i < lines.length && lines[i].trim()) {
        const match = /^\s*(?:-|\d+\.) (.*)$/.exec(lines[i]);
        if (match) items.push(match[1]);
        else items[items.length - 1] += ` ${lines[i].trim()}`; // continuation line
        i++;
    }
    const tag = ordered ? 'ol' : 'ul';
    out.push(`<${tag}>${items.map((item) => `<li>${inline(item, link)}</li>`).join('')}</${tag}>`);
    return i;
}

function paragraph(lines: string[], start: number, out: string[], link: (href: string) => string): number {
    let i = start;
    const text: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(```|#{1,4} |\||\s*(-|\d+\.) )/.test(lines[i])) text.push(lines[i++].trim());
    out.push(`<p>${inline(text.join(' '), link)}</p>`);
    return i;
}

/** `code`, **bold**, [text](href) inside one block of text. */
function inline(text: string, link: (href: string) => string): string {
    const codes: string[] = [];
    const withoutCode = text.replace(/`([^`]+)`/g, (_, code: string) => `\u0000${codes.push(code) - 1}\u0000`);
    return escapeHtml(withoutCode)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, href: string) => {
            const target = link(href.replace(/&amp;/g, '&'));
            const external = /^https?:/.test(target);
            return `<a href="${escapeHtml(target)}"${external ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
        })
        .replace(/\u0000(\d+)\u0000/g, (_, n: string) => `<code>${escapeHtml(codes[Number(n)])}</code>`);
}
