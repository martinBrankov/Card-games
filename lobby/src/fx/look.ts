/**
 * Where the viewer „looks from“: x and y in -1…1, from the phone's tilt (gyroscope, Android – iOS
 * would ask for a permission, so it is not used there) or from the mouse on a computer.
 *
 * The values are smoothed and written to `<html>` as `--look-x` / `--look-y` (the gloss on the
 * banners follows them) and read by the backdrop for its parallax.
 */
import { clamp, reducedMotion } from './motion';

/** Degrees of tilt that count as the full -1…1. */
const TILT_RANGE = 25;
const SMOOTHING = 0.08;

export class Look {
    x = 0;
    y = 0;
    private targetX = 0;
    private targetY = 0;
    private baseBeta: number | null = null;
    private frame = 0;

    start(): void {
        if (reducedMotion()) return;
        window.addEventListener('pointermove', (e) => {
            if (e.pointerType !== 'mouse') return;
            this.targetX = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
            this.targetY = clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
            this.wake();
        });
        const Orientation = (globalThis as { DeviceOrientationEvent?: { requestPermission?: unknown } }).DeviceOrientationEvent;
        if (Orientation && typeof Orientation.requestPermission !== 'function') {
            window.addEventListener('deviceorientation', (e) => {
                if (e.beta === null || e.gamma === null) return;
                this.baseBeta ??= e.beta; // how the phone is held at first = the middle
                this.baseBeta += (e.beta - this.baseBeta) * 0.005; // and it slowly follows a new grip
                this.targetX = clamp(e.gamma / TILT_RANGE, -1, 1);
                this.targetY = clamp((e.beta - this.baseBeta) / TILT_RANGE, -1, 1);
                this.wake();
            });
        }
    }

    private wake(): void {
        if (!this.frame) this.frame = requestAnimationFrame(() => this.step());
    }

    /** Eases towards the target; stops when it is there. */
    private step(): void {
        this.frame = 0;
        this.x += (this.targetX - this.x) * SMOOTHING;
        this.y += (this.targetY - this.y) * SMOOTHING;
        const root = document.documentElement.style;
        root.setProperty('--look-x', this.x.toFixed(3));
        root.setProperty('--look-y', this.y.toFixed(3));
        if (Math.abs(this.targetX - this.x) + Math.abs(this.targetY - this.y) > 0.002) this.wake();
    }
}
