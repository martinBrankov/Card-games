import { type Subscription } from 'rxjs';
import type { FieldArea, FieldGuide, FieldPoint, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { fromSide } from '../base/sides';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { BLAST, COLUMN, DRIVE, FIELD, HEALTH, aimAt, aimDots, body, botShot, fly, groundAt, launch, pivot, reach, seeded, standing, type BotLevel, type CannonState, type Ground, type Player, type Pt, type Shell, type Shot } from './battlefield';
import { CANNONS_BLEED, CannonsFactory, type CannonsComponents } from './CannonsFactory';
import type { CannonsLogic } from './CannonsLogic';
import { DEFAULT_CANNONS_CONFIG, type CannonsConfig } from './config';
import { isBot } from './moves';
import type { CannonsContext, CannonsEmitted, CannonsMode, CannonsPhase } from './types';

export interface CannonsCommands {
    restart: void;
}

export interface CannonsOutput {
    phase: CannonsPhase;
    fire: void;
    boom: void;
    won: void;
    lost: void;
}

type Emitted<T extends CannonsEmitted['type']> = Extract<CannonsEmitted, { type: T }>;

/** A frame longer than this counts as this long (a hidden tab, a slow phone), s. */
const MAX_FRAME = 0.05;
/** A finger this far from the barrel's pivot is full power, px. */
const AIM_REACH = 150;
/** Field ids of the cannons' parts (+ the player), the shell and the blast. */
const VIEW = { carriage: 100, barrel: 110, flag: 120, shell: 130, blast: 140 };
/** The carriage (its wheels' feet this far into the ground), the barrel (this much of it behind the pivot), the pennant on its pole behind the cannon, px. */
const CARRIAGE = { w: 46, h: 32, sink: 3 };
const BARREL = { w: 38, h: 13, back: 9 };
const FLAG = { w: 14, h: 30, behind: 17, up: 17 };
const SHELL_R = 5;
/** The blast's picture: as big as this at its biggest, for this long, ms. */
const BLAST_PICTURE = { size: 70, ms: 420 };
/** The earth's repeat, and the grass strip along the ground's top (its grass stands this far above the line), px. */
const EARTH_TILE = 120;
const STRIP = { height: 36, above: 13 };
/** A scorched crater's rim: this thick, this dark. */
const SCORCH = { depth: 5, color: 0x2a1a10, alpha: 0.55 };
/** The ground reaches this far past the field (under the bleed its end is never seen), px. */
const REACH = { x: CANNONS_BLEED.x + 30, y: CANNONS_BLEED.bottom + 30 };
/** Each side's colour: the health bar, the drawn pennant. */
const SIDE = [0xd8b040, 0xc0392b] as const;
const HEALTH_BAR = { width: 40, above: 52, thick: 5 };
/** The smoke trail behind a shell: this many dots. */
const TRAIL = 24;
const WIND_ARROW = { y: 20, base: 12, long: 54 };
/** A cannon rolls to where it drove at this speed, px/s. */
const ROLL_SPEED = 70;
/** Where a cannon can still drive this turn: a dashed line along the ground, this far under its surface, px. */
const TRACK = { below: 3, color: 0xfff4d6, alpha: 0.7 };
/** Георги drives away when the last blast was this close to him, a press every this many ms. */
const DODGE = { near: BLAST * 1.6, everyMs: 170 };

/**
 * „Канонада“: two cannons on the hills fire at each other in turn – you on the left against Георги (three
 * levels) or two people on one phone. Drag from your cannon to aim (the direction is the angle, the distance
 * the power; dots show the start of the arc), then „Огън“. The shell flies in a parabola, the wind of the turn
 * carries it; where it falls it blows a hole in the ground (`battlefield.ts`), the earth settles and the
 * cannons with it. A blast near a cannon hurts it; the one left whole wins. `CannonsLogic` holds the battle.
 */
export class CannonsGame extends PuzzleGame<CannonsConfig, CannonsCommands, CannonsOutput> {
    private readonly factory: CannonsFactory;
    private logic!: CannonsLogic;
    private loop: Subscription | null = null;
    private drawnGround: Ground | null = null;
    private shell: Shell | null = null;
    private trail: Pt[] = [];
    private aiming = false;
    /** The player has aimed this turn (the hint shows the angle and power). */
    private touched = false;
    private blastAt: Pt | null = null;
    private blastMs = 0;
    private waitMs = 0;
    private botMs = 0;
    private botPlan: { from: Shot; to: Shot; ms: number } | null = null;
    /** Георги's drive away from the last blast: which way, presses left; decided once a turn. */
    private botDrive: { dir: -1 | 1; presses: number; ms: number } | null = null;
    private botDecided = false;
    /** Where the last shell came down (Георги drives away when it was near him). */
    private lastBlast: Pt | null = null;
    /** Where each cannon is drawn (it rolls to where it drove); null = where it stands. */
    private shownX: [number | null, number | null] = [null, null];

    constructor(settings: Settings<CannonsConfig> | undefined, host: GameHost) {
        super('Cannons', DEFAULT_CANNONS_CONFIG, settings, host);
        this.factory = new CannonsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): CannonsComponents {
        return this.parts as CannonsComponents;
    }

    private get field(): PhysicsField {
        return this.p.field;
    }

    private get ctx(): CannonsContext | null {
        return this.logic?.snapshot?.context ?? null;
    }

    private get phase(): CannonsPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('aiming') ? 'aiming' : s?.hasTag('flying') ? 'flying' : s?.hasTag('settling') ? 'settling' : 'over';
    }

    protected screen(): CannonsComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ mode: modeOf(level), seed: newSeed() });
        this.startLoop();
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'PLAY', mode: modeOf(level), seed: newSeed() });
    }

    protected stopLogic(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), (pt) => {
            if (!this.humanAims()) return;
            this.aiming = true;
            this.aimTo(pt);
        });
        this.listen(p.field.output.on('drag'), (pt) => {
            if (this.aiming && this.humanAims()) this.aimTo(pt);
        });
        this.listen(p.field.output.on('release'), () => {
            this.aiming = false;
        });
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'NEW') this.newGame(this.level);
            if (!this.humanAims()) return;
            if (id === 'FIRE') this.logic.send({ type: 'FIRE' });
            if (id === 'LEFT' || id === 'RIGHT') this.logic.send({ type: 'MOVE', dir: id === 'LEFT' ? -1 : 1 });
        });

        const on = <T extends CannonsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('battle', () => this.newBattle());
        on('turn', () => {
            this.touched = false;
            this.botMs = 0;
            this.botPlan = null;
            this.botDrive = null;
            this.botDecided = false;
            this.trail = [];
        });
        on('moved', (e) => {
            if (e.blocked) this.field.commands.emit('pulse', VIEW.carriage + e.turn);
        });
        on('fired', (e) => this.fired(e.turn, e.shot));
        on('blast', (e) => {
            this.lastBlast = e.impact.out ? null : e.impact.at;
            this.blast(this.lastBlast);
        });
        on('over', (e) => this.over(e.winner));
        this.listen(this.logic.state$, () => this.showState());
    }

    // ---------------------------------------------------------------- the loop

    private startLoop(): void {
        this.loop?.unsubscribe();
        let last: number | null = null;
        this.loop = this.sceneFrames().subscribe(({ timestamp }) => {
            const dt = last === null ? 0 : Math.min(MAX_FRAME, Math.max(0, (timestamp - last) / 1000));
            last = timestamp;
            this.frame(dt);
        });
    }

    /** One frame: the shell flies, the blast fades, the pause after it runs out, Георги aims. */
    private frame(dt: number): void {
        const ctx = this.ctx;
        if (!ctx) return;
        const phase = this.phase;
        if (phase === 'flying' && this.shell) this.flyShell(ctx, dt);
        if (this.blastMs > 0) this.fadeBlast(dt);
        if (phase === 'settling' && this.waitMs > 0) {
            this.waitMs -= dt * 1000;
            if (this.waitMs <= 0) this.logic.send({ type: 'READY' });
        }
        if (phase === 'aiming' && isBot(ctx) && !this.onlineTable) this.botAims(ctx, dt);
        this.roll(ctx, dt);
    }

    /** The cannons roll to where they drove. */
    private roll(ctx: CannonsContext, dt: number): void {
        for (const p of [0, 1] as const) {
            const at = this.shownX[p];
            const to = ctx.cannons[p].x;
            if (at === null || Math.abs(at - to) < 0.05) continue;
            const step = Math.sign(to - at) * Math.min(Math.abs(to - at), ROLL_SPEED * dt);
            this.shownX[p] = at + step;
            const seen = this.seen(ctx, p);
            this.showCannon(p, seen, ctx.aims[p], false);
        }
    }

    /** Cannon `p` as drawn now (rolling to where it drove: standing on the ground on its way). */
    private seen(ctx: CannonsContext, p: Player): CannonState {
        const c = ctx.cannons[p];
        const x = this.shownX[p];
        return x === null || Math.abs(x - c.x) < 0.05 ? c : standing(ctx.ground, x, c.health);
    }

    private flyShell(ctx: CannonsContext, dt: number): void {
        const shell = this.shell!;
        const impact = fly(shell, dt, ctx.ground, ctx.cannons, ctx.wind, ctx.turn);
        this.trail.push({ ...shell.at });
        if (this.trail.length > TRAIL) this.trail.shift();
        if (impact) {
            this.shell = null;
            this.field.commands.emit('removeBody', VIEW.shell);
            this.logic.send({ type: 'LANDED', impact });
            return;
        }
        this.field.commands.emit('moveBodies', [{ id: VIEW.shell, x: shell.at.x, y: shell.at.y }]);
        this.showGuides(ctx);
    }

    /** Георги drives away if the last blast was near him, thinks a moment, turns his barrel to the shot he chose, and fires. */
    private botAims(ctx: CannonsContext, dt: number): void {
        if (!this.botDecided) {
            this.botDecided = true;
            this.botDrive = this.dodge(ctx);
        }
        const drive = this.botDrive;
        if (drive) {
            drive.ms += dt * 1000;
            if (drive.ms < DODGE.everyMs) return;
            drive.ms = 0;
            drive.presses--;
            if (drive.presses <= 0) this.botDrive = null;
            this.logic.send({ type: 'MOVE', dir: drive.dir });
            return;
        }
        this.botMs += dt * 1000;
        if (!this.botPlan) {
            if (this.botMs < this.config.botThinkMs) return;
            const rnd = seeded(ctx.seed + ctx.shots * 7907 + 13);
            const to = botShot(ctx.ground, ctx.cannons, 1, ctx.wind, ctx.mode as BotLevel, ctx.botShots, rnd);
            this.botPlan = { from: ctx.aims[1], to, ms: 0 };
        }
        const plan = this.botPlan;
        plan.ms += dt * 1000;
        const k = Math.min(1, plan.ms / this.config.botTurnMs);
        const e = k * k * (3 - 2 * k);
        this.showBarrel(1, ctx.cannons[1], { angle: plan.from.angle + (plan.to.angle - plan.from.angle) * e, power: plan.to.power });
        if (k < 1) return;
        this.botPlan = null;
        this.logic.send({ type: 'AIM', shot: plan.to });
        this.logic.send({ type: 'FIRE' });
    }

    /** Away from the last blast when it came down near Георги (the way he can go further), or not at all. */
    private dodge(ctx: CannonsContext): { dir: -1 | 1; presses: number; ms: number } | null {
        const blast = this.lastBlast;
        const me = body(ctx.cannons[1]);
        if (!blast || Math.hypot(blast.x - me.x, blast.y - me.y) > DODGE.near) return null;
        const [low, high] = reach(ctx.ground, ctx.cannons[1], 1, DRIVE.turn);
        const away: -1 | 1 = blast.x < me.x ? 1 : -1;
        const room = (dir: -1 | 1) => (dir < 0 ? ctx.cannons[1].x - low : high - ctx.cannons[1].x);
        const dir = room(away) >= 10 ? away : (-away as -1 | 1);
        const presses = Math.ceil(Math.min(DRIVE.turn, room(dir)) / DRIVE.step);
        return presses > 0 ? { dir, presses, ms: 0 } : null;
    }

    // ---------------------------------------------------------------- aiming and firing

    /** A person aims now (not Георги, not during a flight). */
    private humanAims(): boolean {
        const ctx = this.ctx;
        return !!ctx && this.phase === 'aiming' && !isBot(ctx);
    }

    private aimTo(pt: FieldPoint): void {
        const ctx = this.ctx!;
        this.touched = true;
        this.logic.send({ type: 'AIM', shot: aimAt(ctx.cannons[ctx.turn], pt, AIM_REACH) });
    }

    private fired(turn: Player, shot: Shot): void {
        const ctx = this.ctx;
        if (!ctx) return;
        const l = launch(ctx.cannons[turn], shot);
        this.shell = { at: { ...l.at }, v: { ...l.v }, time: 0 };
        this.trail = [];
        const f = this.field.commands;
        f.emit('addBody', { id: VIEW.shell, shape: { type: 'circle', radius: SHELL_R }, x: l.at.x, y: l.at.y, picture: this.factory.art('shell'), pictureScale: 1.15, color: 0x2a2a2c, edge: 0x101012, layer: 3 });
        f.emit('burst', { x: l.at.x, y: l.at.y, color: 0xd8d0c0, count: 10, size: 3 });
        this.notify('fire');
    }

    /** The shell came down at `at` (null: it left the field): fire and smoke, the blast's picture; the pause before the next turn. */
    private blast(at: Pt | null): void {
        this.waitMs = this.config.blastPauseMs;
        if (!at) return;
        const f = this.field.commands;
        f.emit('burst', { x: at.x, y: at.y, color: 0xffa632, count: 26, size: 4 });
        f.emit('burst', { x: at.x, y: at.y, color: 0x5a4632, count: 18, size: 5 });
        this.blastAt = at;
        this.blastMs = BLAST_PICTURE.ms;
        this.notify('boom');
    }

    private fadeBlast(dt: number): void {
        this.blastMs = Math.max(0, this.blastMs - dt * 1000);
        const k = this.blastMs / BLAST_PICTURE.ms;
        const at = this.blastAt;
        if (!at || k <= 0) {
            this.field.commands.emit('removeBody', VIEW.blast);
            return;
        }
        const size = BLAST_PICTURE.size * (0.55 + 0.45 * Math.sqrt(1 - k));
        this.field.commands.emit('addBody', { id: VIEW.blast, shape: { type: 'circle', radius: size / 2 }, x: at.x, y: at.y - size * 0.25, picture: this.factory.art('blast'), color: 0xffa632, alpha: Math.min(1, k * 1.6), layer: 3 });
    }

    private over(winner: Player | 'draw'): void {
        const t = this.config.texts;
        const ctx = this.ctx;
        const two = ctx?.mode === 'two';
        if (winner === 'draw') this.showBanner({ title: t.draw, subtitle: t.drawDetails, tone: 'info' });
        else if (two) this.showBanner({ title: t.playerWon.replace('{who}', winner === 0 ? t.player1 : t.player2), tone: 'success' });
        else if (winner === 0) this.showBanner({ title: t.won, subtitle: t.wonDetails, tone: 'success' });
        else this.showBanner({ title: t.lost, subtitle: t.lostDetails, tone: 'warning' });
        if (!two && winner === 0) this.notify('won');
        if (!two && winner === 1) this.notify('lost');
    }

    // ---------------------------------------------------------------- drawing

    private newBattle(): void {
        this.hideBanner();
        this.shownX = [null, null];
        this.lastBlast = null;
        this.shell = null;
        this.trail = [];
        this.blastMs = 0;
        this.waitMs = 0;
        this.drawnGround = null;
        const f = this.field.commands;
        f.emit('setBodies', []);
    }

    private showState(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        const t = this.config.texts;
        const phase = this.phase;
        this.notify('phase', phase);
        if (ctx.ground !== this.drawnGround) {
            this.drawnGround = ctx.ground;
            this.field.commands.emit('setAreas', this.groundAreas(ctx.ground));
        }
        for (const p of [0, 1] as const) {
            if (this.shownX[p] === null || phase !== 'aiming') this.shownX[p] = ctx.cannons[p].x;
            this.showCannon(p, this.seen(ctx, p), ctx.aims[p], phase === 'over' && ctx.cannons[p].health <= 0);
        }
        const [left, right] = this.names(ctx.mode);
        this.showTurn(phase === 'over' ? phase : ctx.turn === 0 ? 'player' : 'bot');
        this.p.left.commands.emit('setName', left);
        this.p.right.commands.emit('setName', right);
        this.p.left.commands.emit('setScore', String(ctx.cannons[0].health));
        this.p.right.commands.emit('setScore', String(ctx.cannons[1].health));
        const strength = Math.round(Math.abs(ctx.wind) / (FIELD.wind / 10));
        this.p.wind.commands.emit('setText', `${t.wind} ${strength === 0 ? '' : ctx.wind < 0 ? '← ' : '→ '}${strength}`);
        this.p.hint.commands.emit('setText', this.hint(ctx, phase));
        const human = phase === 'aiming' && !isBot(ctx);
        this.p.tools.commands.emit('showOnly', human ? ['LEFT', 'FIRE', 'RIGHT'] : phase === 'over' ? ['NEW'] : []);
        if (human) {
            const [low, high] = reach(ctx.ground, ctx.cannons[ctx.turn], ctx.turn, DRIVE.turn - ctx.moved);
            this.p.tools.commands.emit('setEnabled', { id: 'LEFT', enabled: low < ctx.cannons[ctx.turn].x - 0.5 });
            this.p.tools.commands.emit('setEnabled', { id: 'RIGHT', enabled: high > ctx.cannons[ctx.turn].x + 0.5 });
        }
        this.showGuides(ctx);
    }

    private names(mode: CannonsMode): [string, string] {
        const t = this.config.texts;
        return mode === 'two' ? [t.player1, t.player2] : [t.you, t.bot];
    }

    private hint(ctx: CannonsContext, phase: CannonsPhase): string {
        const t = this.config.texts;
        if (phase !== 'aiming') return '';
        if (isBot(ctx)) return t.botTurn;
        if (this.touched) {
            const aim = ctx.aims[ctx.turn];
            const deg = Math.round((aim.angle * 180) / Math.PI);
            return t.aiming.replace('{angle}', String(ctx.turn === 0 ? deg : 180 - deg)).replace('{power}', String(Math.round(aim.power * 100)));
        }
        return ctx.mode === 'two' ? t.playerTurn.replace('{who}', this.names(ctx.mode)[ctx.turn]) : t.hint;
    }

    /** A cannon: its pennant behind, the barrel, the carriage over it (a wrecked one lies darker). */
    private showCannon(p: Player, c: CannonState, aim: Shot, wrecked: boolean): void {
        const f = this.field.commands;
        const sin = Math.sin(c.lean);
        const cos = Math.cos(c.lean);
        const up = CARRIAGE.h / 2 - CARRIAGE.sink;
        f.emit('addBody', { id: VIEW.carriage + p, shape: { type: 'box', width: CARRIAGE.w, height: CARRIAGE.h }, x: c.x + sin * up, y: c.y - cos * up, angle: c.lean, picture: this.factory.art('carriage'), mirror: p === 1, color: 0x6a4424, edge: 0x2a1a0a, alpha: wrecked ? 0.55 : 1, layer: 2 });
        const rear = p === 0 ? -1 : 1;
        f.emit('addBody', {
            id: VIEW.flag + p,
            shape: { type: 'box', width: FLAG.w, height: FLAG.h },
            x: c.x + cos * rear * FLAG.behind + sin * FLAG.up,
            y: c.y + sin * rear * FLAG.behind - cos * FLAG.up,
            angle: c.lean,
            picture: this.factory.art(fromSide(['flagLeft', 'flagRight'] as const, this.logic.side)[p]),
            mirror: p === 1,
            color: fromSide(SIDE, this.logic.side)[p],
            edge: 0x3a2a10,
            alpha: wrecked ? 0 : 1,
            layer: 0,
        });
        if (!(p === 1 && this.botPlan)) this.showBarrel(p, c, aim, wrecked);
    }

    private showBarrel(p: Player, c: CannonState, aim: Shot, wrecked = false): void {
        const pv = pivot(c);
        const along = BARREL.w / 2 - BARREL.back;
        const angle = wrecked ? (p === 0 ? -0.25 : Math.PI + 0.25) : aim.angle;
        this.field.commands.emit('addBody', {
            id: VIEW.barrel + p,
            shape: { type: 'box', width: BARREL.w, height: BARREL.h },
            x: pv.x + Math.cos(angle) * along,
            y: pv.y - Math.sin(angle) * along,
            angle: -angle,
            flip: Math.cos(angle) < 0,
            picture: this.factory.art('barrel'),
            color: 0x8a6a34,
            edge: 0x3a2a10,
            alpha: wrecked ? 0.55 : 1,
            layer: 1,
        });
    }

    /** The ground: the earth, the grass on the untouched stretches, the scorched rims of the craters. */
    private groundAreas(g: Ground): FieldArea[] {
        const last = g.top.length - 1;
        const surface = (from: number, to: number): Pt[] => {
            const pts = [];
            for (let i = from; i <= to; i++) pts.push({ x: i * COLUMN, y: g.top[i] });
            if (from === 0) pts.unshift({ x: -REACH.x, y: g.top[0] });
            if (to === last) pts.push({ x: FIELD.width + REACH.x, y: g.top[last] });
            return simplify(pts, 0.6);
        };
        const bottom = FIELD.height + REACH.y;
        const whole = surface(0, last);
        const areas: FieldArea[] = [
            {
                points: [...whole, { x: whole[whole.length - 1].x, y: bottom }, { x: whole[0].x, y: bottom }],
                picture: this.factory.art('earth'),
                color: 0x6a4428,
                tile: EARTH_TILE,
            },
        ];
        const strip = this.factory.art('ground');
        for (const [from, to, burnt] of runs(g.burnt)) {
            const top = surface(Math.max(0, from - (burnt ? 0 : 1)), Math.min(last, to + (burnt ? 0 : 1)));
            if (top.length < 2) continue;
            const depth = burnt ? SCORCH.depth : 3;
            const band = [...top, ...top.map((q) => ({ x: q.x, y: q.y + depth })).reverse()];
            if (burnt) areas.push({ points: band, color: SCORCH.color, alpha: SCORCH.alpha });
            else if (strip) areas.push({ points: band, color: 0x000000, alpha: 0, trims: [{ picture: strip, faces: 'up', height: STRIP.height, sink: STRIP.height - STRIP.above }] });
            else areas.push({ points: band, color: 0x6a9a3a });
        }
        return areas;
    }

    /** The wind's arrow, the health bars, the marker over the cannon on turn, the aiming dots, the shell's trail. */
    private showGuides(ctx: CannonsContext): void {
        const guides: FieldGuide[] = [];
        const cx = FIELD.width / 2;
        const y = WIND_ARROW.y;
        const strength = Math.abs(ctx.wind) / FIELD.wind;
        if (strength < 0.05) guides.push({ circle: { x: cx, y, radius: 3 }, color: 0xfff4d6, width: 2, alpha: 0.8 });
        else {
            const dir = Math.sign(ctx.wind);
            const half = (WIND_ARROW.base + strength * WIND_ARROW.long) / 2;
            const tip = { x: cx + dir * half, y };
            guides.push({ points: [{ x: cx - dir * half, y }, tip], color: 0xfff4d6, width: 3, alpha: 0.9 });
            guides.push({ points: [{ x: tip.x - dir * 8, y: y - 6 }, tip, { x: tip.x - dir * 8, y: y + 6 }], color: 0xfff4d6, width: 3, alpha: 0.9 });
        }
        const phase = this.phase;
        if (phase === 'aiming' && !isBot(ctx)) guides.push(...this.track(ctx));
        for (const p of [0, 1] as const) {
            const c = this.seen(ctx, p);
            const top = c.y - HEALTH_BAR.above;
            const left = c.x - HEALTH_BAR.width / 2;
            guides.push({ points: [{ x: left, y: top }, { x: left + HEALTH_BAR.width, y: top }], color: 0x1a120a, width: HEALTH_BAR.thick + 2, alpha: 0.75 });
            if (c.health > 0) guides.push({ points: [{ x: left, y: top }, { x: left + (HEALTH_BAR.width * c.health) / HEALTH, y: top }], color: fromSide(SIDE, this.logic.side)[p], width: HEALTH_BAR.thick, alpha: 1 });
            if (phase === 'aiming' && ctx.turn === p) guides.push({ points: [{ x: c.x - 5, y: top - 13 }, { x: c.x + 5, y: top - 13 }, { x: c.x, y: top - 6 }, { x: c.x - 5, y: top - 13 }], color: 0xfff4d6, width: 2.5, alpha: 0.95 });
        }
        if (phase === 'aiming' && !isBot(ctx)) for (const dot of aimDots(ctx.cannons[ctx.turn], ctx.aims[ctx.turn])) guides.push({ circle: { x: dot.x, y: dot.y, radius: 1.7 }, color: 0xfff4d6, width: 2, alpha: 0.85 });
        this.trail.forEach((q, i) => guides.push({ circle: { x: q.x, y: q.y, radius: 1 + (i / TRAIL) * 1.6 }, color: 0xe8e0d0, width: 1.5, alpha: 0.15 + (i / TRAIL) * 0.45 }));
        this.field.commands.emit('setGuides', guides);
    }

    /** How far the cannon on turn can still drive: a dashed line along the ground between the two ends, with a tick at each. */
    private track(ctx: CannonsContext): FieldGuide[] {
        const c = ctx.cannons[ctx.turn];
        const [low, high] = reach(ctx.ground, c, ctx.turn, DRIVE.turn - ctx.moved);
        if (high - low < 1) return [];
        const points: Pt[] = [];
        for (let x = low; x < high; x += COLUMN) points.push({ x, y: groundAt(ctx.ground, x) + TRACK.below });
        points.push({ x: high, y: groundAt(ctx.ground, high) + TRACK.below });
        const tick = (x: number): FieldGuide => ({ points: [{ x, y: groundAt(ctx.ground, x) + TRACK.below - 5 }, { x, y: groundAt(ctx.ground, x) + TRACK.below + 4 }], color: TRACK.color, width: 2.5, alpha: TRACK.alpha });
        return [{ points, color: TRACK.color, width: 2, alpha: TRACK.alpha, dashed: true }, tick(low), tick(high)];
    }
}

/** The battle's mode from the menu's level id. */
function modeOf(level: string): CannonsMode {
    return level === 'easy' || level === 'hard' || level === 'two' ? level : 'medium';
}

function newSeed(): number {
    return Math.floor(Math.random() * 2 ** 31);
}

/** The stretches of equal flags: [first, last, flag]. */
function runs(flags: readonly boolean[]): [number, number, boolean][] {
    const out: [number, number, boolean][] = [];
    let start = 0;
    for (let i = 1; i <= flags.length; i++) {
        if (i === flags.length || flags[i] !== flags[start]) {
            out.push([start, i - 1, flags[start]]);
            start = i;
        }
    }
    return out;
}

/** A line with the points that lie (within `tolerance` px) on the straight between their neighbours left out (Ramer–Douglas–Peucker). */
function simplify(points: Pt[], tolerance: number): Pt[] {
    if (points.length < 3) return points;
    const a = points[0];
    const b = points[points.length - 1];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let worst = 0;
    let at = 0;
    for (let i = 1; i < points.length - 1; i++) {
        const q = points[i];
        const d = Math.abs((b.x - a.x) * (a.y - q.y) - (a.x - q.x) * (b.y - a.y)) / length;
        if (d > worst) [worst, at] = [d, i];
    }
    if (worst <= tolerance) return [a, b];
    return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}
