import { BlurFilter, type Container } from 'pixi.js';

/** Only the layer below a dialog is filtered. Cap the offscreen pass at
 * logical resolution even when the game canvas uses a high device ratio. */
const filters = new WeakMap<Container, BlurFilter>();

export function popupBlur(target: Container, active: boolean, strength = 4) {
    if (target.destroyed) return;
    let blur = filters.get(target);
    if (!blur && active) {
        blur = new BlurFilter({ strength, quality: 2, resolution: 1 });
        blur.repeatEdgePixels = true;
        filters.set(target, blur);
        target.once('destroyed', () => blur?.destroy());
    }
    if (!blur) return;
    const current = target.filters ?? [];
    if (current.includes(blur) === active) return;
    target.filters = active ? [...current, blur] : current.filter(filter => filter !== blur);
}
