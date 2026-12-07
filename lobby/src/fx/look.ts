/**
 * Where the viewer „looks from“: x and y in -1…1, from the phone's tilt (gyroscope, Android – iOS
 * would ask for a permission, so it is not used there) or from the mouse on a computer.
 *
 * Only the backdrop's parallax uses them: it calls `follow()` once per frame it draws, which eases the
 * values towards the target. Nothing is written to the page (a custom property on `<html>` changed
 * on every frame made the browser restyle the whole lobby on every frame, on Android all the time).
 */
import { clamp, reducedMotion } from './motion';

/** Degrees of tilt that count as the full -1…1. */
const TILT_RANGE = 25;
/** Part of the way to the target covered in a 60th of a second. */
const SMOOTHING = 0.08;

export class Look {
    x = 0;
    y = 0;
    private targetX = 0;
    private targetY = 0;
    private baseBeta: number | null = null;

    start(): void {
        if (reducedMotion()) return;
        window.addEventListener('pointermove', (e) => {
            if (e.pointerType !== 'mouse') return;
            this.targetX = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
            this.targetY = clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
        });
        const Orientation = (globalThis as { DeviceOrientationEvent?: { requestPermission?: unknown } }).DeviceOrientationEvent;
        if (Orientation && typeof Orientation.requestPermission !== 'function') {
            window.addEventListener('deviceorientation', (e) => {
                if (e.beta === null || e.gamma === null) return;
                this.baseBeta ??= e.beta; // how the phone is held at first = the middle
                this.baseBeta += (e.beta - this.baseBeta) * 0.005; // and it slowly follows a new grip
                this.targetX = clamp(e.gamma / TILT_RANGE, -1, 1);
                this.targetY = clamp((e.beta - this.baseBeta) / TILT_RANGE, -1, 1);
            });
        }
    }

    /** Eases `x` / `y` towards where the viewer looks from; `dt` = seconds since the last call. */
    follow(dt: number): void {
        const k = 1 - Math.pow(1 - SMOOTHING, dt * 60);
        this.x += (this.targetX - this.x) * k;
        this.y += (this.targetY - this.y) * k;
    }
}
