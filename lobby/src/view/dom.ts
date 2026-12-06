/** A tiny element builder: `h('a', { class: 'tile', href }, child, 'text')`. */
export function h<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Record<string, string | number | boolean | null | undefined> = {},
    ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (value === null || value === undefined || value === false) continue;
        el.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children) if (child !== null && child !== undefined && child !== false) el.append(child);
    return el;
}

/** „1 игра“, „21 игри“. */
export function gamesCount(n: number): string {
    return `${n} ${n === 1 ? 'игра' : 'игри'}`;
}
