import { Subscription, interval, timer } from 'rxjs';
import type { BuildPadStatus, Modal, Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { fitFrame, isWide } from '../base/FrameLayout';
import type { TowerDefenseLogic } from './TowerDefenseLogic';
import { canStartWave, enemyPoint, mayBuildNow } from './rules';
import type { TowerDefenseContext, TowerDefenseEmitted, TowerDefensePhase } from './types';
import { MOON_WIDTH, MoonGateFactory, PAUSE, START, cellsText, type MoonGateComponents } from './MoonGateFactory';
import { DEFAULT_MOON_GATE_CONFIG, MOON_TOWERS, type MoonGateConfig, type MoonTower } from './config';

export interface MoonGateCommands {
    /** „Нова игра“: 10 life, 100 mana, empty pads, wave 1. */
    restart: void;
}

export interface MoonGateOutput {
    phase: TowerDefensePhase;
    built: { pad: number; kind: string };
    denied: { reason: string };
    waveStarted: { wave: number };
    killed: { reward: number };
    leaked: void;
    gameOver: { win: boolean };
}

type Emitted<T extends TowerDefenseEmitted['type']> = Extract<TowerDefenseEmitted, { type: T }>;

const PHASES: TowerDefensePhase[] = ['ready', 'wave', 'paused', 'won', 'lost'];
/** Phone layout: HUD, map 8 × 10, build menu, hint, „Пусни вълна“ / „Пауза“. */
const FRAME = { width: 400, height: 780 };
const Y = { hud: 6, field: 70, menu: 560, hint: 680, bar: 722 };
/** Wide layout: the map on the left, the controls beside it. */
const WIDE = { width: 900, height: 560, fieldX: 24, fieldY: 18, fieldWidth: 420, columnX: 470, columnWidth: 410 };
const FLASH_MS = 1400;
const NOTE_MS = 1800;
/** At most this many steps are sent at once after a slow frame. */
const MAX_CATCH_UP = 8;
const KEY_KINDS: Record<string, MoonTower> = { '1': 'obelisk', '2': 'lantern', '3': 'bloom' };

/**
 * „Пазители на Лунната порта“ (`tower-defense`): a tower-defense game in a mystic night world with pixel art –
 * three towers, one route with two turns, five waves of spirits and golems. The rules are the shared
 * tower-defense logic of this folder (`rules.ts`, `TowerDefenseLogic`); this class wires it to the components:
 * - build menu → SELECT (a second tap lets go), a tap on a pad → BUILD (or, on a taken pad, shows the tower's
 *   name and reach), „Пусни вълна“ → START_WAVE, „Пауза“ → PAUSE (a dialog: „Продължи“ / „Нова игра“)
 * - a 50 ms clock sends TICK only while a wave runs (it is stopped in preparation, in pause and at the end;
 *   a hidden tab pauses)
 * - the logic's state and announcements → map (pads, towers, enemies, reach, shots), HUD, menu, hint, dialogs
 * - keys on a computer: 1 / 2 / 3 choose a tower, Enter / Space starts the wave, P pauses / resumes
 */
export class MoonGateGame extends Game<MoonGateConfig, MoonGateCommands, MoonGateOutput> {
    private readonly factory: MoonGateFactory;
    private parts!: MoonGateComponents;
    private logic!: TowerDefenseLogic;
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
    private clock: Subscription | null = null;
    private dialog: Modal | null = null;
    /** The open „Пауза“ dialog until it starts to close (so a resume by key / tab closes it too). */
    private pauseDialog: Modal | null = null;
    private bannerTimer: Subscription | null = null;
    private noteTimer: Subscription | null = null;
    private note: string | null = null;
    private hover: number | null = null;
    private inspected: number | null = null;
    private readonly shown = new Map<string, string>();
    private readonly onKeyDown = (e: KeyboardEvent) => this.handleKey(e);
    private readonly onHidden = () => {
        if (document.hidden) this.logic?.send({ type: 'PAUSE' });
    };

    constructor(settings: Settings<MoonGateConfig> | undefined, host: GameHost) {
        super('MoonGate', DEFAULT_MOON_GATE_CONFIG, settings, host);
        this.factory = new MoonGateFactory(host, this.config);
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
    }

    protected teardown(): void {
        window.removeEventListener('keydown', this.onKeyDown);
        document.removeEventListener('visibilitychange', this.onHidden);
        this.setClock(false);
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
        return [p.backdrop, p.field, p.hud, p.menu, p.hint, p.bar, p.banner];
    }

    private get context(): TowerDefenseContext | null {
        return this.logic.snapshot?.context ?? null;
    }

    private phase(): TowerDefensePhase | null {
        const s = this.logic.snapshot;
        return s ? PHASES.find((p) => s.hasTag(p)) ?? null : null;
    }

    /**
     * The simulation clock runs only during a wave: one TICK per `rules.stepMs` of real time. When the page
     * is slow (a busy phone) the missed steps are sent together (up to `MAX_CATCH_UP`), so the game keeps its speed.
     */
    private setClock(on: boolean): void {
        if (on && !this.clock) {
            const step = this.config.rules.stepMs;
            let last = performance.now();
            let due = 0;
            this.clock = interval(step).subscribe(() => {
                const now = performance.now();
                due = Math.min(due + (now - last) / step, MAX_CATCH_UP);
                last = now;
                for (; due >= 1 && this.clock; due--) this.logic.send({ type: 'TICK' });
            });
        }
        if (!on && this.clock) {
            this.clock.unsubscribe();
            this.clock = null;
        }
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.field.output.on('tapPad'), (pad) => this.onPad(pad));
        this.listen(p.field.output.on('pointPad'), (pad) => {
            this.hover = pad;
            this.showRange();
        });
        this.listen(p.menu.output.on('pick'), (kind) => this.logic.send({ type: 'SELECT', kind }));
        this.listen(p.bar.output.on('action'), (id) => this.logic.send({ type: id === PAUSE ? 'PAUSE' : 'START_WAVE' }));
    }

    /** A tap on a pad: on a taken pad show what stands there; otherwise build the chosen tower. */
    private onPad(pad: number): void {
        const ctx = this.context;
        if (!ctx) return;
        if (ctx.towers.some((t) => t.pad === pad)) {
            this.inspected = this.inspected === pad ? null : pad;
            this.note = null;
            this.refresh();
            return;
        }
        this.inspected = null;
        this.logic.send({ type: 'BUILD', pad });
    }

    private handleKey(e: KeyboardEvent): void {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const ctx = this.context;
        const phase = this.phase();
        if (!ctx || !phase) return;
        const key = e.key;
        if (key === 'p' || key === 'P') {
            e.preventDefault();
            if (phase === 'paused') this.logic.send({ type: 'RESUME' });
            else this.logic.send({ type: 'PAUSE' });
        } else if (KEY_KINDS[key] && (phase === 'ready' || phase === 'wave')) {
            e.preventDefault();
            this.logic.send({ type: 'SELECT', kind: KEY_KINDS[key] });
        } else if ((key === 'Enter' || key === ' ') && phase === 'ready' && canStartWave(ctx)) {
            e.preventDefault();
            this.logic.send({ type: 'START_WAVE' });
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
            this.setNote(null);
        });
        on('built', ({ pad, kind }) => {
            this.inspected = null;
            this.setNote(null);
            this.notify('built', { pad, kind });
        });
        on('selected', () => {
            this.inspected = null;
            this.setNote(null);
        });
        on('denied', ({ reason, need }) => {
            const text = reason === 'occupied' ? t.occupied : reason === 'noTower' ? t.noTower : reason === 'busy' ? t.busy : `${t.funds}: ${need ?? ''}`;
            this.setNote(text);
            this.notify('denied', { reason });
        });
        on('waveStarted', ({ wave }) => {
            this.inspected = null;
            this.flash(`${t.waveStarted} ${wave}`, 'info');
            this.notify('waveStarted', { wave });
        });
        on('waveCleared', ({ wave, reward }) => {
            if (wave < this.config.rules.waves.length) this.flash(`${t.waveCleared}${reward}`, 'success');
        });
        on('shot', ({ from, to, kind, splash }) => this.parts.field.commands.emit('shoot', { from, to, kind, splash }));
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

    private statusOf(ctx: TowerDefenseContext, pad: number, canBuild: boolean): BuildPadStatus {
        if (ctx.towers.some((t) => t.pad === pad)) return 'taken';
        if (!canBuild || ctx.selected === null) return 'free';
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
        const canBuild = (phase === 'ready' || phase === 'wave') && mayBuildNow(ctx);
        this.setClock(phase === 'wave');
        if (this.inspected !== null && !ctx.towers.some((tw) => tw.pad === this.inspected)) this.inspected = null;
        this.notify('phase', phase);

        this.push('base', ctx.base, (v) => p.hud.commands.emit('setBase', v));
        this.push('supplies', ctx.supplies, (v) => p.hud.commands.emit('setSupplies', v));
        this.push('wave', { current: ctx.wave, total: rules.waves.length }, (v) => p.hud.commands.emit('setWave', v));

        this.push('menu-enabled', canBuild, (v) => p.menu.commands.emit('setEnabled', v));
        this.push('menu-selected', ctx.selected, (v) => p.menu.commands.emit('setSelected', v));
        this.push('menu-short', MOON_TOWERS.filter((k) => ctx.supplies < rules.towers[k].cost), (v) => p.menu.commands.emit('setShort', v));

        const next = Math.min(ctx.wave + 1, rules.waves.length);
        this.push('start', phase === 'ready' && canStartWave(ctx), (enabled) => p.bar.commands.emit('setEnabled', { id: START, enabled }));
        this.push('start-label', phase === 'wave' || phase === 'paused' ? `${t.waveRunning} ${ctx.wave}…` : canStartWave(ctx) ? `${t.startWave} ${next}` : t.startWave, (label) => p.bar.commands.emit('setLabel', { id: START, label }));
        this.push('pause', phase === 'ready' || phase === 'wave', (enabled) => p.bar.commands.emit('setEnabled', { id: PAUSE, enabled }));

        this.push('pads', rules.pads.map((_, i) => this.statusOf(ctx, i, canBuild)), (v) => p.field.commands.emit('setPads', v));
        this.push('towers', ctx.towers.map((tw) => ({ pad: tw.pad, kind: tw.kind })), (v) => p.field.commands.emit('setTowers', v));
        this.push('inspected', this.inspected, (v) => p.field.commands.emit('setSelected', v));
        p.field.commands.emit(
            'setEnemies',
            ctx.enemies.map((e) => {
                const at = enemyPoint(rules, e);
                return { id: e.id, kind: e.kind, x: at.x, y: at.y, ratio: e.hp / rules.enemies[e.kind].hp, slowed: e.slowMs > 0 };
            }),
        );
        this.showRange();
        this.push('hint', this.note ?? this.hintFor(ctx, phase), (v) => p.hint.commands.emit('setText', v));

        if (phase === 'paused') this.openPause();
        else this.closePause();
    }

    /** The hint line: always says the phase (preparation / wave / pause / the end) and what to do. */
    private hintFor(ctx: TowerDefenseContext, phase: TowerDefensePhase): string {
        const t = this.config.texts;
        const rules = ctx.rules;
        if (phase === 'paused') return t.paused;
        if (phase === 'won') return t.won;
        if (phase === 'lost') return t.lost;
        if (this.inspected !== null) {
            const tower = ctx.towers.find((tw) => tw.pad === this.inspected);
            if (tower) {
                const kind = tower.kind as MoonTower;
                return `${t.towers[kind].name} · ${t.reach} ${cellsText(rules.towers[kind].radius)} ${t.cells} · ${t.towers[kind].info}`;
            }
        }
        if (phase === 'wave') return `${t.waveRunning} ${ctx.wave}/${rules.waves.length} ${t.waveHint}`;
        const when = ctx.wave === 0 ? t.prepare : t.between;
        if (ctx.selected !== null) {
            const kind = ctx.selected as MoonTower;
            const cost = rules.towers[kind].cost;
            return ctx.supplies >= cost ? `${when}: ${t.towers[kind].name} · докосни светеща площадка` : `${t.funds}: ${cost}`;
        }
        return `${when}: ${t.prepareBuild}`;
    }

    /** The reach circle: of the tower on the pointed / inspected pad, or of the chosen tower over a free pad. */
    private showRange(): void {
        const ctx = this.context;
        if (!ctx) return;
        const pad = this.hover ?? this.inspected;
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

    /** The game left the pause another way (the P key): fade the „Пауза“ dialog out, as „Продължи“ does. */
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
        const x = (FRAME.width - MOON_WIDTH) / 2;
        this.setColumnWidth(MOON_WIDTH);
        p.field.commands.emit('setWidth', MOON_WIDTH);
        place(p.hud, x, Y.hud);
        place(p.field, x, Y.field);
        place(p.menu, x, Y.menu);
        place(p.hint, x, Y.hint);
        place(p.bar, x, Y.bar);
        place(p.banner, FRAME.width / 2, Y.field + p.field.layoutHeight / 2);
    }

    /** Wide frame (desktop, or a phone held sideways): the map on the left, the controls in a column on the right. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { place } = fitFrame(size, WIDE);
        this.setColumnWidth(WIDE.columnWidth);
        p.field.commands.emit('setWidth', WIDE.fieldWidth);
        place(p.field, WIDE.fieldX, WIDE.fieldY);
        place(p.hud, WIDE.columnX, WIDE.fieldY);
        place(p.menu, WIDE.columnX, WIDE.fieldY + 72);
        place(p.hint, WIDE.columnX, WIDE.fieldY + 196);
        place(p.bar, WIDE.columnX, WIDE.fieldY + 244);
        place(p.banner, WIDE.fieldX + WIDE.fieldWidth / 2, WIDE.fieldY + p.field.layoutHeight / 2);
    }

    private setColumnWidth(width: number): void {
        const p = this.parts;
        p.hud.commands.emit('setWidth', width);
        p.menu.commands.emit('setWidth', width);
        p.hint.commands.emit('setWidth', width);
        p.bar.commands.emit('setMaxWidth', width);
    }
}
