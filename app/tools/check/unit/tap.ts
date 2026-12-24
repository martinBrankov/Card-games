/**
 * A finger for tests: finds what can be tapped on a scene and sends it the events a real tap sends
 * (down, up, tap, with the point in every coordinate system), without a renderer.
 */
import { Container, Point, Rectangle } from 'pixi.js';

export interface TapTarget {
    part: Container;
    /** A point inside it, on the scene. */
    x: number;
    y: number;
}

const EVENTS = ['pointerdown', 'pointertap', 'pointerup', 'click', 'tap', 'touchstart', 'touchend'];

/** The visible parts under `root` that listen for a pointer, front last (as they are drawn). */
export function tappable(root: Container): Container[] {
    const found: Container[] = [];
    const visit = (part: Container, passive: boolean) => {
        if (!part.visible || part.alpha === 0 || part.destroyed) return;
        const mode = part.eventMode;
        const off = passive || mode === 'none';
        if (!off && (mode === 'static' || mode === 'dynamic') && EVENTS.some((name) => part.listenerCount(name) > 0)) found.push(part);
        if (!off && part.interactiveChildren !== false) for (const child of [...part.children]) visit(child as Container, off);
    };
    visit(root, false);
    return found;
}

/** The box of a part on the scene: its hit area when it has a rectangular one, else what it draws. */
export function boxOf(part: Container): Rectangle {
    const area = part.hitArea;
    if (area instanceof Rectangle) {
        const a = part.toGlobal(new Point(area.x, area.y));
        const b = part.toGlobal(new Point(area.x + area.width, area.y + area.height));
        return new Rectangle(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    }
    const { x, y, width, height } = part.getBounds();
    return new Rectangle(x, y, width, height);
}

let pointer = 1;

/** The event object handlers get: the parts of `FederatedPointerEvent` the app reads. */
export function pointerEvent(target: Container, type: string, x: number, y: number): never {
    const global = new Point(x, y);
    return {
        type, target, currentTarget: target, pointerType: 'touch', pointerId: pointer, button: 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, detail: 1,
        global, screen: global, client: global, page: global, movement: new Point(), globalX: x, globalY: y, clientX: x, clientY: y, x, y, pressure: 0.5, timeStamp: performance.now(),
        shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, nativeEvent: {}, defaultPrevented: false,
        getLocalPosition: (part: Container, point?: Point, from?: Point) => part.toLocal(from ?? global, undefined, point),
        stopPropagation(this: { propagationStopped: boolean }) { this.propagationStopped = true; },
        stopImmediatePropagation(this: { propagationStopped: boolean }) { this.propagationStopped = true; },
        preventDefault() {}, composedPath: () => [target], propagationStopped: false,
    } as never;
}

/** Sends `type` to `part` and up through its parents, like Pixi does, until a handler stops it. */
function send(part: Container, type: string, x: number, y: number): void {
    const event = pointerEvent(part, type, x, y) as { propagationStopped: boolean; currentTarget: Container };
    for (let node: Container | null = part; node && !event.propagationStopped; node = node.parent) {
        event.currentTarget = node;
        if (node.eventMode === 'static' || node.eventMode === 'dynamic') node.emit(type as never, event as never);
    }
}

/** Presses `part` at a point of the scene, moves to `to` (a drag) and lets go. */
export function tapAt(part: Container, x: number, y: number, to = { x, y }): void {
    pointer++;
    send(part, 'pointerover', x, y);
    send(part, 'pointerdown', x, y);
    if (part.destroyed) return;
    if (to.x !== x || to.y !== y) {
        for (const step of [0.5, 1]) {
            const px = x + (to.x - x) * step;
            const py = y + (to.y - y) * step;
            if (part.destroyed) return;
            send(part, 'pointermove', px, py);
            send(part, 'globalpointermove', px, py);
        }
    }
    if (part.destroyed) return;
    send(part, 'pointerup', to.x, to.y);
    if (!part.destroyed && to.x === x && to.y === y) send(part, 'pointertap', x, y);
    if (!part.destroyed) send(part, 'pointerout', to.x, to.y);
}

/** Presses the middle of a part. */
export function tap(part: Container): void {
    const box = boxOf(part);
    tapAt(part, box.x + box.width / 2, box.y + box.height / 2);
}

/** The text a part shows, all its labels together. */
export function textOf(part: Container): string {
    const own = typeof (part as unknown as { text?: unknown }).text === 'string' ? (part as unknown as { text: string }).text : '';
    return [own, ...part.children.map((child) => textOf(child as Container))].filter(Boolean).join(' ').trim();
}

/** The first visible tappable part that shows exactly `text`. */
export function byText(root: Container, text: string): Container | null {
    return tappable(root).filter((part) => textOf(part) === text).at(-1) ?? null;
}

/** A small seeded generator, so a failure repeats. */
export function seeded(seed: number): () => number {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const kept: Container[] = [];

/** Remembers a part of a test, for `dropKept` after it. */
export function keep<T extends Container>(part: T): T {
    kept.push(part);
    return part;
}

/** Destroys the parts of a test (a part that stays may keep an animation, and with it the process, running). */
export function dropKept(): void {
    for (const part of kept.splice(0)) if (!part.destroyed) part.destroy({ children: true });
}
