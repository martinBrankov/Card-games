/**
 * The moving background behind the lobby: golden dust that rises and twinkles, and large faint card
 * suits (♠ ♥ ♦ ♣) drifting and turning slowly, in two depths that shift with `Look` (parallax).
 *
 * One fixed canvas under everything (pointer-events: none). Sprites are drawn once into small
 * canvases and stamped each frame; the amount follows the screen area; it stops while the page is
 * hidden and draws a single still frame with reduced motion. To stay light on a phone it draws at 1×
 * (soft dust does not need more), at most `FPS` times a second, and holds still while the page
 * scrolls (`fx/scrolling.ts`).
 */
import type { Look } from './look';
import { reducedMotion } from './motion';
import { onScrolling } from './scrolling';

const GOLD = '#e2b85a';
const SUITS = ['♠', '♥', '♦', '♣'];
const MAX_DPR = 1;
/** Frames drawn per second at most. */
const FPS = 30;

interface Mote {
    x: number;
    y: number;
    /** size in css px */
    size: number;
    /** rise speed, px / s */
    speed: number;
    sway: number;
    phase: number;
    alpha: number;
    twinkle: number;
    /** 0.2 (far) … 1 (near): parallax and speed */
    depth: number;
    sprite: HTMLCanvasElement;
    spin: number;
    angle: number;
}

/** A small canvas with something drawn on it. */
function sprite(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    draw(canvas.getContext('2d')!, size);
    return canvas;
}

export class Backdrop {
    readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private motes: Mote[] = [];
    private width = 0;
    private height = 0;
    private last = 0;
    private frame = 0;
    private readonly dust: HTMLCanvasElement;
    private readonly suits: HTMLCanvasElement[];

    constructor(private readonly look: Look) {
        this.canvas = document.createElement('canvas');
        this.canvas.className = 'backdrop';
        this.canvas.setAttribute('aria-hidden', 'true');
        this.ctx = this.canvas.getContext('2d')!;
        this.dust = sprite(32, (ctx, s) => {
            const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
            g.addColorStop(0, 'rgba(255, 244, 205, 1)');
            g.addColorStop(0.25, 'rgba(240, 200, 110, 0.85)');
            g.addColorStop(1, 'rgba(226, 184, 90, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, s, s);
        });
        this.suits = SUITS.map((suit) =>
            sprite(128, (ctx, s) => {
                ctx.fillStyle = GOLD;
                ctx.font = `${s * 0.8}px Georgia, "Noto Serif", serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(suit, s / 2, s / 2 + s * 0.04);
            }),
        );
    }

    mount(parent: HTMLElement): void {
        parent.prepend(this.canvas);
        this.resize();
        window.addEventListener('resize', () => this.resize());
        if (reducedMotion()) {
            this.draw(0);
            return;
        }
        document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.loop()));
        onScrolling((scrolling) => (scrolling ? this.stop() : this.loop()));
        this.loop();
    }

    private stop(): void {
        cancelAnimationFrame(this.frame);
        this.frame = 0;
    }

    private loop(): void {
        if (this.frame || document.hidden) return;
        this.last = performance.now();
        const tick = (now: number) => {
            this.frame = requestAnimationFrame(tick);
            if (now - this.last < 1000 / FPS - 2) return;
            const dt = Math.min(0.05, (now - this.last) / 1000);
            this.last = now;
            this.step(dt);
            this.draw(now / 1000);
        };
        this.frame = requestAnimationFrame(tick);
    }

    private resize(): void {
        const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = Math.round(this.width * dpr);
        this.canvas.height = Math.round(this.height * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const area = this.width * this.height;
        const dust = Math.min(90, Math.round(area / 7000));
        const suits = Math.min(14, 4 + Math.round(area / 90000));
        this.motes = [...Array.from({ length: dust }, () => this.makeDust(true)), ...Array.from({ length: suits }, (_, i) => this.makeSuit(i, true))];
    }

    private makeDust(anywhere: boolean): Mote {
        const depth = 0.25 + Math.random() * 0.75;
        return {
            x: Math.random() * this.width,
            y: anywhere ? Math.random() * this.height : this.height + 10,
            size: (1.5 + Math.random() * 4.5) * depth,
            speed: (6 + Math.random() * 16) * depth,
            sway: 6 + Math.random() * 14,
            phase: Math.random() * Math.PI * 2,
            alpha: 0.25 + Math.random() * 0.55,
            twinkle: 0.6 + Math.random() * 2,
            depth,
            sprite: this.dust,
            spin: 0,
            angle: 0,
        };
    }

    private makeSuit(i: number, anywhere: boolean): Mote {
        const depth = 0.2 + Math.random() * 0.5;
        return {
            x: Math.random() * this.width,
            y: anywhere ? Math.random() * this.height : this.height + 80,
            size: 34 + Math.random() * 60,
            speed: 3 + Math.random() * 7,
            sway: 10 + Math.random() * 20,
            phase: Math.random() * Math.PI * 2,
            alpha: 0.035 + Math.random() * 0.05,
            twinkle: 0,
            depth,
            sprite: this.suits[i % this.suits.length],
            spin: (Math.random() - 0.5) * 0.25,
            angle: Math.random() * Math.PI * 2,
        };
    }

    private step(dt: number): void {
        this.look.follow(dt);
        this.motes.forEach((m, i) => {
            m.y -= m.speed * dt;
            m.angle += m.spin * dt;
            if (m.y < -100) this.motes[i] = m.sprite === this.dust ? this.makeDust(false) : this.makeSuit(i, false);
        });
    }

    private draw(time: number): void {
        const { ctx } = this;
        ctx.clearRect(0, 0, this.width, this.height);
        const lx = this.look.x * 26;
        const ly = this.look.y * 18;
        for (const m of this.motes) {
            const x = m.x + Math.sin(time * 0.6 + m.phase) * m.sway - lx * m.depth;
            const y = m.y - ly * m.depth;
            const twinkle = m.twinkle ? 0.55 + 0.45 * Math.sin(time * m.twinkle + m.phase) : 1;
            ctx.globalAlpha = m.alpha * twinkle;
            if (m.spin) {
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(m.angle + Math.sin(time * 0.3 + m.phase) * 0.2);
                ctx.drawImage(m.sprite, -m.size / 2, -m.size / 2, m.size, m.size);
                ctx.restore();
            } else ctx.drawImage(m.sprite, x - m.size / 2, y - m.size / 2, m.size, m.size);
        }
        ctx.globalAlpha = 1;
    }
}
