import { readLevels, writeLevel } from '../base/GameStorage';
import { animationFrames, type Subscription } from 'rxjs';
import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { SpaceShooterFactory, type SpaceShooterComponents } from './SpaceShooterFactory';
import type { SpaceShooterLogic } from './SpaceShooterLogic';
import { DEFAULT_SPACE_SHOOTER_CONFIG, type SpaceShooterConfig } from './config';
import { KINDS, SECTORS, SHIP, sectorIndex } from './rules';
import type { SpaceShooterEmitted, SpaceShooterPhase } from './types';

export interface SpaceShooterCommands {
    restart: void;
}

export interface SpaceShooterOutput {
    phase: SpaceShooterPhase;
    wave: void;
    killed: void;
    warden: void;
    hit: void;
    picked: void;
    over: void;
}

type Emitted<T extends SpaceShooterEmitted['type']> = Extract<SpaceShooterEmitted, { type: T }>;

const BEST_KEY = 'space-shooter.best';
const MAX_FRAME = 0.05;
/** How long a short message stays in the line, s; how much further the ship goes than the finger. */
const MESSAGE_S = 1.6;
const DRAG_GAIN = 1.15;
const BURSTS = { probe: { size: 18, colour: 0xd9a6ff }, rock: { size: 24, colour: 0xffb066 }, warden: { size: 52, colour: 0xffd54f } } as const;

/**
 * „Космически стрелец“: every animation frame a TICK; the finger on the field (`ShooterField`) leads the ship – it
 * moves by as much as the finger slides (a little more), so the finger never hides it. The field gets the state
 * each frame and a burst of sparks for every hit; short messages (a wave, a pickup, a lost life) stay a moment.
 */
export class SpaceShooterGame extends PuzzleGame<SpaceShooterConfig, SpaceShooterCommands, SpaceShooterOutput> {
    private readonly factory: SpaceShooterFactory;
    private logic!: SpaceShooterLogic;
    private loop: Subscription | null = null;
    private grip: { finger: number; ship: number } | null = null;
    private message = { text: '', until: 0 };
    private display = { score: '', wave: '', status: '', phase: '' };

    constructor(settings: Settings<SpaceShooterConfig> | undefined, host: GameHost) {
        super('SpaceShooter', DEFAULT_SPACE_SHOOTER_CONFIG, settings, host);
        this.factory = new SpaceShooterFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): SpaceShooterComponents {
        return this.parts as SpaceShooterComponents;
    }

    protected screen(): SpaceShooterComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected override openMenu(message = '', page = -1): void {
        const t = this.config.texts;
        const buttons: PuzzleDialogButton[] = [];
        if (page < 0 && !message) {
            buttons.push({ label: t.sectors + ' 1–10', value: 'page:0', gold: true });
            for (const [id, label] of Object.entries(t.levels)) {
                buttons.push({ label: t.menu.newGame + ' · ' + label, value: id });
            }
            buttons.push({ label: t.menu.rules, value: 'rules' });
        } else if (page >= 0) {
            const start = page * 5;
            SECTORS.slice(start, start + 5).forEach(({ id }, i) => {
                const n = start + i;
                buttons.push({ label: (n + 1) + ' · ' + t.sectorNames[n], value: id, gold: id === this.level });
            });
            buttons.push({ label: page ? '← 1–5' : '6–10 →', value: page ? 'page:0' : 'page:1' });
        }
        buttons.push({ label: t.menu.back, value: 'back' });
        const title = page < 0 ? t.menu.title : t.sectors;
        this.openDialog(this.makeDialog({ title, message, buttons }), value => {
            if (value.startsWith('page:')) this.next = () => this.openMenu('', Number(value.slice(5)));
            else if (value === 'rules') this.next = () => this.openMenu(t.rules);
            else if (value === 'back' && (message || page >= 0)) this.next = () => this.openMenu();
            else if (sectorIndex(value) >= 0 || Object.hasOwn(t.levels, value)) this.newGame(value);
        });
    }

    protected startLogic(level: string): void {
        this.p.backdrop.commands.emit('setCover', this.factory.cover(sectorIndex(level)));
        this.logic.start({ level });
        let last: number | null = null;
        this.loop = animationFrames().subscribe(({ timestamp }) => {
            const dt = last === null ? 0 : Math.min(MAX_FRAME, Math.max(0, (timestamp - last) / 1000));
            last = timestamp;
            this.frame(dt);
        });
    }

    protected newGame(level: string): void {
        this.level = level;
        this.p.backdrop.commands.emit('setCover', this.factory.cover(sectorIndex(level)));
        this.grip = null;
        this.message = { text: '', until: 0 };
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        this.logic?.destroy();
    }

    private frame(dt: number): void {
        const s = this.logic?.snapshot;
        if (!s || this.dialogOpen || dt <= 0) return;
        if (s.hasTag('playing')) this.logic.send({ type: 'TICK', dt });
        const ctx = this.logic.snapshot!.context;
        this.p.space.commands.emit('setState', {
            ship: { x: ctx.ship.x, lives: ctx.ship.lives, shield: ctx.ship.shield, twin: ctx.ship.twin > 0, safe: ctx.ship.safe > 0 },
            enemies: ctx.enemies.map((e) => ({ id: e.id, kind: e.kind, x: e.x, y: e.y, r: KINDS[e.kind].r, hp: e.hp, maxHp: e.maxHp, spin: e.spin })),
            shots: ctx.shots.map((shot) => ({ x: shot.x, y: shot.y, mine: shot.mine, twin: shot.twin, angle: shot.mine ? 0 : -Math.atan2(shot.vx, shot.vy) })),
            pickups: ctx.pickups.map((pk) => ({ kind: pk.kind, x: pk.x, y: pk.y })),
            time: ctx.time,
            over: ctx.over,
        });
        if (this.message.text && ctx.time > this.message.until) {
            this.message.text = '';
            this.showState();
        }
    }

    /** A short message in the line for a moment. */
    private say(text: string): void {
        this.message = { text, until: (this.logic.snapshot?.context.time ?? 0) + MESSAGE_S };
        this.showState();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.space.output.on('press'), (x) => {
            const ship = this.logic.snapshot?.context.ship.x ?? x;
            this.grip = { finger: x, ship };
            this.logic.send({ type: 'MOVE', x: ship });
        });
        this.listen(p.space.output.on('drag'), (x) => this.grip && this.logic.send({ type: 'MOVE', x: this.grip.ship + (x - this.grip.finger) * DRAG_GAIN }));
        this.listen(p.space.output.on('release'), () => (this.grip = null));
        this.listen(p.tools.output.on('action'), id => {
            if (id === 'NEW') this.newGame(this.level);
            if (id === 'NEXT') this.newGame(SECTORS[sectorIndex(this.level) + 1].id);
        });
        const on = <T extends SpaceShooterEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('wave', (e) => {
            this.say((e.warden ? t.wardenLine : t.waveLine).replace('{wave}', String(e.wave)));
            this.notify('wave');
        });
        on('killed', (e) => {
            p.space.commands.emit('burst', { x: e.x, y: e.y, ...BURSTS[e.kind] });
            this.notify(e.kind === 'warden' ? 'warden' : 'killed');
        });
        on('struck', (e) => p.space.commands.emit('burst', { x: e.x, y: e.y + KINDS[e.kind].r * 0.6, size: 7, colour: 0xffffff }));
        on('hit', () => {
            const x = this.logic.snapshot?.context.ship.x ?? 0;
            p.space.commands.emit('burst', { x, y: SHIP.y, size: 26, colour: 0xff6b6b });
            this.say(t.lifeLost);
            this.notify('hit');
        });
        on('shielded', () => this.say(t.shieldTaken));
        on('picked', (e) => {
            this.say(t.picked[e.kind]);
            this.notify('picked');
        });
        on('over', (e) => {
            this.grip = null;
            const best = readLevels(this.host.storage, BEST_KEY)[this.level] ?? 0;
            const record = e.score > best;
            if (record) writeLevel(this.host.storage, BEST_KEY, this.level, e.score);
            this.showBanner({ title: e.won ? t.cleared : t.over, subtitle: t.overDetails.replace('{score}', String(e.score)).replace('{wave}', String(e.wave)) + (record ? t.record : ''), tone: e.won || record ? 'success' : 'info' });
            if (!e.won) this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** Counters, line and buttons – only when they change (this runs every frame). */
    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: SpaceShooterPhase = s.hasTag('over') ? 'over' : 'playing';
        if (phase !== this.display.phase) {
            this.display.phase = phase;
            this.notify('phase', phase);
            p.space.commands.emit('setInteractive', phase === 'playing');
            const sector = sectorIndex(ctx.level);
            const next = ctx.ship.lives > 0 && sector >= 0 && sector < SECTORS.length - 1;
            p.tools.commands.emit('showOnly', phase === 'playing' ? [] : [next ? 'NEXT' : 'NEW']);
        }
        const best = Math.max(readLevels(this.host.storage, BEST_KEY)[ctx.level] ?? 0, ctx.score);
        const score = `${t.score} ${ctx.score}${best > ctx.score ? ` / ${best}` : ''}`;
        if (score !== this.display.score) p.score.commands.emit('setText', (this.display.score = score));
        const sector = sectorIndex(ctx.level);
        const wave = sector < 0 ? t.wave + ' ' + Math.max(1, ctx.wave)
            : t.sectorNames[sector] + ' · ' + Math.max(1, ctx.wave) + '/5';
        if (wave !== this.display.wave) p.wave.commands.emit('setText', (this.display.wave = wave));
        const kit = t.lives.replace('{lives}', String(ctx.ship.lives)) + (ctx.ship.shield ? t.withShield : '') + (ctx.ship.twin > 0 ? t.withTwin : '');
        const status = phase === 'over' ? '' : ctx.waiting ? t.start : this.message.text || kit;
        if (status !== this.display.status) p.status.commands.emit('setText', (this.display.status = status));
    }
}
