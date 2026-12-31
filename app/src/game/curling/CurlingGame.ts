import { addToLevel } from '../base/GameStorage';
import type { FieldGuide, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { fromSide } from '../base/sides';
import { type Body, type StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { CurlingFactory, type CurlingComponents } from './CurlingFactory';
import type { CurlingLogic } from './CurlingLogic';
import { DEFAULT_CURLING_CONFIG, type CurlingConfig } from './config';
import { ENDS, STONES } from './rules';
import { FIELD, HOUSE, SHEET, STONE_R, buildSheet, deliver, glide, still, sweepOut, type SheetBodies, type Team, type Throw } from './sheet';
import type { CurlingEmitted, CurlingPhase } from './types';

export interface CurlingCommands {
    restart: void;
}

export interface CurlingOutput {
    phase: CurlingPhase;
    thrown: void;
    knock: void;
    end: { mine: boolean | null };
    won: void;
    lost: void;
}

type Emitted<T extends CurlingEmitted['type']> = Extract<CurlingEmitted, { type: T }>;

const WINS_KEY = 'curling.wins';
const MID = (SHEET.left + SHEET.right) / 2;
/** The pull: px → px/s, between these. */
const PULL = { min: 20, max: 140 };
const SPEED = { min: 160, max: 330 };
const GRAB = 60;
/** The stones of the player and the opponent, as against the computer. */
const STONE_LOOKS = [{ color: 0xd32f2f, edge: 0x5c5c5c, art: 'red' }, { color: 0xfbc02d, edge: 0x5c5c5c, art: 'yellow' }] as const;
const GHOST_ID = 99999;

/**
 * „Кърлинг“: the sheet in the shared physics `World` (`sheet.ts`) on a `PhysicsField`. The player pulls the stone at
 * the hack back like a slingshot (a dotted path on the easy level and online) and sweeps by holding a finger on the ice; the
 * bot's throws come planned from `CurlingLogic`. When everything is still, the stones in play go to the logic.
 */
export class CurlingGame extends PhysicsGame<CurlingConfig, CurlingCommands, CurlingOutput> {
    private readonly factory: CurlingFactory;
    private logic!: CurlingLogic;
    private sheet!: SheetBodies;
    private moving: Body | null = null;
    private time = 0;
    private pull: { x: number; y: number } | null = null;
    private turn = 1;
    private sweeping = false;
    private wait: ReturnType<typeof setTimeout> | null = null;
    private note = '';
    /** Frames since the stone left the hand; the other player's sweeping still to come (at a table of the server). */
    private frames = 0;
    private sweeps: { on: boolean; frame: number }[] = [];

    constructor(settings: Settings<CurlingConfig> | undefined, host: GameHost) {
        super('Curling', DEFAULT_CURLING_CONFIG, settings, host);
        this.factory = new CurlingFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): CurlingComponents {
        return this.parts as CurlingComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): CurlingComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
        this.drawSheet();
        this.setUp();
        this.startLoop();
    }

    protected newGame(level: string): void {
        this.clearWait();
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.clearWait();
        this.stopLoop();
        this.logic?.destroy();
    }

    private clearWait(): void {
        if (this.wait) clearTimeout(this.wait);
        this.wait = null;
    }

    private drawSheet(): void {
        const rect = (l: number, r: number, t: number, b: number) => [{ x: l, y: t }, { x: r, y: t }, { x: r, y: b }, { x: l, y: b }];
        this.p.field.commands.emit('setAreas', [
            { points: rect(SHEET.left - 10, SHEET.right + 10, 10, FIELD.height), color: 0x03101d, alpha: 0.6 },
            { points: rect(SHEET.left - 6, SHEET.right + 6, 14, FIELD.height), color: 0x476479, edge: 0xc0e2f6 },
            { points: rect(SHEET.left, SHEET.right, 20, FIELD.height), picture: this.factory.picture('ice'), tile: FIELD.height, color: 0xe9f2f8, edge: 0x9fb4c4 },
        ]);
        this.drawGuides();
    }

    /** The house, the lines, and – while pulling – the aim (a path with its curl on the easy level and online). */
    private drawGuides(): void {
        const [r12, r8, r4, button] = HOUSE.rings;
        const guides: FieldGuide[] = [
            { circle: { x: HOUSE.x, y: HOUSE.y, radius: (r12 + r8) / 2 }, color: 0x1e5aa8, width: r12 - r8 },
            { circle: { x: HOUSE.x, y: HOUSE.y, radius: (r4 + button) / 2 }, color: 0xc62828, width: r4 - button },
            { points: [{ x: SHEET.left, y: HOUSE.y }, { x: SHEET.right, y: HOUSE.y }], color: 0x37474f, width: 1.2, alpha: 0.6 },
            { points: [{ x: MID, y: 30 }, { x: MID, y: FIELD.height }], color: 0x37474f, width: 1, alpha: 0.35 },
            { points: [{ x: SHEET.left, y: SHEET.back }, { x: SHEET.right, y: SHEET.back }], color: 0x37474f, width: 1.5, alpha: 0.7 },
            { points: [{ x: SHEET.left, y: SHEET.hog }, { x: SHEET.right, y: SHEET.hog }], color: 0xc62828, width: 3, alpha: 0.85 },
            { points: [{ x: MID - 10, y: SHEET.hack + 18 }, { x: MID + 10, y: SHEET.hack + 18 }], color: 0x37474f, width: 4, alpha: 0.7 },
        ];
        if (this.pull) {
            const t = this.throwFromPull();
            const preview = this.logic.snapshot!.context.level;
            if (this.onlineTable || preview === 'easy') for (const p of this.path(t)) guides.push({ circle: { x: p.x, y: p.y, radius: 1.8 }, color: 0x37474f, width: 2.5, alpha: 0.7 });
            else {
                const len = preview === 'medium' ? glide(t.speed) : 90;
                const end = { x: MID + Math.sin(t.angle) * len, y: SHEET.hack - Math.cos(t.angle) * len };
                guides.push({ points: [{ x: MID, y: SHEET.hack }, end], color: 0x37474f, width: 2, alpha: 0.6, dashed: true });
                if (preview === 'medium') guides.push({ circle: { x: end.x, y: end.y, radius: STONE_R }, color: 0x37474f, width: 1.5, alpha: 0.6 });
            }
            guides.push({ points: [{ x: MID, y: SHEET.hack }, this.pull], color: 0x9e9e9e, width: 2, alpha: 0.7 });
        }
        if (this.sweeping && this.moving) {
            const m = this.moving;
            for (let k = 1; k <= 3; k++) guides.push({ points: [{ x: m.x - 10, y: m.y - 14 - k * 7 }, { x: m.x + 10, y: m.y - 14 - k * 7 }], color: 0xffffff, width: 2, alpha: 0.8 });
        }
        this.p.field.commands.emit('setGuides', guides);
    }

    /** The throw the pull would make. */
    private throwFromPull(): Throw {
        const dx = (this.pull?.x ?? MID) - MID;
        const dy = (this.pull?.y ?? SHEET.hack) - SHEET.hack;
        const len = Math.min(PULL.max, Math.hypot(dx, dy));
        const speed = SPEED.min + ((Math.max(PULL.min, len) - PULL.min) / (PULL.max - PULL.min)) * (SPEED.max - SPEED.min);
        return { angle: Math.max(-0.35, Math.min(0.35, Math.atan2(-dx, Math.max(1, dy)))), speed, turn: this.turn };
    }

    /** The stone's way on empty ice (drag and curl, no sweeping): dots for the easy level and online. */
    private path(t: Throw): { x: number; y: number }[] {
        const sheet = buildSheet([]);
        const body = deliver(sheet, 'player', t);
        const out: { x: number; y: number }[] = [];
        for (let k = 0; k < 240 * 12 && Math.hypot(body.vx, body.vy) > 1; k++) {
            sheet.world.run(1);
            if (k % 18 === 0) out.push({ x: body.x, y: body.y });
            if (body.y < 30) break;
        }
        return out;
    }

    /** The stones in play, the next stone (a ghost) at the hack when it is the player's turn. */
    private setUp(): void {
        const ctx = this.logic.snapshot!.context;
        this.clearWorld();
        this.sheet = buildSheet(ctx.stones);
        this.world = this.sheet.world;
        for (const s of this.sheet.stones) this.show(s.body, { ...this.look(s.team), layer: 2 });
        this.moving = null;
        this.pull = null;
        this.p.field.commands.emit('removeBody', GHOST_ID);
        if (!ctx.winner && ctx.turn === 'player') this.p.field.commands.emit('addBody', { id: GHOST_ID, shape: { type: 'circle', radius: STONE_R }, x: MID, y: SHEET.hack, ...this.look('player'), layer: 3 });
        this.drawGuides();
        this.showState();
        if (!ctx.winner && ctx.turn === 'bot' && ctx.plan) this.botSoon(ctx.plan);
    }

    private botSoon(plan: Throw): void {
        this.clearWait();
        this.note = this.config.texts.botThrows;
        this.showState();
        this.wait = setTimeout(() => {
            this.wait = null;
            this.throwStone('bot', plan);
        }, 900);
    }

    private throwStone(team: Team, t: Throw): void {
        this.p.field.commands.emit('removeBody', GHOST_ID);
        this.moving = deliver(this.sheet, team, t, () => this.sweeping && (team === 'player' || this.onlineTable !== null));
        this.show(this.moving, { ...this.look(team), layer: 2 });
        this.time = 0;
        this.frames = 0;
        this.sweeps = [];
        this.notify('thrown');
    }

    protected override advance(dt: number): void {
        while (this.moving && this.sweeps.length && this.sweeps[0].frame <= this.frames) {
            this.sweeping = this.sweeps.shift()!.on;
            this.drawGuides();
        }
        super.advance(dt);
        this.frames++;
    }

    /** The player sweeps or stops; the other screen and the server hear at which frame. */
    private sweep(on: boolean): void {
        this.sweeping = on;
        if (this.onlineTable) this.logic.send({ type: 'SWEEP', on, frame: this.frames });
    }

    protected afterStep(events: StepEvents, dt: number): void {
        if (!this.moving) return;
        this.time += dt;
        if (events.began.some((c) => c.a.tag !== 'wall' && c.b.tag !== 'wall' && c.speed > 20)) this.notify('knock');
        if (this.sweeping) this.drawGuides();
        for (const gone of sweepOut(this.sheet, false)) this.forget(gone);
        if (this.time > 0.4 && still(this.sheet)) {
            for (const gone of sweepOut(this.sheet, true)) this.forget(gone);
            this.moving = null;
            this.sweeping = false;
            this.note = '';
            this.logic.send({ type: 'THROWN', stones: this.sheet.stones.map((s) => ({ x: s.body.x, y: s.body.y, team: s.team })) });
        }
    }

    /** How a team's stones look: at a table of the server each player has their own colour. */
    private look(team: Team): { color: number; edge: number; picture: string | null } {
        const { art, ...drawn } = fromSide(STONE_LOOKS, this.logic.side)[team === 'player' ? 0 : 1];
        return { ...drawn, picture: this.factory.picture(art) };
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), ({ x, y }) => {
            const ctx = this.logic.snapshot!.context;
            if (this.moving) {
                // a finger on the ice while the player's stone runs: sweeping
                if (this.moving.tag === 'player') {
                    this.sweep(true);
                    this.note = t.sweeping;
                    this.showState();
                }
                return;
            }
            if (ctx.winner || ctx.turn !== 'player' || this.wait) return;
            if (Math.hypot(x - MID, y - SHEET.hack) <= GRAB) this.pull = { x, y };
        });
        this.listen(p.field.output.on('drag'), ({ x, y }) => {
            if (!this.pull) return;
            this.pull = { x, y };
            this.drawGuides();
        });
        this.listen(p.field.output.on('release'), () => {
            if (this.sweeping && this.moving?.tag !== 'bot') {
                this.sweep(false);
                this.note = '';
                this.showState();
                this.drawGuides();
                return;
            }
            if (!this.pull) return;
            const len = Math.hypot(this.pull.x - MID, this.pull.y - SHEET.hack);
            const th = this.throwFromPull();
            this.pull = null;
            this.drawGuides();
            if (len < PULL.min) return;
            this.throwStone('player', th);
            if (this.onlineTable) this.logic.send({ type: 'THROW', throw: th });
        });
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'TURN') {
                this.turn = -this.turn;
                p.tools.commands.emit('setLabel', { id: 'TURN', label: t.turns[this.turn > 0 ? 0 : 1] });
                this.drawGuides();
            }
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends CurlingEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.note = '';
            this.setUp();
        });
        on('thrown', (e) => {
            if (e.team === 'player') return; // already on its way here
            this.clearWait();
            this.note = t.botThrows;
            this.throwStone('bot', e.throw);
        });
        on('sweep', (e) => {
            if (this.moving?.tag === 'bot') this.sweeps.push({ on: e.on, frame: e.frame });
        });
        on('end', (e) => {
            this.note = e.team === 'player' ? t.endYou.replace('{points}', String(e.points)) : e.team === 'bot' ? t.endBot.replace('{points}', String(e.points)) : t.blank;
            this.notify('end', { mine: e.team === null ? null : e.team === 'player' });
        });
        on('over', (e) => {
            const won = e.winner === 'player';
            const score = t.score.replace('{you}', String(e.player)).replace('{bot}', String(e.bot));
            this.showBanner({ title: won ? t.won : t.lost, subtitle: score + (won ? ` · ${addToLevel(this.host.storage, WINS_KEY, this.level)}` : ''), tone: won ? 'success' : 'info' });
            this.notify(won ? 'won' : 'lost');
        });
        // after each throw: a new end shows its house a moment longer
        this.listen(this.logic.state$, () => this.afterThrow());
    }

    private lastThrows = -1;

    /** The logic took a throw: set the sheet up for the next one (a short look at a finished end first). */
    private afterThrow(): void {
        const ctx = this.logic.snapshot!.context;
        const count = ctx.thrown.player + ctx.thrown.bot + ctx.end * 100 + ctx.ends.length * 1000;
        this.showState();
        if (count === this.lastThrows || this.moving) return;
        const newEnd = this.lastThrows >= 0 && ctx.stones.length === 0 && ctx.thrown.player + ctx.thrown.bot === 0 && ctx.ends.length > 0;
        this.lastThrows = count;
        if (ctx.winner) return;
        if (newEnd) {
            this.clearWait();
            this.wait = setTimeout(() => {
                this.wait = null;
                this.note = '';
                this.setUp();
            }, 1800);
        } else this.setUp();
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: CurlingPhase = s.hasTag('won') ? 'won' : s.hasTag('lost') ? 'lost' : 'playing';
        this.notify('phase', phase);
        const you = ctx.ends.reduce((a, e) => a + e[0], 0);
        const bot = ctx.ends.reduce((a, e) => a + e[1], 0);
        this.showTurn(phase === 'playing' ? ctx.turn : 'over');
        p.you.commands.emit('setScore', String(you));
        p.bot.commands.emit('setScore', String(bot));
        const state = t.state
            .replace('{end}', String(ctx.end + 1))
            .replace('{ends}', String(Math.max(ENDS, ctx.end + 1)))
            .replace('{you}', String(STONES - ctx.thrown.player))
            .replace('{bot}', String(STONES - ctx.thrown.bot))
            .replace('{hammer}', ctx.hammer === 'player' ? t.hammerYou : t.hammerBot);
        const first = ctx.end === 0 && ctx.thrown.player === 0 && ctx.turn === 'player' && !this.moving;
        p.status.commands.emit('setText', phase !== 'playing' ? '' : this.note || (first ? t.aim : state));
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['TURN'] : ['NEW']);
        p.field.commands.emit('setInteractive', phase === 'playing');
    }
}
