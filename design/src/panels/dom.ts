import { toolTimeout } from '../canvas/clock';

type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined | ((event: Event) => void)>;

/** Tiny DOM builder: `h('button', { class: 'x', onclick: fn }, 'Text')`. `html` sets innerHTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
        if (value === null || value === undefined || value === false) continue;
        if (typeof value === 'function') el.addEventListener(key.replace(/^on/, ''), value as EventListener);
        else if (key === 'html') el.innerHTML = String(value);
        else if (key in el && key !== 'list' && key !== 'type') (el as unknown as Record<string, unknown>)[key] = value;
        else el.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children) if (child !== null && child !== undefined && child !== false) el.append(child instanceof Node ? child : String(child));
    return el;
}

/** Replace all children. */
export function fill(el: HTMLElement, ...children: Child[]): void {
    el.replaceChildren(...children.filter((c): c is Node | string | number => c !== null && c !== undefined && c !== false).map((c) => (c instanceof Node ? c : String(c))));
}

/** Short Bulgarian date: „30.11 14:05“. */
export function when(iso: string): string {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A small message at the top of the screen. */
export function toast(text: string, kind: 'info' | 'error' = 'info'): void {
    const el = h('div', { class: `toast ${kind}` }, text);
    document.body.append(el);
    requestAnimationFrame(() => el.classList.add('show'));
    toolTimeout(() => {
        el.classList.remove('show');
        toolTimeout(() => el.remove(), 300);
    }, kind === 'error' ? 5000 : 2200);
}
