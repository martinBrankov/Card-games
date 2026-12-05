import { Subscription, interval, timer } from 'rxjs';
import type { BuildPadStatus, Modal, Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { fitFrame, isWide } from '../base/FrameLayout';
import { canStartWave, enemyPoint } from '../tower-defense/rules';
import type { TowerDefenseContext, TowerDefenseEmitted, TowerDefensePhase } from '../tower-defense/types';
import { FIELD_WIDTH, LaurelPassFactory, START, type LaurelPassComponents } from './LaurelPassFactory';
import { DEFAULT_LAUREL_CONFIG, TOWER_KINDS, type LaurelPassConfig } from './config';
import type { TowerDefenseLogic } from '../tower-defense/TowerDefenseLogic';

export interface LaurelPassCommands {
    /** Start again: start values, empty pads. */
    restart: void;
}

export interface LaurelPassOutput {
    phase: TowerDefensePhase;
    built: { pad: number; kind: string };
    denied: { reason: string };
    waveStarted: { wave: number };
    killed: { reward: number };
    leaked: void;
    gameOver: { win: boolean };
}

type Emitted<T extends TowerDefenseEmitted['type']> = Extract<TowerDefenseEmitted, { type: T }>;
type Kind = (typeof TOWER_KINDS)[number];

const PHASES: TowerDefensePhase[] = ['ready', 'wave', 'paused', 'won', 'lost'];
/** Phone layout: the design frame, scaled to fit. */
const FRAME = { width: 400, height: 736 };
/** Wide layout: the map on the left, the controls beside it. */
const WIDE = { width: 820, height: 560, fieldX: 20, fieldY: 40, columnX: 450, columnWidth: 350 };
const NARROW_WIDTH = 384;
const FLASH_MS = 1300;
const NOTE_MS = 1800;
const KEY_KINDS: Record<string, Kind> = { '1': 'bolt', '2': 'pulse' };

/**
 * „Лавровият проход“: a tower-defense game with a Roman look – two towers, one road, five waves.
 * The rules are the shared tower-defense logic (`game/tower-defense`); this class wires it to the
 * components:
 * - bars and pads: tower button → SELECT, a tap on a pad → BUILD, „Пусни вълната“ → START_WAVE, pause → PAUSE
 * - a fixed 50 ms clock sends TICK; the machine ignores it when it is not in a wave, so pause stops everything
 *   (a hidden tab pauses too)
 * - the logic's state and announcements → field (pads, towers, enemies, reach, flashes), HUD, buttons, hint, dialogs
 * - keyboard: 1 / 2 choose a tower, arrows move the cursor over the pads, Enter / Space builds or starts the
 *   wave, P pauses, Escape cancels the choice (or pauses)
 */
export class LaurelPassGame extends Game<LaurelPassConfig, LaurelPassCommands, LaurelPassOutput> {
    private readonly factory: LaurelPassFactory;
    private parts!: LaurelPassComponents;
    private logic!: TowerDefenseLogic;
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
    private dialog: Modal | null = null;
    /** The open „Пауза“ dialog until it starts to close (so a resume by key / tab closes it too). */
    private pauseDialog: Modal | null = null;
    private bannerTimer: Subscription | null = null;
    private noteTimer: Subscription | null = null;
    private note: string | null = null;
    private hover: number | null = null;
    private cursor: number | null = null;
    private inspected: number | null = null;
    private readonly shown = new Map<string, string>();
    private readonly onKeyDown = (e: KeyboardEvent) => this.handleKey(e);
    private readonly onHidden = () => {
        if (document.hidden) this.logic?.send({ type: 'PAUSE' });
    };

    constructor(settings: Settings<LaurelPassConfig> | undefined, host: GameHost) {
        super('LaurelPass', DEFAULT_LAUREL_CONFIG, settings, host);
        this.factory = new LaurelPassFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.bindInput();
        this.bindAnnouncements();
        this.listen(this.logic.state$, () => this.refresh());
        window.addEventListener('keydown', this.onKeyDown);
        document.addEventListener('visibilitychange', this.onHidden);
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
        // The fixed simulation clock: one TICK per step. Pause / the end make the machine ignore it.
        this.listen(interval(this.config.rules.stepMs), () => this.logic.send({ type: 'TICK' }));
    }

    protected teardown(): void {
        window.removeEventListener('keydown', this.onKeyDown);
        document.removeEventListener('visibilitychange', this.onHidden);
        this.bannerTimer?.unsubscribe();
        this.noteTimer?.unsubscribe();
        this.closeDialog();
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    private restart(): void {
        if (!this.isRunning) return;
        this.logic.send({ type: 'RESTART' });
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.field, p.hud, p.hint, p.towers, p.start, p.banner];
    }

    private get context(): TowerDefenseContext | null {
        return this.logic.snapshot?.context ?? null;
    }

    private phase(): TowerDefensePhase | null {
        const s = this.logic.snapshot;
        return s ? PHASES.find((p) => s.hasTag(p)) ?? null : null;
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.field.output.on('tapPad'), (pad) => this.onPad(pad));
        this.listen(p.field.output.on('pointPad'), (pad) => {
            this.hover = pad;
            this.showRange();
        });
        this.listen(p.towers.output.on('action'), (id) => this.logic.send({ type: 'SELECT', kind: id }));
        this.listen(p.start.output.on('action'), () => this.logic.send({ type: 'START_WAVE' }));
        this.listen(p.hud.output.on('pause'), () => this.logic.send({ type: 'PAUSE' }));
    }

    /** A tap on a pad: build there with the chosen tower; with nothing chosen, show what stands there. */
    private onPad(pad: number): void {
        const ctx = this.context;
        if (!ctx) return;
        if (ctx.selected === null && ctx.towers.some((t) => t.pad === pad)) {
            this.inspected = this.inspected === pad ? null : pad;
            this.showRange();
            return;
        }
        this.logic.send({ type: 'BUILD', pad });
    }

    private handleKey(e: KeyboardEvent): void {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const ctx = this.context;
        const phase = this.phase();
        if (!ctx || !phase) return;
        const key = e.key;
        const handled = () => e.preventDefault();
        if (phase === 'paused') {
            if (key === 'Escape' || key === 'p' || key === 'P') {
                handled();
                this.logic.send({ type: 'RESUME' });
            }
            return;
        }
        if (phase === 'won' || phase === 'lost') {
            if (key === 'Enter' || key === ' ') {
                handled();
                this.logic.send({ type: 'RESTART' });
            }
            return;
        }
        if (KEY_KINDS[key]) {
            handled();
            this.logic.send({ type: 'SELECT', kind: KEY_KINDS[key] });
        } else if (key === 'Escape') {
            handled();
            this.logic.send(ctx.selected !== null ? { type: 'CANCEL' } : { type: 'PAUSE' });
        } else if (key === 'p' || key === 'P') {
            handled();
            this.logic.send({ type: 'PAUSE' });
        } else if (key.startsWith('Arrow')) {
            handled();
            const count = ctx.rules.pads.length;
            const step = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
            this.cursor = this.cursor === null ? (step > 0 ? 0 : count - 1) : (this.cursor + step + count) % count;
            this.refresh();
        } else if (key === 'Enter' || key === ' ') {
            handled();
            if (ctx.selected !== null && this.cursor !== null) this.logic.send({ type: 'BUILD', pad: this.cursor });
            else if (canStartWave(ctx) && phase === 'ready') this.logic.send({ type: 'START_WAVE' });
        }
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends TowerDefenseEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        const t = this.config.texts;
        on('started', () => {
            this.hideBanner();
            this.closeDialog();
            this.inspected = null;
            this.cursor = null;
            this.setNote(null);
        });
        on('built', ({ pad, kind }) => {
            this.inspected = null;
            this.notify('built', { pad, kind });
        });
        on('selected', () => {
            this.inspected = null;
            this.setNote(null);
        });
        on('denied', ({ reason, need }) => {
            this.setNote(reason === 'occupied' ? t.occupied : reason === 'noTower' ? t.noTower : need !== undefined ? `${t.hintFunds}: ${need}` : t.hintFunds);
            this.notify('denied', { reason });
        });
        on('waveStarted', ({ wave }) => {
            this.flash(`${t.waveStarted} ${wave}`, 'info');
            this.notify('waveStarted', { wave });
        });
        on('waveCleared', ({ wave }) => {
            if (wave < this.config.rules.waves.length) this.flash(t.waveCleared, 'success');
        });
        on('shot', ({ from, to, kind }) => this.parts.field.commands.emit('shoot', { from, to, kind }));
        on('killed', ({ reward }) => this.notify('killed', { reward }));
        on('leaked', () => {
            this.parts.field.commands.emit('hitBase');
            this.notify('leaked');
        });
        on('won', () => {
            this.notify('gameOver', { win: true });
            this.openEnd(t.won, t.wonText);
        });
        on('lost', () => {
            this.notify('gameOver', { win: false });
            this.openEnd(t.lost, t.lostText);
        });
    }

    /** Send a command only when its payload changed (the state arrives 20 times a second). */
    private push<T>(key: string, value: T, send: (value: T) => void): void {
        const text = JSON.stringify(value);
        if (this.shown.get(key) === text) return;
        this.shown.set(key, text);
        send(value);
    }

    private statusOf(ctx: TowerDefenseContext, pad: number, active: boolean): BuildPadStatus {
        if (ctx.towers.some((t) => t.pad === pad)) return 'taken';
        if (!active || ctx.selected === null) return 'free';
        return ctx.supplies >= ctx.rules.towers[ctx.selected].cost ? 'open' : 'blocked';
    }

    /** Everything on screen from the logic's state. */
    private refresh(): void {
        const ctx = this.context;
        const phase = this.phase();
        if (!ctx || !phase) return;
        const p = this.parts;
        const t = this.config.texts;
        const rules = ctx.rules;
        const active = phase === 'ready' || phase === 'wave';
        this.notify('phase', phase);

        this.push('base', ctx.base, (v) => p.hud.commands.emit('setBase', v));
        this.push('supplies', ctx.supplies, (v) => p.hud.commands.emit('setSupplies', v));
        this.push('wave', { current: ctx.wave, total: rules.waves.length }, (v) => p.hud.commands.emit('setWave', v));
        this.push('pause', active, (v) => p.hud.commands.emit('setPauseEnabled', v));

        for (const kind of TOWER_KINDS) {
            this.push(`label-${kind}`, ctx.selected === kind, (chosen) => p.towers.commands.emit('setLabel', { id: kind, label: this.factory.towerLabel(kind, chosen) }));
            this.push(`enable-${kind}`, active, (enabled) => p.towers.commands.emit('setEnabled', { id: kind, enabled }));
        }
        this.push('start', phase === 'ready' && canStartWave(ctx), (enabled) => p.start.commands.emit('setEnabled', { id: START, enabled }));
        this.push('start-label', phase === 'wave', (running) => p.start.commands.emit('setLabel', { id: START, label: running ? t.waveRunning : t.startWave }));

        this.push('pads', rules.pads.map((_, i) => this.statusOf(ctx, i, active)), (v) => p.field.commands.emit('setPads', v));
        this.push('towers', ctx.towers.map((tw) => ({ pad: tw.pad, kind: tw.kind })), (v) => p.field.commands.emit('setTowers', v));
        p.field.commands.emit(
            'setEnemies',
            ctx.enemies.map((e) => {
                const at = enemyPoint(rules, e);
                return { id: e.id, kind: e.kind, x: at.x, y: at.y, ratio: e.hp / rules.enemies[e.kind].hp, slowed: e.slowMs > 0 };
            }),
        );
        this.push('cursor', this.cursor, (v) => p.field.commands.emit('setCursor', v));
        this.showRange();
        p.hint.commands.emit('setText', this.note ?? this.hintFor(ctx, phase));

        if (phase === 'paused') this.openPause();
        else this.closePause();
    }

    private hintFor(ctx: TowerDefenseContext, phase: TowerDefensePhase): string {
        const t = this.config.texts;
        if (ctx.selected !== null) {
            const spec = ctx.rules.towers[ctx.selected];
            return ctx.supplies >= spec.cost ? `${t.towers[ctx.selected as Kind]} · ${spec.cost} · ${t.hintBuild}` : `${t.hintFunds}: ${spec.cost}`;
        }
        return phase === 'wave' ? t.hintWave : t.hintPick;
    }

    /** The reach circle of the pointed pad: of the chosen tower on a free pad, or of the tower that stands there. */
    private showRange(): void {
        const ctx = this.context;
        if (!ctx) return;
        const pad = this.hover ?? this.inspected ?? this.cursor;
        let radius = 0;
        if (pad !== null) {
            const built = ctx.towers.find((tw) => tw.pad === pad);
            if (built) radius = ctx.rules.towers[built.kind].radius;
            else if (ctx.selected !== null) radius = ctx.rules.towers[ctx.selected].radius;
        }
        this.push('range', radius > 0 && pad !== null ? { pad, radius } : null, (v) => this.parts.field.commands.emit('showRange', v));
    }

    // ---------------------------------------------------------------- banner, hint note and dialogs

    private setNote(text: string | null): void {
        this.noteTimer?.unsubscribe();
        this.noteTimer = null;
        this.note = text;
        if (text) {
            this.noteTimer = timer(NOTE_MS).subscribe(() => {
                this.note = null;
                this.refresh();
            });
        }
    }

    private flash(title: string, tone: 'info' | 'success'): void {
        this.hideBanner();
        this.parts.banner.commands.emit('show', { title, tone });
        this.bannerTimer = timer(FLASH_MS).subscribe(() => this.hideBanner());
    }

    private hideBanner(): void {
        this.bannerTimer?.unsubscribe();
        this.bannerTimer = null;
        this.parts.banner.commands.emit('hide');
    }

    private openPause(): void {
        if (this.pauseDialog) return;
        const t = this.config.texts;
        const dialog = this.factory.dialog({ title: t.paused, dismiss: 'resume', buttons: [{ label: t.resume, value: 'resume', primary: true }, { label: t.restart, value: 'restart' }] });
        this.openDialog(dialog, (value) => {
            if (value === 'restart') this.logic.send({ type: 'RESTART' });
            else if (this.phase() === 'paused') this.logic.send({ type: 'RESUME' });
        });
        this.pauseDialog = dialog;
    }

    /** The game left the pause another way (P / Escape): fade the „Пауза“ dialog out, as „Продължи“ does. */
    private closePause(): void {
        const dialog = this.pauseDialog;
        if (!dialog) return;
        this.pauseDialog = null;
        dialog.commands.emit('close', 'resume');
    }

    private openEnd(title: string, message: string): void {
        const t = this.config.texts;
        this.openDialog(this.factory.dialog({ title, message, buttons: [{ label: t.restart, value: 'restart', primary: true }] }), () => this.logic.send({ type: 'RESTART' }));
    }

    private openDialog(dialog: Modal, onChoice: (value: string) => void): void {
        this.closeDialog();
        this.dialog = dialog;
        this.host.scene.add(dialog);
        dialog.commands.emit('setScreen', this.size);
        dialog.output.on('close').subscribe(onChoice);
        dialog.output.on('closed').subscribe(() => this.closeDialog(dialog));
    }

    private closeDialog(dialog: Modal | null = this.dialog): void {
        if (!dialog) return;
        if (this.dialog === dialog) this.dialog = null;
        if (this.pauseDialog === dialog) this.pauseDialog = null;
        this.host.scene.remove(dialog);
        dialog.destroy({ children: true });
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        this.size = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width: size.width, height: size.height });
        this.dialog?.commands.emit('setScreen', size);
        if (isWide(size)) return this.layoutWide(size);

        const { place } = fitFrame(size, FRAME);
        const x = (FRAME.width - NARROW_WIDTH) / 2;
        p.hud.commands.emit('setWidth', NARROW_WIDTH);
        p.hint.commands.emit('setWidth', NARROW_WIDTH);
        p.towers.commands.emit('setMaxWidth', NARROW_WIDTH);
        p.start.commands.emit('setMaxWidth', NARROW_WIDTH);
        place(p.hud, x, 10);
        place(p.hint, x, 68);
        place(p.field, 0, 108);
        place(p.towers, x, 600);
        place(p.start, x, 664);
        place(p.banner, FRAME.width / 2, 108 + p.field.layoutHeight / 2);
    }

    /** Wide frame (desktop, or a phone held sideways): the map on the left, the controls in a column on the right. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { place } = fitFrame(size, WIDE);
        const w = WIDE.columnWidth;
        p.hud.commands.emit('setWidth', w);
        p.hint.commands.emit('setWidth', w);
        p.towers.commands.emit('setMaxWidth', w);
        p.start.commands.emit('setMaxWidth', w);
        place(p.field, WIDE.fieldX, WIDE.fieldY);
        place(p.hud, WIDE.columnX, WIDE.fieldY);
        place(p.hint, WIDE.columnX, WIDE.fieldY + 66);
        place(p.towers, WIDE.columnX, WIDE.fieldY + 124);
        place(p.start, WIDE.columnX, WIDE.fieldY + 192);
        place(p.banner, WIDE.fieldX + FIELD_WIDTH / 2, WIDE.fieldY + p.field.layoutHeight / 2);
    }
}
