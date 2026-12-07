/**
 * A banner tilts towards the pointer like a card in the hand: with the mouse while it hovers, with a
 * finger while it is pressed. Writes `--rx` / `--ry` (degrees) and `--mx` / `--my` (where the light
 * falls, 0…1) on the element; CSS turns them into a 3D turn and a moving gloss.
 *
 * A finger tilts it only after it has rested `HOLD_MS` on the banner: a finger that lands on a banner
 * to scroll the page leaves before that (the browser cancels the press), so a scroll never starts with
 * a banner turning and glowing under it.
 */
import { reducedMotion } from './motion';

const MAX_DEG = 9;
/** Ms a finger rests on a banner before it tilts. */
const HOLD_MS = 140;

export function attachTilt(element: HTMLElement): void {
    if (reducedMotion()) return;
    let frame = 0;
    let pressed = false;
    let hold = 0;
    /** The finger rested long enough (always true for the mouse). */
    let held = false;
    let point: { x: number; y: number } | null = null;

    const apply = () => {
        frame = 0;
        const s = element.style;
        if (!point) {
            s.removeProperty('--rx');
            s.removeProperty('--ry');
            s.removeProperty('--mx');
            s.removeProperty('--my');
            element.classList.remove('tilting');
            return;
        }
        const r = element.getBoundingClientRect();
        const x = Math.min(1, Math.max(0, (point.x - r.left) / r.width));
        const y = Math.min(1, Math.max(0, (point.y - r.top) / r.height));
        s.setProperty('--ry', `${((x - 0.5) * 2 * MAX_DEG).toFixed(2)}deg`);
        s.setProperty('--rx', `${((0.5 - y) * 2 * MAX_DEG).toFixed(2)}deg`);
        s.setProperty('--mx', x.toFixed(3));
        s.setProperty('--my', y.toFixed(3));
        element.classList.add('tilting');
    };
    const schedule = (next: { x: number; y: number } | null) => {
        point = next;
        if (!frame) frame = requestAnimationFrame(apply);
    };

    element.addEventListener('pointerdown', (e) => {
        pressed = true;
        const at = { x: e.clientX, y: e.clientY };
        if (e.pointerType === 'mouse') return schedule(at);
        held = false;
        clearTimeout(hold);
        hold = window.setTimeout(() => {
            held = true;
            schedule(point ?? at);
        }, HOLD_MS);
        point = at;
    });
    element.addEventListener('pointermove', (e) => {
        const at = { x: e.clientX, y: e.clientY };
        if (e.pointerType === 'mouse' || (pressed && held)) schedule(at);
        else if (pressed) point = at;
    });
    const release = () => {
        pressed = false;
        held = false;
        clearTimeout(hold);
        schedule(null);
    };
    element.addEventListener('pointerup', (e) => {
        if (e.pointerType !== 'mouse') return release();
        pressed = false;
    });
    element.addEventListener('pointerleave', release);
    element.addEventListener('pointercancel', release);
}
