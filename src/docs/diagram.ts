import { escapeHtml } from './dom';

/** Minimal SVG building blocks for the architecture diagrams (boxes + arrows), sized for a phone. */

export const PACKAGE_COLORS: Record<string, string> = {
    core: '#f0b429',
    game: '#a371f7',
    components: '#58a6ff',
    elements: '#3fb950',
    neutral: '#8b9bab',
    accent: '#f0b429',
};

export interface BoxOptions {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    lines?: string[];
    color?: string;
    href?: string;
    /** Smaller text for dense boxes. */
    small?: boolean;
}

export function diagram(width: number, height: number, body: string, label: string): string {
    return `<svg class="diagram" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)}">
<defs>
  <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
    <path d="M0 0 L10 5 L0 10 z" fill="#8b9bab"/>
  </marker>
</defs>${body}</svg>`;
}

export function box({ x, y, w, h, title, lines = [], color = PACKAGE_COLORS.neutral, href, small }: BoxOptions): string {
    const titleSize = small ? 12.5 : 14;
    const lineSize = small ? 10.5 : 11.5;
    const step = small ? 14 : 15.5;
    const text = lines
        .map((line, i) => `<text x="${x + 12}" y="${y + 24 + titleSize / 2 + 6 + i * step}" class="d-line" font-size="${lineSize}">${escapeHtml(line)}</text>`)
        .join('');
    const shape = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" class="d-box" stroke="${color}"/>
<rect x="${x}" y="${y}" width="5" height="${h}" rx="2.5" fill="${color}"/>
<text x="${x + 12}" y="${y + 22}" class="d-title" font-size="${titleSize}" fill="${color}">${escapeHtml(title)}</text>${text}`;
    return href ? `<a href="${href}" class="d-link">${shape}</a>` : shape;
}

export function arrow(x1: number, y1: number, x2: number, y2: number, label = '', dashed = false): string {
    const line = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="d-arrow${dashed ? ' dashed' : ''}" marker-end="url(#arrow)"/>`;
    if (!label) return line;
    const mx = (x1 + x2) / 2 + (x1 === x2 ? 8 : 0);
    const my = (y1 + y2) / 2 + (x1 === x2 ? 4 : -4);
    return `${line}<text x="${mx}" y="${my}" class="d-label" text-anchor="${x1 === x2 ? 'start' : 'middle'}">${escapeHtml(label)}</text>`;
}

/** A path with an arrow head (for arrows that go around boxes). */
export function route(d: string, label = '', lx = 0, ly = 0): string {
    const path = `<path d="${d}" class="d-arrow" fill="none" marker-end="url(#arrow)"/>`;
    return label ? `${path}<text x="${lx}" y="${ly}" class="d-label">${escapeHtml(label)}</text>` : path;
}
