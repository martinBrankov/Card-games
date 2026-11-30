import type { Container } from 'pixi.js';
import { Element } from '@app/elements';

/** Any element or component of the app (they all extend `Element`). */
export type Part = Element<object, object, object>;

export function isPart(node: unknown): node is Part {
    return node instanceof Element;
}

/** `Button` from the label `Button:play`. */
export function kindOf(part: Part): string {
    return String(part.label).split(':')[0];
}

/**
 * The parts directly under a node: its children that are parts, and the parts inside its plain
 * containers (rows, layers…), which are not parts themselves.
 */
export function partChildren(node: Container): Part[] {
    const out: Part[] = [];
    for (const child of node.children) {
        if (isPart(child)) out.push(child);
        else if (child.children?.length) out.push(...partChildren(child as Container));
    }
    return out;
}

/** The part a node belongs to (itself or its nearest part ancestor below `root`). */
export function partParent(node: Container, root: Container): Part | null {
    for (let n: Container | null = node.parent; n && n !== root; n = n.parent) if (isPart(n)) return n;
    return null;
}

/**
 * Address of a part inside a frame: `Kind[i]` per level, `i` = index among the parts of the same
 * kind under the same parent part, e.g. `ActionBar[0]/Button[2]`. Ids are not used: most are
 * counters (`button-17`) that change with the order things are created in.
 */
export function pathOf(part: Part, root: Container): string {
    const segments: string[] = [];
    for (let p: Part | null = part; p; p = partParent(p, root)) {
        const parent = partParent(p, root) ?? root;
        const kind = kindOf(p);
        const index = partChildren(parent).filter((s) => kindOf(s) === kind).indexOf(p);
        segments.unshift(`${kind}[${index}]`);
    }
    return segments.join('/');
}

/** The part at a path, or null. */
export function partAt(path: string, root: Container): Part | null {
    let node: Container = root;
    let found: Part | null = null;
    for (const segment of path.split('/')) {
        const match = /^(.+)\[(\d+)\]$/.exec(segment);
        if (!match) return null;
        found = partChildren(node).filter((s) => kindOf(s) === match[1])[Number(match[2])] ?? null;
        if (!found) return null;
        node = found;
    }
    return found;
}

/** Shown, not faded out, and really on screen. */
export function isShown(node: Container): boolean {
    for (let n: Container | null = node; n; n = n.parent) if (!n.visible || n.alpha <= 0.01 || !n.renderable) return false;
    return true;
}

/** The topmost shown part among `parts` (later = above) whose bounds hold the global point. */
export function partUnder(parts: Part[], x: number, y: number): Part | null {
    for (let i = parts.length - 1; i >= 0; i--) {
        const part = parts[i];
        if (!isShown(part)) continue;
        const b = part.getBounds();
        if (b.width > 0 && b.height > 0 && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) return part;
    }
    return null;
}

/** Every part of a tree, depth first (for the layers list). */
export function walkParts(root: Container, depth = 0, out: { part: Part; depth: number }[] = []): { part: Part; depth: number }[] {
    for (const part of partChildren(root)) {
        out.push({ part, depth });
        walkParts(part, depth + 1, out);
    }
    return out;
}
