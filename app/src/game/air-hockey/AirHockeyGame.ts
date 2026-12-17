import type { Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { World, type StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { AirHockeyFactory, type AirHockeyComponents } from './AirHockeyFactory';
import type { AirHockeyLogic } from './AirHockeyLogic';
import { DEFAULT_AIR_HOCKEY_CONFIG, type AirHockeyConfig } from './config';
import { BOT_LEVELS, HOME, ICE, MID_Y, RINK, botTarget, buildRink, capPuck, clampToHalf, driveMallet, goalOf, servePuck, type RinkBodies } from './rink';
import type { Side } from './rules';
import type { AirHockeyEmitted, AirHockeyPhase } from './types';

export interface AirHockeyCommands {
    restart: void;
}

export interface AirHockeyOutput {
    phase: AirHockeyPhase;
    hit: void;
    goal: { scorer: Side };
    over: { win: boolean };
}

type Emitted<T extends AirHockeyEmitted['type']> = Extract<AirHockeyEmitted, { type: T }>;

/** Two hits closer than this make one sound, ms. */
const HIT_MS = 90;
/** How often Георги's aim changes its little error, s. */
const WOBBLE_S = 0.4;

/**
 * „Аерохокей“ against Георги: your mallet follows your finger in the lower half, his defends on the line
 * where the puck will cross and attacks it in his half (`rink.ts`). Mallets are kinematic bodies driven
 * every physics step, so their speed goes into the puck. `AirHockeyLogic` keeps the score (7 wins).
 */
export class AirHockeyGame extends PhysicsGame<AirHockeyConfig, AirHockeyCommands, AirHockeyOutput> {
    private readonly factory: AirHockeyFactory;
    private logic!: AirHockeyLogic;
    private rink!: RinkBodies;
    private target = HOME.player;
    /** Seconds left of the pause after a goal (the puck waits). */
    private pause = 0;
    private wobble = 0.5;
    private wobbleTime = 0;
    private lastHit = 0;

    constructor(settings: Settings<AirHockeyConfig> | undefined, host: GameHost) {
        super('AirHockey', DEFAULT_AIR_HOCKEY_CONFIG, settings, host);
        this.factory = new AirHockeyFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): AirHockeyComponents {
        return this.parts as AirHockeyComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): AirHockeyComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
        this.startLoop();
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private get playing(): boolean {
        return this.logic.snapshot?.hasTag('playing') ?? false;
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.world = new World({ hz: RINK.hz, iterations: 8 });
        this.rink = buildRink(this.world);
        const art = (key: Parameters<AirHockeyFactory['art']>[0]) => this.factory.art(key);
        if (!art('table')) {
            // drawn rink: the ice, the dark goal mouths, the red centre line and circle, blue goal creases
            const gw = RINK.goal;
            const cx = RINK.width / 2;
            p.field.commands.emit('setAreas', [
                { points: [{ x: ICE.left, y: ICE.top }, { x: ICE.right, y: ICE.top }, { x: ICE.right, y: ICE.bottom }, { x: ICE.left, y: ICE.bottom }], color: 0xe4ecf1 },
                { points: [{ x: cx - gw, y: 0 }, { x: cx + gw, y: 0 }, { x: cx + gw, y: ICE.top }, { x: cx - gw, y: ICE.top }], color: 0x05080c },
                { points: [{ x: cx - gw, y: ICE.bottom }, { x: cx + gw, y: ICE.bottom }, { x: cx + gw, y: RINK.height }, { x: cx - gw, y: RINK.height }], color: 0x05080c },
            ]);
            for (const w of this.rink.walls) this.show(w, { color: 0xb8c2cc, edge: 0x5a6672 });
        }
        this.showMarks();
        this.show(this.rink.puck, { picture: art('puck'), pictureScale: 1.05, color: 0x1e2126, edge: 0xd2453a, layer: 2 });
        this.show(this.rink.mallets.player, { picture: art('malletPlayer'), pictureScale: 1.05, color: 0xc8302a, edge: 0x6a1410, layer: 2 });
        this.show(this.rink.mallets.bot, { picture: art('malletBot'), pictureScale: 1.05, color: 0x2350b8, edge: 0x102a60, layer: 2 });

        this.world.beforeStep = (h) => this.drive(h);
        const aim = (pt: { x: number; y: number }) => (this.target = clampToHalf('player', pt));
        this.listen(p.field.output.on('press'), aim);
        this.listen(p.field.output.on('drag'), aim);

        const on = <T extends AirHockeyEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.faceOff('player');
        });
        on('goal', (e) => {
            const t = this.config.texts;
            const cx = RINK.width / 2;
            this.field.commands.emit('burst', { x: cx, y: e.scorer === 'player' ? ICE.top : ICE.bottom, color: e.scorer === 'player' ? 0xf6dc95 : 0x6a8acc, count: 18, size: 3.5 });
            if (!this.logic.snapshot?.context.winner) this.showBanner({ title: e.scorer === 'player' ? t.goal : t.goalAgainst, subtitle: t.final.replace('{player}', String(e.score.player)).replace('{bot}', String(e.score.bot)), tone: e.scorer === 'player' ? 'success' : 'info' });
            this.pause = this.config.goalPauseMs / 1000;
            this.serveAfter = e.serve;
            this.notify('goal', { scorer: e.scorer });
        });
        on('over', (e) => {
            const t = this.config.texts;
            const win = e.winner === 'player';
            this.showBanner({ title: win ? t.won : t.lost, subtitle: t.final.replace('{player}', String(e.score.player)).replace('{bot}', String(e.score.bot)), tone: win ? 'success' : 'danger' });
            this.notify('over', { win });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private serveAfter: Side | null = null;

    /** The red centre line and circle and the blue goal creases (drawn over a drawn rink only). */
    private showMarks(): void {
        if (this.factory.art('table')) return;
        const cx = RINK.width / 2;
        const arc = (cy: number, down: boolean) => Array.from({ length: 17 }, (_, i) => {
            const a = (i / 16) * Math.PI;
            return { x: cx + Math.cos(a) * 62, y: cy + (down ? 1 : -1) * Math.sin(a) * 62 };
        });
        this.field.commands.emit('setGuides', [
            { points: [{ x: ICE.left, y: MID_Y }, { x: ICE.right, y: MID_Y }], color: 0xc8302a, width: 3, alpha: 0.75 },
            { circle: { x: cx, y: MID_Y, radius: 44 }, color: 0xc8302a, width: 2.5, alpha: 0.7 },
            { points: arc(ICE.top, true), color: 0x2350b8, width: 2.5, alpha: 0.65 },
            { points: arc(ICE.bottom, false), color: 0x2350b8, width: 2.5, alpha: 0.65 },
        ]);
    }

    /** The mallets and the puck back for a face-off in the half of `serve`. */
    private faceOff(serve: Side): void {
        const { puck, mallets } = this.rink;
        servePuck(puck, serve);
        for (const side of ['player', 'bot'] as const) {
            mallets[side].x = HOME[side].x;
            mallets[side].y = HOME[side].y;
            mallets[side].setVelocity(0, 0, 0);
        }
        this.target = HOME.player;
    }

    /** Every physics step: the player's mallet to the finger, Георги's to his target, the puck's speed cap. */
    private drive(h: number): void {
        const { puck, mallets } = this.rink;
        if (this.pause > 0 || !this.playing) {
            mallets.player.setVelocity(0, 0, 0);
            mallets.bot.setVelocity(0, 0, 0);
            return;
        }
        driveMallet(mallets.player, this.target, this.config.playerSpeed, h);
        const level = this.logic.snapshot?.context.level ?? 'medium';
        driveMallet(mallets.bot, botTarget(puck, mallets.bot, level, this.wobble), (BOT_LEVELS[level] ?? BOT_LEVELS.medium).speed, h);
        capPuck(puck);
    }

    protected afterStep(events: StepEvents, dt: number): void {
        const { puck } = this.rink;
        this.wobbleTime -= dt;
        if (this.wobbleTime <= 0) {
            this.wobbleTime = WOBBLE_S;
            this.wobble = Math.random();
        }
        const now = performance.now();
        if (now - this.lastHit > HIT_MS && events.began.some((c) => (c.a === puck || c.b === puck) && c.speed > 90)) {
            this.lastHit = now;
            this.notify('hit');
        }
        if (this.pause > 0) {
            this.pause -= dt;
            if (this.pause <= 0 && this.serveAfter && this.playing) {
                this.hideBanner();
                this.faceOff(this.serveAfter);
                this.serveAfter = null;
            }
            return;
        }
        if (!this.playing) return;
        const scorer = goalOf(puck);
        if (scorer) {
            puck.setVelocity(0, 0, 0);
            this.logic.send({ type: 'GOAL', scorer });
        }
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: AirHockeyPhase = s.hasTag('over') ? 'over' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'over');
        this.p.you.commands.emit('setText', `${t.you} ${s.context.score.player}`);
        this.p.bot.commands.emit('setText', `${this.config.botName} ${s.context.score.bot}`);
    }
}
