import { RenderLayer } from 'pixi.js';
import type { Container, PointData } from 'pixi.js';
import { ease, tween, type Easing, type TweenHandle } from './tween';

/** Running motion per object, so a new move cancels the old one instead of fighting it. */
const layers = new WeakMap<Container, RenderLayer>();
const raised = new WeakMap<Container, RenderLayer>();

/** Preserve local transforms and hit testing while rendering a flying piece above the table. */
function raise(obj: Container): void {
    let root = obj;
    // Keep moving pieces above the controls but inside the scene blurred by a modal.
    while (root.parent && root.label !== 'game-content') root = root.parent;
    if (root === obj || !root.parent && !obj.parent?.parent) return;
    let layer = layers.get(root);
    if (!layer || layer.destroyed) {
        layer = new RenderLayer();
        layers.set(root, layer);
    }
    // `as Container`: the cloud-session typecheck compiles pixi's sources, where RenderLayer does not match ContainerChild.
    if (root.children.at(-1) !== layer) root.addChild(layer as Container);
    layer.attach(obj);
    raised.set(obj, layer);
}

function lower(obj: Container): void {
    const layer = raised.get(obj);
    if (layer && !layer.destroyed && !obj.destroyed) layer.detach(obj);
    raised.delete(obj);
}

const active = new WeakMap<Container, TweenHandle[]>();

export function stopMotion(obj: Container): void {
    for (const h of active.get(obj) ?? []) h.stop();
    lower(obj);
    active.delete(obj);
}

export interface MoveOptions {
    duration?: number;
    easing?: Easing;
    rotation?: number;
    scale?: number;
    /** Turn the object over during the move (if it has a `flip(duration)` method, e.g. a card). */
    flip?: boolean;
    /** Wait before starting (ms). */
    delay?: number;
}

/**
 * Move `obj` into `to` and animate it to `point` (in `to`'s coordinates).
 * It is re-parented first without visually jumping (global position / scale are kept).
 */
export async function moveTo(obj: Container, to: Container, point: PointData, options: MoveOptions = {}): Promise<void> {
    if (options.delay) await wait(options.delay);
    if (obj.destroyed || to.destroyed) return;
    stopMotion(obj);
    reparent(obj, to);
    raise(obj);

    const duration = options.duration ?? 320;
    const easing = options.easing ?? ease.outQuad;
    const handles: TweenHandle[] = [
        tween(obj, { x: point.x, y: point.y, rotation: options.rotation ?? 0 }, duration, easing),
    ];
    if (options.scale !== undefined) handles.push(tween(obj.scale, { x: options.scale, y: options.scale }, duration, easing));
    active.set(obj, handles);

    const flippable = obj as Container & { flip?: (duration: number) => Promise<void> };
    const flip = options.flip && typeof flippable.flip === 'function' ? flippable.flip(duration) : Promise.resolve();
    await Promise.all([...handles.map((h) => h.done), flip]);
    if (active.get(obj) === handles) { lower(obj); active.delete(obj); }
}

/** Change parent but keep the same place / size on screen. Assumes parents are not rotated. */
export function reparent(obj: Container, to: Container): void {
    if (obj.parent === to) return;
    const global = obj.getGlobalPosition();
    const fromScale = obj.parent ? obj.parent.worldTransform.a : 1;
    const toScale = to.worldTransform.a || 1;
    to.addChild(obj);
    const local = to.toLocal(global);
    obj.position.set(local.x, local.y);
    obj.scale.set((obj.scale.x * fromScale) / toScale, (obj.scale.y * fromScale) / toScale);
}

/** Animate several cards to one point (e.g. collecting a trick), one after another. */
export async function gather(cards: Container[], to: Container, point: PointData, options: MoveOptions & { stagger?: number } = {}): Promise<void> {
    const stagger = options.stagger ?? 60;
    await Promise.all(cards.map((c, i) => moveTo(c, to, point, { ...options, delay: (options.delay ?? 0) + i * stagger })));
}

export function wait(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
}
