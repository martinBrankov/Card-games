/**
 * Opening a game with a flourish: golden sparks burst from the tap, a golden light spreads from that
 * point over the screen, then the game's page opens (≈ 0.45 s). A tap with a modifier key / middle
 * button keeps the browser's own behaviour (new tab); with reduced motion the page opens at once.
 * Coming back with the browser's back button (page restored from its cache) clears the overlay.
 */
import { reducedMotion } from './motion';

const SPARKS = 16;
const LEAVE_MS = 450;

/** Golden sparks flying out of (x, y) in page-fixed coordinates. */
export function burst(x: number, y: number, count = SPARKS): void {
    if (reducedMotion()) return;
    const layer = document.createElement('div');
    layer.className = 'sparks';
    layer.style.left = `${x}px`;
    layer.style.top = `${y}px`;
    for (let i = 0; i < count; i++) {
        const spark = document.createElement('span');
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const distance = 40 + Math.random() * 70;
        spark.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
        spark.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
        spark.style.setProperty('--size', `${3 + Math.random() * 5}px`);
        spark.style.setProperty('--delay', `${Math.random() * 60}ms`);
        layer.append(spark);
    }
    document.body.append(layer);
    setTimeout(() => layer.remove(), 900);
}

/** Lets links inside `root` (`a[data-leave]`) open with the flourish. */
export function leaveOnClick(root: HTMLElement): void {
    root.addEventListener('click', (e) => {
        const link = (e.target as Element).closest<HTMLAnchorElement>('a[data-leave]');
        if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (reducedMotion()) return;
        e.preventDefault();
        const r = link.getBoundingClientRect();
        const x = e.clientX || r.left + r.width / 2;
        const y = e.clientY || r.top + r.height / 2;
        burst(x, y);
        link.classList.add('launching');
        const veil = document.createElement('div');
        veil.className = 'leave-veil';
        veil.style.setProperty('--x', `${x}px`);
        veil.style.setProperty('--y', `${y}px`);
        document.body.append(veil);
        setTimeout(() => location.assign(link.href), LEAVE_MS);
    });
    window.addEventListener('pageshow', (e) => {
        if (!e.persisted) return;
        document.querySelectorAll('.leave-veil, .sparks').forEach((el) => el.remove());
        document.querySelectorAll('.launching').forEach((el) => el.classList.remove('launching'));
    });
}
