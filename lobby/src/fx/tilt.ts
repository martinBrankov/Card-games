/**
 * A banner tilts towards the pointer like a card in the hand: with the mouse while it hovers, with a
 * finger while it is pressed. Writes `--rx` / `--ry` (degrees) and `--mx` / `--my` (where the light
 * falls, 0…1) on the element; CSS turns them into a 3D turn and a moving gloss.
 */
import { reducedMotion } from './motion';

const MAX_DEG = 9;

export function attachTilt(element: HTMLElement): void {
    if (reducedMotion()) return;
    let frame = 0;
    let pressed = false;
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
        schedule({ x: e.clientX, y: e.clientY });
    });
    element.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse' || pressed) schedule({ x: e.clientX, y: e.clientY });
    });
    const release = () => {
        pressed = false;
        schedule(null);
    };
    element.addEventListener('pointerup', (e) => {
        pressed = false;
        if (e.pointerType !== 'mouse') schedule(null);
    });
    element.addEventListener('pointerleave', release);
    element.addEventListener('pointercancel', release);
}
