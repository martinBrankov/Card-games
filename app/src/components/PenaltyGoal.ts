import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export type PenaltyMode = 'shoot' | 'keep';

export interface PenaltyGoalConfig {
    width: number;
    height: number;
    /** The goal in metres (half its width, its height) and px a metre on the goal's plane. */
    goal: { half: number; height: number };
    scale: number;
    /** Where the goal line is on screen, px from the top. */
    goalLine: number;
    /** The penalty spot on screen. */
    spot: { x: number; y: number };
    /** The keeper's middle at rest, m above the grass. */
    keeperY: number;
    assets: {
        penaltiesStandsImage: string | null;
        penaltiesTurfImage: string | null;
        grass: number;
        grassStripe: number;
        lines: number;
        posts: number;
        net: number;
        keeper: number;
        gloves: number;
        skin: number;
        shooter: number;
        ball: number;
        /** Pictures (asset aliases); missing = drawn. */
        keeperImage: string | null;
        shooterImage: string | null;
        ballImage: string | null;
    };
}

export interface PenaltyGoalCommands {
    setSurround: { left: number; top: number; right: number; bottom: number };
    setMode: PenaltyMode;
    /** Ball on the spot, keeper in the middle, the taker back. */
    reset: void;
    /** The ball flies to a point of the goal (m) in `flight` s; then `arrived`. */
    kick: { x: number; y: number; flight: number };
    /** The keeper goes to (m), starting after `after` s, arriving at `at` s. */
    keeper: { x: number; y: number; after: number; at: number };
    /** The taker runs up (leaning to a side) for `ms`; then `kicked`. */
    runUp: { lean: number; ms: number };
    setInteractive: boolean;
}

export interface PenaltyGoalOutput {
    /** The player's kick: the goal point aimed at (m) and the power (0–1). */
    shoot: { x: number; y: number; power: number };
    /** The player, keeping, tapped where to dive (m). */
    dive: { x: number; y: number };
    arrived: void;
    kicked: void;
}

const DEFAULTS: PenaltyGoalConfig = {
    width: 360,
    height: 420,
    goal: { half: 3.66, height: 2.44 },
    scale: 41,
    goalLine: 180,
    spot: { x: 180, y: 360 },
    keeperY: 1.0,
    assets: {
        penaltiesStandsImage: null,
        penaltiesTurfImage: null,
        grass: 0x2e7d32,
        grassStripe: 0x388e3c,
        lines: 0xffffff,
        posts: 0xfafafa,
        net: 0xe0e0e0,
        keeper: 0xf9a825,
        gloves: 0x43a047,
        skin: 0xd7a27c,
        shooter: 0xc62828,
        ball: 0xffffff,
        keeperImage: null,
        shooterImage: null,
        ballImage: null,
    },
};

/** A press this close to the ball starts a kick, px. */
const GRAB = 70;

/**
 * A penalty seen from behind the spot (Дузпи): the pitch in perspective, the goal and its net, the keeper, the
 * ball and – when the player keeps – the taker. Shooting: a slide from the ball up to the goal (where it is let go
 * is the aim, its speed the power). Keeping: a tap on the goal is where to dive. Animations of the kick, the dive
 * and the run-up come from the game. Origin = top-left.
 */
export class PenaltyGoal extends Component<PenaltyGoalConfig, PenaltyGoalCommands, PenaltyGoalOutput> {
    private readonly pitch = new Graphics();
    private readonly keeperView = new Container({ label: 'keeper' });
    private readonly shooterView = new Container({ label: 'taker' });
    private readonly ballView = new Container({ label: 'ball' });
    private readonly shadow = new Graphics();
    private mode: PenaltyMode = 'shoot';
    private tapsOn = true;
    private press: { x: number; y: number; t: number } | null = null;

    constructor(settings?: Settings<PenaltyGoalConfig>, context?: ComponentContext) {
        super('PenaltyGoal', DEFAULTS, settings, context);
        this.addChild(this.pitch, this.keeperView, this.shadow, this.shooterView, this.ballView);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => this.onDown(e));
        this.on('pointerup', (e: FederatedPointerEvent) => this.onUp(e));
        this.on('pointerupoutside', (e: FederatedPointerEvent) => this.onUp(e));
        this.onCommand('setMode', (mode) => {
            this.mode = mode;
            this.shooterView.visible = mode === 'keep';
        });
        this.onCommand('setSurround', (bounds) => this.drawPitch(bounds));
        this.onCommand('reset', () => this.reset());
        this.onCommand('kick', ({ x, y, flight }) => this.kick(x, y, flight));
        this.onCommand('keeper', (k) => this.dive(k.x, k.y, k.after, k.at));
        this.onCommand('runUp', ({ lean, ms }) => this.runUp(lean, ms));
        this.onCommand('setInteractive', (on) => {
            this.tapsOn = on;
            if (!on) this.press = null;
        });
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    /** Screen px of a goal point (m). */
    private onGoal(x: number, y: number): { x: number; y: number } {
        return { x: this.config.width / 2 + x * this.config.scale, y: this.config.goalLine - y * this.config.scale };
    }

    /** Goal metres of a screen point. */
    private toGoal(px: number, py: number): { x: number; y: number } {
        return { x: (px - this.config.width / 2) / this.config.scale, y: (this.config.goalLine - py) / this.config.scale };
    }

    protected render(): void {
        this.drawPitch();
        this.drawKeeper();
        this.drawShooter();
        this.drawBall();
        this.reset();
    }

    private drawPitch(bounds?: PenaltyGoalCommands['setSurround']): void {
        const { width, height, goal, scale, goalLine, spot, assets } = this.config;
        const g = this.pitch.clear();
        const x = bounds ? bounds.left - 1 : 0;
        const y = bounds ? bounds.top - 1 : 0;
        const w = width - 2 * x;
        const horizon = goalLine - 30;
        const grassHeight = (bounds?.bottom ?? height) - horizon + 1;
        const stands = this.loadedTexture(assets.penaltiesStandsImage);
        if (stands) g.texture(stands, 0xffffff, x, y, w, horizon - y);
        else g.rect(x, y, w, horizon - y).fill(0x10241a);
        const turf = this.loadedTexture(assets.penaltiesTurfImage);
        if (turf) g.texture(turf, 0xffffff, x, horizon, w, grassHeight);
        else for (let k = 0; k < 8; k++) {
            g.rect(x, horizon + k * grassHeight / 8, w, grassHeight / 8).fill(k % 2 ? assets.grass : assets.grassStripe);
        }
        const gl = this.onGoal(-goal.half, 0);
        const gr = this.onGoal(goal.half, 0);
        // the goal area and the box, wider as they come nearer
        g.moveTo(gl.x - 30, goalLine).lineTo(gl.x - 52, goalLine + 46).lineTo(gr.x + 52, goalLine + 46).lineTo(gr.x + 30, goalLine);
        g.moveTo(0, goalLine).lineTo(width, goalLine);
        g.moveTo(-60, goalLine + 140).lineTo(width + 60, goalLine + 140);
        g.stroke({ color: assets.lines, width: 2, alpha: 0.85 });
        g.circle(spot.x, spot.y + 4, 3).fill(assets.lines);
        // the net behind and the posts
        const top = goalLine - goal.height * scale;
        for (let x = gl.x; x <= gr.x + 0.5; x += 15) g.moveTo(x, top).lineTo(x + (x - width / 2) * 0.06, goalLine - 6);
        for (let y = top; y <= goalLine; y += 13) g.moveTo(gl.x, y).lineTo(gr.x, y);
        g.stroke({ color: assets.net, width: 1, alpha: 0.35 });
        g.moveTo(gl.x, goalLine).lineTo(gl.x, top).lineTo(gr.x, top).lineTo(gr.x, goalLine).stroke({ color: assets.posts, width: 6, join: 'round' });
        this.hitArea = new Rectangle(0, 0, width, height);
    }

    private drawKeeper(): void {
        const { assets, scale } = this.config;
        for (const child of this.keeperView.removeChildren()) child.destroy();
        const picture = this.loadedTexture(assets.keeperImage);
        if (picture) {
            const s = new Sprite(picture);
            s.anchor.set(0.5);
            s.height = scale * 2;
            s.scale.x = s.scale.y;
            this.keeperView.addChild(s);
            return;
        }
        const g = new Graphics();
        g.roundRect(-13, -18, 26, 40, 7).fill(assets.keeper).stroke({ color: 0x000000, width: 1, alpha: 0.4 });
        g.roundRect(-11, 22, 9, 18, 3).fill(0x263238).roundRect(2, 22, 9, 18, 3).fill(0x263238);
        g.circle(0, -27, 9).fill(assets.skin);
        g.moveTo(-12, -12).lineTo(-26, -30).moveTo(12, -12).lineTo(26, -30).stroke({ color: assets.keeper, width: 7, cap: 'round' });
        g.circle(-27, -32, 6).fill(assets.gloves).circle(27, -32, 6).fill(assets.gloves);
        this.keeperView.addChild(g);
    }

    private drawShooter(): void {
        const { assets } = this.config;
        for (const child of this.shooterView.removeChildren()) child.destroy();
        const picture = this.loadedTexture(assets.shooterImage);
        if (picture) {
            const s = new Sprite(picture);
            s.anchor.set(0.5, 1);
            s.height = 110;
            s.scale.x = s.scale.y;
            this.shooterView.addChild(s);
            return;
        }
        // the taker from behind: back, shorts, legs, head
        const g = new Graphics();
        g.roundRect(-16, -78, 32, 44, 8).fill(assets.shooter);
        g.roundRect(-15, -36, 30, 16, 4).fill(0xfafafa);
        g.roundRect(-13, -20, 10, 22, 3).fill(assets.skin).roundRect(3, -20, 10, 22, 3).fill(assets.skin);
        g.circle(0, -88, 11).fill(0x4e342e);
        this.shooterView.addChild(g);
        this.shooterView.visible = this.mode === 'keep';
    }

    private drawBall(): void {
        const { assets } = this.config;
        for (const child of this.ballView.removeChildren()) child.destroy();
        const picture = this.loadedTexture(assets.ballImage);
        if (picture) {
            const s = new Sprite(picture);
            s.anchor.set(0.5);
            s.width = 24;
            s.height = 24;
            this.ballView.addChild(s);
            return;
        }
        const g = new Graphics().circle(0, 0, 12).fill(assets.ball).stroke({ color: 0x222222, width: 1.2 });
        g.poly([0, -5, 4.8, -1.5, 3, 4, -3, 4, -4.8, -1.5]).fill(0x222222);
        this.ballView.addChild(g);
    }

    private reset(): void {
        const { spot } = this.config;
        const k = this.onGoal(0, this.config.keeperY);
        this.keeperView.position.set(k.x, k.y);
        this.keeperView.rotation = 0;
        this.ballView.position.set(spot.x, spot.y);
        this.ballView.scale.set(1);
        this.shadow.clear();
        this.shooterView.position.set(spot.x - 46, this.config.height + 6);
        this.shooterView.rotation = 0;
    }

    private kick(x: number, y: number, flight: number): void {
        const { spot } = this.config;
        const end = this.onGoal(x, y);
        const ground = this.onGoal(x, 0);
        const p = { t: 0 };
        const draw = () => {
            const t = p.t;
            const bx = spot.x + (end.x - spot.x) * t;
            const groundY = spot.y + (ground.y - spot.y) * t;
            // a little lift on the way (a lob arc on top of the straight line)
            const by = spot.y + (end.y - spot.y) * t - Math.sin(Math.PI * t) * 18;
            this.ballView.position.set(bx, by);
            this.ballView.scale.set(1 - 0.5 * t);
            this.shadow.clear().ellipse(bx, groundY + 4, 9 * (1 - 0.5 * t), 3 * (1 - 0.5 * t)).fill({ color: 0x000000, alpha: 0.3 });
        };
        draw();
        void tween(p, { t: 1 }, flight * 1000, ease.outQuad, draw).done.then(() => !this.destroyed && this.notify('arrived'));
    }

    private dive(x: number, y: number, after: number, at: number): void {
        const to = this.onGoal(x, y);
        const from = { x: this.keeperView.x, y: this.keeperView.y };
        const dx = to.x - from.x;
        const turn = Math.max(-1.4, Math.min(1.4, (dx / 120) * 1.4));
        setTimeout(() => {
            if (this.keeperView.destroyed) return;
            const ms = Math.max(80, (at - after) * 1000);
            void tween(this.keeperView, { x: to.x, y: to.y, rotation: turn }, ms, ease.outQuad);
        }, Math.max(0, after) * 1000);
    }

    private runUp(lean: number, ms: number): void {
        const { spot } = this.config;
        this.shooterView.visible = true;
        this.shooterView.position.set(spot.x - 46 * lean - 10, this.config.height + 6);
        void tween(this.shooterView, { x: spot.x - 18 * lean, y: spot.y + 34, rotation: 0.12 * lean }, ms, ease.inQuad).done.then(() => !this.destroyed && this.notify('kicked'));
    }

    private onDown(e: FederatedPointerEvent): void {
        if (!this.tapsOn) return;
        const p = this.toLocal(e.global);
        if (this.mode === 'keep') {
            if (p.y < this.config.goalLine + 30) this.notify('dive', this.toGoal(p.x, Math.min(p.y, this.config.goalLine)));
            return;
        }
        const { spot } = this.config;
        if (Math.hypot(p.x - spot.x, p.y - spot.y) <= GRAB) this.press = { x: p.x, y: p.y, t: performance.now() };
    }

    /** A slide up from the ball: where it ends is the aim (carried up to the goal if it stops short), its speed the power. */
    private onUp(e: FederatedPointerEvent): void {
        const press = this.press;
        this.press = null;
        if (!press || !this.tapsOn || this.mode !== 'shoot') return;
        const p = this.toLocal(e.global);
        const dy = press.y - p.y;
        if (dy < 40) return;
        const ms = Math.max(30, performance.now() - press.t);
        const speed = (Math.hypot(p.x - press.x, p.y - press.y) / ms) * 1000;
        const power = Math.max(0, Math.min(1, (speed - 300) / 1500));
        let aim = this.toGoal(p.x, p.y);
        if (p.y > this.config.goalLine) {
            // stopped short of the goal: on along the same line to the goal line, low
            const k = (press.y - this.config.goalLine) / dy;
            const x = press.x + (p.x - press.x) * k;
            aim = { x: this.toGoal(x, 0).x, y: 0.3 };
        }
        this.notify('shoot', { x: aim.x, y: Math.max(0.05, aim.y), power });
    }
}
