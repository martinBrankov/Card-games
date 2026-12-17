import { Subscription, animationFrames, from, interval, switchMap, timer } from 'rxjs';
import type { Modal, Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import type { Placeable } from '../base/FrameLayout';
import { battlefield } from './viewport';
import { loadProgress, saveProgress, starText, starsFor, type StageProgress } from './progress';
import { buildMenu, menuView, padStatus, towerView, type Action, type Kind } from './views';
import { reserveSoldiers, freeBuilders, canStartWave, enemyPoint, towerAt, towerStats, type DeniedReason, type Job, type TowerDefenseContext, type TowerDefenseEmitted, type TowerDefensePhase } from '../tower-defense';
import { LaurelPassFactory, MENU_WIDTH, START, type LaurelPassComponents } from './LaurelPassFactory';
import { DEFAULT_LAUREL_CONFIG, stageRules, type LaurelPassConfig } from './config';
import type { TowerDefenseLogic } from '../tower-defense';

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
    sold: { pad: number; refund: number };
    ordered: { pad: number; job: Job };
    captured: { pad: number };
    retaken: { pad: number };
    destroyed: { pad: number };
    unitLost: { kind: string };
    upgraded: { pad: number; level: number };
    gameOver: { win: boolean };
}

type Emitted<T extends TowerDefenseEmitted['type']> = Extract<TowerDefenseEmitted, { type: T }>;

const PHASES: TowerDefensePhase[] = ['ready', 'wave', 'paused', 'won', 'lost'];
const FRAME = { width: 400, height: 800 };
const FLASH_MS = 1300;
const NOTE_MS = 1800;
const KEY_KINDS: Record<string, Kind> = { '1': 'bolt', '2': 'pulse' };
/** The speeds the speed button goes through (TICKs per clock step). */
const SPEEDS = [1, 2, 4];
/** Keys for the tower orders (by key position, any layout): R – soldiers, F – repair, U – the next level, Delete / Backspace – pull down. */
const KEY_ACTIONS: Record<string, Action> = { KeyR: 'reinforce', KeyF: 'repair', KeyU: 'upgrade', Delete: 'sell', Backspace: 'sell' };
/** Which refusals the commander explains (the others are said by the cards themselves). */
const ORDER_NOTES: Partial<Record<DeniedReason, keyof LaurelPassConfig['texts']['notes']>> = { noBuilder: 'noBuilder', noSquad: 'noSquad', busy: 'busy', enemyTower: 'enemyTower', maxLevel: 'maxLevel' };

/**
 * „Лавровият проход“: a tower-defense game with a Roman look – two towers (archers, ballista), one road from the gate
 * down the valley, waves of Celts in five levels (each opens when the one before is won; kept in localStorage).
 * - levels: the game starts at the last level played; „Нива“ in the pause and end dialogs lists them (locked ones
 *   dimmed, stars of the won ones); a won level offers „Следващо ниво“
 * The rules are the shared tower-defense logic (`game/tower-defense`); this class wires it to the
 * components:
 * - tapping a pad opens a choice of buildings, „Пусни вълната“ → START_WAVE, pause → PAUSE
 * - a tap on a built tower opens its menu (soldiers, building, orders): „Войска“ / „Ремонт“ / „Ниво“ → ORDER
 *   (people walk from the village and can be killed on the way), „Събори“ → SELL; ✕, the map or the tower again close it
 * - a fixed 50 ms clock sends TICK (the machine ignores it while paused, so a pause stops everything; a hidden tab
 *   pauses too); after a wave the start button counts down 30 s, then the next wave comes by itself; the speed
 *   button under the pause (or S) runs the game ×2 / ×4: more TICKs per step, the screen refreshed once a step
 * - the logic's state and announcements → field (pads, towers, enemies, reach, flashes), HUD, cards, the commander's bubble, dialogs
 * - the commander tells the story when the game starts (the Celts attack, defend Rome, what to build) and says a
 *   few words before each wave; a tap on him or his bubble goes on to the next bubble or, after the last, hides him
 *   until he has something new to say (a new wave, a refused build)
 * - keyboard: 1 / 2 choose a tower, arrows move the cursor over the pads, Enter / Space builds, opens the menu of
 *   the tower under the cursor or starts the wave, R / F / U / Delete give the orders for the tower of the menu (or
 *   under the cursor), P pauses, S changes the speed, Escape closes the menu, cancels the choice or pauses
 */
export class LaurelPassGame extends Game<LaurelPassConfig, LaurelPassCommands, LaurelPassOutput> {
    private readonly factory: LaurelPassFactory;
    private parts!: LaurelPassComponents;
    private logic!: TowerDefenseLogic;
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
    private dialog: Modal | null = null;
    private bannerTimer: Subscription | null = null;
    private noteTimer: Subscription | null = null;
    private note: string | null = null;
    /** What the commander still has to say, one bubble per tap (the story, the words before a wave). */
    private speech: string[] = [];
    /** The commander and his bubble are on screen (a tap on the last bubble hides them until he has news). */
    private threats: string[] = [];
    private threatProgress = 0;
    private threatTimer: Subscription | null = null;
    private endTimer: Subscription | null = null;
    private advisorShown = true;
    private advisorTimer?: Subscription;
    private advisorLine = '';
    /** The story was told once; a restart only repeats the words before the first wave. */
    private storyTold = false;
    /** The level being played (index into `config.stages`). */
    private stage = 0;
    private progress: StageProgress = loadProgress();
    /** Whether the last level ended won and its stars (the end dialog to come back to from the levels list). */
    private endWon = false;
    private endStars = 0;
    private hover: number | null = null;
    private cursor: number | null = null;
    private inspected: number | null = null;
    /** The pad whose tower menu is open. */
    private menuPad: number | null = null;
    /** The last order given (a refusal „full“ means a whole building for a repair, a full garrison for soldiers). */
    private lastOrder: Action | null = null;
    private view?: ReturnType<typeof battlefield>;
    private ui = 1;
    /** The game speed: this many TICKs every clock step (×1, ×2, ×4). */
    private speed = 1;
    /** Inside one clock step: the screen is refreshed once after all its TICKs (if they changed anything), not after each. */
    private ticking = false;
    private changed = false;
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
        this.listen(this.logic.state$, () => {
            if (this.ticking) this.changed = true;
            else this.refresh();
        });
        window.addEventListener('keydown', this.onKeyDown);
        document.addEventListener('visibilitychange', this.onHidden);
    }

    protected run(): void {
        this.startStage(Math.min(this.progress.last, this.progress.opened - 1, this.config.stages.length - 1));
        // The fixed simulation clock: `speed` TICKs per step (×2 / ×4 run the same simulation faster). Pause / the end
        // make the machine ignore them.
        this.listen(interval(this.config.rules.stepMs), () => this.clockStep());
    }

    protected teardown(): void {
        window.removeEventListener('keydown', this.onKeyDown);
        document.removeEventListener('visibilitychange', this.onHidden);
        this.advisorTimer?.unsubscribe();
        this.bannerTimer?.unsubscribe();
        this.noteTimer?.unsubscribe();
        this.threatTimer?.unsubscribe();
        this.endTimer?.unsubscribe();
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

    /** One step of the clock: `speed` TICKs, then one refresh of the screen. */
    private clockStep(): void {
        this.ticking = true;
        this.changed = false;
        try {
            for (let i = 0; i < this.speed; i++) this.logic.send({ type: 'TICK' });
        } finally {
            this.ticking = false;
        }
        if (this.changed) this.refresh();
    }

    /** The speed button: ×1 → ×2 → ×4 → ×1. */
    private nextSpeed(): void {
        this.speed = SPEEDS[(SPEEDS.indexOf(this.speed) + 1) % SPEEDS.length];
        this.parts.hud.commands.emit('setSpeed', this.speed);
        this.parts.field.commands.emit('setSpeed', this.speed);
    }

    /** Play level `index` from its start (a new machine with that level's rules). */
    private startStage(index: number): void {
        this.stage = Math.max(0, Math.min(index, this.config.stages.length - 1));
        this.progress = { ...this.progress, last: this.stage };
        saveProgress(this.progress);
        const rules = stageRules(this.config.rules, this.config.stages[this.stage]);
        this.logic.start({ rules: { ...rules, reachPlane: this.view?.reachPlane } });
    }

    private stageName(index: number): string {
        return this.config.texts.stageName.replace('{n}', String(index + 1)).replace('{name}', this.config.stages[index].name);
    }

    /** A won level: its best stars are kept and the next one opens. */
    private stageWon(base: number): number {
        const stars = starsFor(base);
        const best = [...this.progress.stars];
        best[this.stage] = Math.max(best[this.stage] ?? 0, stars);
        this.progress = { ...this.progress, stars: best, opened: Math.min(this.config.stages.length, Math.max(this.progress.opened, this.stage + 2)) };
        saveProgress(this.progress);
        return stars;
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.field, p.pause, p.threat, p.rival, p.hud, p.advisor, p.hint, p.start, p.menu, p.banner];
    }

    private get context(): TowerDefenseContext | null {
        return this.logic.snapshot?.context ?? null;
    }

    private phase(): TowerDefensePhase | null {
        const s = this.logic.snapshot;
        return s ? (PHASES.find((p) => s.hasTag(p)) ?? null) : null;
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.field.output.on('tapPad'), (pad) => this.onPad(pad));
        this.listen(p.field.output.on('pointPad'), (pad) => {
            this.hover = pad;
            this.showRange();
        });
        this.listen(p.start.output.on('action'), () => this.logic.send({ type: 'START_WAVE' }));
        this.listen(p.pause.output.on('action'), () => this.logic.send({ type: 'PAUSE' }));
        this.listen(p.hud.output.on('pause'), () => this.logic.send({ type: 'PAUSE' }));
        this.listen(p.hud.output.on('speed'), () => this.nextSpeed());
        this.listen(p.advisor.output.on('tap'), () => this.onAdvisorTap());
        this.listen(p.hint.output.on('tap'), () => this.onAdvisorTap());
        this.listen(p.field.output.on('tapGround'), () => this.openMenu(null));
        this.listen(p.menu.output.on('close'), () => this.openMenu(null));
        this.listen(p.menu.output.on('pick'), (id) => {
            const pad = this.menuPad;
            const ctx = this.context;
            if (pad === null || !ctx) return;
            if (towerAt(ctx, pad) || ctx.facilities[pad]) return this.giveOrder(pad, id as Action);
            this.openMenu(null);
            if (pad >= ctx.rules.pads.length) this.logic.send({ type: 'FACILITY', kind: id, pad });
            else {
                if (ctx.selected !== id) this.logic.send({ type: 'SELECT', kind: id });
                this.logic.send({ type: 'BUILD', pad });
                if (this.context?.selected) this.logic.send({ type: 'CANCEL' });
            }
        });
    }

    /** An order for the tower on `pad`: pull it down, or send people (soldiers, a builder). */
    private giveOrder(pad: number | null, action: Action): void {
        if (pad === null) return;
        this.lastOrder = action;
        if (action === 'sell') this.logic.send({ type: 'SELL', pad });
        else this.logic.send({ type: 'ORDER', pad, job: action });
    }

    /** Open the menu of the tower on `pad` (null closes it); its reach circle shows while it is open. */
    private openMenu(pad: number | null): void {
        this.menuPad = pad;
        this.inspected = pad;
        this.showRange();
        this.refresh();
        this.placeMenu();
    }

    /** A tap on the commander or his bubble: drop the passing note, go on to his next bubble, or (after the last) hide him. */
    private onAdvisorTap(): void {
        if (this.note) this.setNote(null);
        else if (this.speech.length > 1 && this.context?.selected === null) this.speech.shift();
        else {
            this.speech = [];
            this.advisorShown = false;
        }
        this.refresh();
    }

    /** Taps open the local menu. A keyboard shortcut can preselect a tower. */
    private onPad(pad: number): void {
        const ctx = this.context;
        if (!ctx) return;
        if (ctx.selected === null || towerAt(ctx, pad) || pad >= ctx.rules.pads.length) {
            this.openMenu(this.menuPad === pad ? null : pad);
            return;
        }
        this.openMenu(null);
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
                this.closeDialog();
                this.logic.send({ type: 'RESUME' });
            }
            return;
        }
        if (phase === 'won' || phase === 'lost') {
            if (key === 'Enter' || key === ' ') {
                handled();
                if (phase === 'won' && this.stage < this.config.stages.length - 1) this.startStage(this.stage + 1);
                else this.logic.send({ type: 'RESTART' });
            }
            return;
        }
        const action = KEY_ACTIONS[e.code] ?? KEY_ACTIONS[key];
        if (KEY_KINDS[key]) {
            handled();
            this.logic.send({ type: 'SELECT', kind: KEY_KINDS[key] });
        } else if (action && (this.menuPad ?? this.cursor) !== null) {
            handled();
            this.giveOrder(this.menuPad ?? this.cursor, action);
        } else if (key === 'Escape') {
            handled();
            if (this.menuPad !== null) this.openMenu(null);
            else this.logic.send(ctx.selected !== null ? { type: 'CANCEL' } : { type: 'PAUSE' });
        } else if (key === 'p' || key === 'P') {
            handled();
            this.logic.send({ type: 'PAUSE' });
        } else if (e.code === 'KeyS') {
            handled();
            this.nextSpeed();
        } else if (key.startsWith('Arrow')) {
            handled();
            const count = ctx.rules.pads.length + (ctx.rules.village?.sites.length ?? 0);
            const step = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
            this.cursor = this.cursor === null ? (step > 0 ? 0 : count - 1) : (this.cursor + step + count) % count;
            this.refresh();
        } else if (key === 'Enter' || key === ' ') {
            handled();
            if (this.cursor !== null) this.onPad(this.cursor);
            else if (canStartWave(ctx)) this.logic.send({ type: 'START_WAVE' });
        }
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends TowerDefenseEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        const t = this.config.texts;
        on('started', () => {
            this.endTimer?.unsubscribe();
            this.clearThreats();
            this.parts.field.commands.emit('resetActors');
            this.hideBanner();
            this.closeDialog();
            this.inspected = null;
            this.menuPad = null;
            this.cursor = null;
            this.setNote(null);
            this.say([...(this.storyTold ? [] : t.story), ...this.config.stages[this.stage].intro, ...this.waveTalk(1)]);
            this.storyTold = true;
            this.flash(this.stageName(this.stage), 'info');
        });
        on('built', ({ pad, kind }) => {
            this.inspected = null;
            this.notify('built', { pad, kind });
        });
        on('selected', ({ kind }) => {
            this.inspected = null;
            if (kind !== null) this.menuPad = null;
            this.setNote(null);
        });
        on('denied', ({ reason, need }) => {
            this.setNote(this.refusal(reason, need));
            this.notify('denied', { reason });
        });
        on('sold', ({ pad, refund }) => {
            this.parts.field.commands.emit('fall', pad);
            this.closeMenuOf(pad);
            this.setNote(t.notes.sold.replace('{refund}', String(refund)));
            this.notify('sold', { pad, refund });
        });
        on('ordered', ({ pad, job }) => {
            this.closeMenuOf(pad);
            this.notify('ordered', { pad, job });
        });
        const field = this.parts.field.commands;
        on('duel', ({ source, target, from, to, magic }) =>
            field.emit('attack', { source, target, from, to, style: magic ? 'spell' : source.startsWith('e') ? 'throw' : 'volley' }));
        on('gateHit', ({ id, from, to }) => {
            field.emit('hitBase');
            field.emit('attack', { source: 'e' + id, target: 'gate', from, to, style: 'smash' });
        });
        on('volley', ({ unit, enemy, from, to, melee }) => field.emit('attack', { source: 'u' + unit, target: 'e' + enemy, from, to, style: melee ? 'melee' : 'volley' }));
        on('thrown', ({ enemy, from, to, unit, melee }) =>
            field.emit('attack', { source: 'e' + enemy, target: unit === undefined ? 'tower' : 'u' + unit, from, to, style: melee ? 'melee' : 'throw' }),
        );
        on('smashed', ({ pad, enemy }) => {
            const ctx = this.context;
            const actor = ctx?.enemies.find((e) => e.id === enemy);
            if (ctx && actor) field.emit('attack', { source: 'e' + enemy, target: 'tower', from: enemyPoint(ctx.rules, actor), to: ctx.rules.pads[pad], style: 'smash' });
            field.emit('smash', pad);
        });
        on('captured', ({ pad }) => {
            this.setNote(t.notes.captured);
            this.notify('captured', { pad });
        });
        on('reinforced', ({ pad, retaken }) => {
            if (!retaken) return;
            this.setNote(t.notes.retaken);
            this.notify('retaken', { pad });
        });
        on('destroyed', ({ pad }) => {
            this.parts.field.commands.emit('fall', pad);
            this.closeMenuOf(pad);
            this.setNote(t.notes.destroyed);
            this.notify('destroyed', { pad });
        });
        on('unitLost', ({ kind, unit }) => {
            field.emit('casualty', 'u' + unit);
            this.setNote(kind === 'legatus' ? t.notes.heroLost : kind === 'builder' ? t.notes.builderLost : t.notes.squadLost);
            this.notify('unitLost', { kind });
        });
        on('upgraded', ({ pad, level }) => {
            this.setNote(t.notes.upgraded.replace('{level}', t.levels[level - 1] ?? String(level)));
            this.notify('upgraded', { pad, level });
        });
        on('repaired', () => this.setNote(t.notes.repaired));
        on('waveStarted', ({ wave }) => {
            this.speech = [];
            this.hideBanner();
            const final = wave === this.config.stages[this.stage].counts.length;
            this.threats.push(`${t.waveStarted} ${wave} · ${final ? t.finalTaunt : t.taunts[(wave - 1) % t.taunts.length]}`);
            if (!this.threatTimer) this.nextThreat();
            this.notify('waveStarted', { wave });
        });
        on('waveCleared', ({ wave }) => {
            if (wave >= this.config.stages[this.stage].counts.length) return;
            this.flash(t.waveCleared, 'success');
            this.say(this.waveTalk(wave + 1));
        });
        on('shot', ({ from, to, kind, enemy }) => field.emit('attack', { source: 'tower', target: 'e' + enemy, from, to, style: kind === 'pulse' ? 'pulse' : 'bolt' }));
        on('fired', ({ from, to, unit }) => field.emit('attack', { source: 'tower', target: 'u' + unit, from, to, style: 'hostile' }));
        on('killed', ({ id, reward }) => {
            field.emit('casualty', 'e' + id);
            this.notify('killed', { reward });
        });
        on('leaked', () => {
            this.parts.field.commands.emit('hitBase');
            this.notify('leaked');
        });
        on('won', ({ base }) => {
            this.clearThreats();
            this.notify('gameOver', { win: true });
            this.endStars = this.stageWon(base);
            this.openEnd(true);
        });
        on('lost', () => {
            this.notify('gameOver', { win: false });
            this.clearThreats();
            field.emit('dropGate');
            this.endTimer = timer(850).subscribe(() => this.openEnd(false));
        });
    }

    /** Send a command only when its payload changed (the state arrives 20 times a second). */
    private push<T>(key: string, value: T, send: (value: T) => void): void {
        const text = JSON.stringify(value);
        if (this.shown.get(key) === text) return;
        this.shown.set(key, text);
        send(value);
    }

    /** What the commander says to a refused build or order. */
    private refusal(reason: DeniedReason, need?: number): string {
        const t = this.config.texts;
        if (reason === 'occupied') return t.occupied;
        if (reason === 'noTower') return t.noTower;
        if (reason === 'noForge') return 'Построй ковачница за ремонт.';
        if (reason === 'full') return this.lastOrder === 'repair' ? t.notes.whole : t.notes.full;
        const note = ORDER_NOTES[reason];
        if (note) return t.notes[note];
        return need !== undefined ? `${t.hintFunds}: ${need}` : t.hintFunds;
    }

    private closeMenuOf(pad: number): void {
        if (this.menuPad === pad) this.openMenu(null);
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
        this.push('freeze', phase === 'paused', (v) => p.field.commands.emit('freeze', v));

        this.push('reserves', { builders: freeBuilders(ctx), squads: reserveSoldiers(ctx) }, (v) => p.hud.commands.emit('setReserves', v));
        this.push('base', ctx.base, (v) => p.hud.commands.emit('setBase', v));
        this.push('supplies', ctx.supplies, (v) => p.hud.commands.emit('setSupplies', v));
        this.push('wave', { current: ctx.wave, total: rules.waves.length }, (v) => p.hud.commands.emit('setWave', v));
        this.push('pause', active, (v) => p.hud.commands.emit('setPauseEnabled', v));

        this.push('facilities', ctx.facilities, v => p.field.commands.emit('setFacilities', v));
        this.push('start', active && canStartWave(ctx), (enabled) => p.start.commands.emit('setEnabled', { id: START, enabled }));
        // after a wave the button counts down to the wave that comes by itself
        const seconds = ctx.nextWaveInMs !== null ? Math.ceil(ctx.nextWaveInMs / 1000) : null;
        const label = ctx.wave >= rules.waves.length ? t.waveRunning : seconds !== null ? t.startIn.replace('{s}', String(seconds)) : t.startWave;
        this.push('start-label', label, (text) => p.start.commands.emit('setLabel', { id: START, label: text }));

        this.push(
            'pads',
            rules.pads.map((_, i) => padStatus(ctx, i, active)),
            (v) => p.field.commands.emit('setPads', v),
        );
        this.push(
            'towers',
            ctx.towers.map((tw) => towerView(ctx, tw)),
            (v) => p.field.commands.emit('setTowers', v),
        );
        p.field.commands.emit(
            'setEnemies',
            ctx.enemies.map((e) => {
                const at = enemyPoint(rules, e);
                return { id: e.id, kind: e.kind, x: at.x, y: at.y, ratio: e.hp / rules.enemies[e.kind].hp, slowed: e.slowMs > 0, acting: e.away?.phase === 'hit' };
            }),
        );
        const crew = rules.crew;
        p.field.commands.emit(
            'setUnits',
            ctx.units.map((u) => ({
                id: u.id,
                kind: u.kind,
                x: u.at.x,
                y: u.at.y,
                pad: u.pad,
                soldiers: u.kind === 'squad' && crew ? Math.ceil(u.hp / crew.soldierHp - 1e-9) : undefined,
                ratio: u.kind === 'legatus' && rules.heroes ? u.hp / rules.heroes.hp : crew ? u.hp / (u.kind === 'squad' ? (u.initialHp ?? crew.squad.soldiers * crew.soldierHp) : crew.builderHp) : 1,
                working: u.working,
            })),
        );
        // the menu follows its tower live (soldiers, building, prices); a pause, the end or a fallen tower closes it
        const menuTower = this.menuPad !== null && active ? towerAt(ctx, this.menuPad) : undefined;
        if (!active) this.menuPad = null;
        this.push('menu', menuTower ? menuView(ctx, menuTower, t) : this.menuPad !== null ? buildMenu(ctx, this.menuPad, t) : null, (view) => (view ? p.menu.commands.emit('show', view) : p.menu.commands.emit('hide')));
        this.push('cursor', this.cursor, (v) => p.field.commands.emit('setCursor', v));
        this.showRange();
        const line = this.bubbleText(ctx, phase);
        this.push('hint', line, (v) => p.hint.commands.emit('setText', v));
        p.advisor.visible = p.hint.visible = !p.rival.visible && this.advisorShown && this.menuPad === null && (phase === 'ready' || !!this.note);

        const shown = p.hint.visible ? line : '';
        if (this.advisorLine !== shown) {
            this.advisorLine = shown;
            this.advisorTimer?.unsubscribe();
            if (shown) {
                p.advisor.alpha = p.hint.alpha = 0;
                const duration = this.note ? NOTE_MS : Math.max(5200, shown.length * 72);
                const frames = p.field.sceneReady ? from(p.field.sceneReady).pipe(switchMap(() => animationFrames())) : animationFrames();
                this.advisorTimer = frames.subscribe(({ elapsed }) => {
                    p.advisor.alpha = p.hint.alpha = Math.max(0, Math.min(1, elapsed / 250, (duration - elapsed) / 450));
                    if (elapsed >= duration) {
                        this.advisorTimer?.unsubscribe();
                        this.onAdvisorTap();
                    }
                });
            }
        }
        if (phase === 'paused') this.openPause();
    }

    /** The bubble: a passing note, the chosen tower's hint, what the commander still has to say, or the hint for now. */
    private bubbleText(ctx: TowerDefenseContext, phase: TowerDefensePhase): string {
        if (this.note) return this.note;
        if (ctx.selected === null && this.speech.length) return this.speech.length > 1 ? `${this.speech[0]} ${this.config.texts.more}` : this.speech[0];
        return this.hintFor(ctx, phase);
    }

    /** The commander's words before wave `wave` (1-based) of this level; none if it has none for it. */
    private clearThreats() {
        this.threatTimer?.unsubscribe();
        this.threatTimer = null;
        this.threats = [];
        this.parts.threat.visible = this.parts.rival.visible = false;
    }

    /** Keep every taunt readable even when the player starts several waves together. */
    private nextThreat() {
        const line = this.threats.shift();
        if (!line) return this.clearThreats();
        this.parts.threat.commands.emit('setText', line);
        this.parts.threat.visible = this.parts.rival.visible = true;
        this.placeThreat(0);
        this.threatTimer = animationFrames().subscribe(({ elapsed }) => {
            if (elapsed >= 3000) {
                this.threatTimer?.unsubscribe();
                this.nextThreat();
                return;
            }
            const t = Math.min(1, elapsed / 350, (3000 - elapsed) / 250);
            this.placeThreat(1 - (1 - t) ** 3);
        });
    }

    private placeThreat(progress: number) {
        this.threatProgress = progress;
        const { width, topInset = 0 } = this.size;
        const s = Math.min(this.ui, (width - 64) / 304);
        const start = -topInset - 106 * s;
        const y = start + (52 * this.ui + 6 - start) * progress;
        const { rival, threat } = this.parts;
        rival.scale.set(s);
        threat.scale.set(s);
        rival.position.set(width - 104 * s - 56, y);
        threat.position.set(width - 304 * s - 56, y + 34 * s);
    }

    private waveTalk(wave: number): string[] {
        const line = this.config.stages[this.stage].talk[wave - 1];
        return line ? [line] : [];
    }

    /** The commander has something to say: he comes back and starts with these bubbles. */
    private say(lines: string[]): void {
        this.speech = [...lines];
        if (lines.length) this.advisorShown = true;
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
            if (built) radius = towerStats(ctx.rules, built).radius;
            else if (ctx.selected !== null) radius = ctx.rules.towers[ctx.selected].radius;
        }
        this.push('range', radius > 0 && pad !== null ? { pad, radius: radius * (ctx.rules.reachWidth ?? 1) * (this.view?.reachScale ?? 1), depth: ctx.rules.reachDepth } : null, (v) => this.parts.field.commands.emit('showRange', v));
    }

    // ---------------------------------------------------------------- banner, hint note and dialogs

    private setNote(text: string | null): void {
        this.noteTimer?.unsubscribe();
        this.noteTimer = null;
        this.note = text;
        if (text) {
            this.advisorShown = true;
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
        if (this.dialog) return;
        const t = this.config.texts;
        const buttons = [
            { label: t.resume, value: 'resume', primary: true },
            { label: t.restart, value: 'restart' },
            { label: t.stagesButton, value: 'stages' },
            { label: 'Правила', value: 'rules' },
        ];
        this.openDialog(this.factory.dialog({ title: t.pausedIn.replace('{n}', String(this.stage + 1)), dismiss: 'resume', buttons }), (value) => {
            if (value === 'stages') return () => this.openStages('pause');
            this.logic.send({ type: value === 'restart' ? 'RESTART' : 'RESUME' });
        });
    }

    /** The end of a level: won (the stars; the next level, again, the levels) or lost (again, the levels). */
    private openEnd(won: boolean): void {
        const t = this.config.texts;
        this.endWon = won;
        const last = this.stage >= this.config.stages.length - 1;
        const n = String(this.stage + 1);
        const title = won ? (last ? t.allWon : t.stageWon.replace('{n}', n)) : t.lost;
        const message = won ? (last ? t.allWonText : t.stageWonText).replace('{stars}', starText(this.endStars)) : t.lostText;
        const buttons = won
            ? [...(last ? [] : [{ label: t.nextStage, value: 'next', primary: true }]), { label: t.restart, value: 'restart', primary: last }, { label: t.stagesButton, value: 'stages' }]
            : [
                  { label: t.tryAgain, value: 'restart', primary: true },
                  { label: t.stagesButton, value: 'stages' },
              ];
        this.openDialog(this.factory.dialog({ title, message, buttons }), (value) => {
            if (value === 'next') return () => this.startStage(this.stage + 1);
            if (value === 'stages') return () => this.openStages('end');
            this.logic.send({ type: 'RESTART' });
        });
    }

    /** The levels: one button each (locked ones dimmed, the best stars of won ones) and „Назад“ to the dialog it came from. */
    private openStages(from: 'pause' | 'end'): void {
        const t = this.config.texts;
        const buttons = this.config.stages.map((stage, i) => {
            const stars = this.progress.stars[i];
            const label = t.stageButton
                .replace('{n}', String(i + 1))
                .replace('{name}', stage.name)
                .replace('{stars}', stars ? starText(stars) : '')
                .trim();
            return { label, value: String(i), primary: i === this.stage, disabled: i >= this.progress.opened };
        });
        buttons.push({ label: t.back, value: 'back', primary: false, disabled: false });
        this.openDialog(this.factory.dialog({ title: t.stagesTitle, message: t.stagesHint, dismiss: 'back', buttons }), (value) => {
            if (value === 'back') return () => (from === 'pause' ? this.openPause() : this.openEnd(this.endWon));
            const index = Number(value);
            return () => this.startStage(index);
        });
    }

    /** A dialog; `onChoice` may return what to open once it has closed (a dialog that follows another one). */
    private openDialog(dialog: Modal, onChoice: (value: string) => (() => void) | void): void {
        this.closeDialog();
        this.dialog = dialog;
        this.host.scene.add(dialog);
        dialog.commands.emit('setScreen', this.size);
        let after: (() => void) | void;
        dialog.output.on('close').subscribe((value) => {
            after = onChoice(value);
        });
        dialog.output.on('closed').subscribe(() => {
            this.closeDialog(dialog);
            after?.();
        });
    }

    private closeDialog(dialog: Modal | null = this.dialog): void {
        if (!dialog) return;
        if (this.dialog === dialog) this.dialog = null;
        this.host.scene.remove(dialog);
        dialog.destroy({ children: true });
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        const { width: w, height: h, topInset: top = 0 } = size;
        if (w <= 0 || h <= 0) return;
        this.size = size;
        const p = this.parts;
        const full = h + top;
        const wide = w > full && this.factory.hasPanorama;
        const view = (this.view = battlefield(w, full, wide));
        p.backdrop.commands.emit('setSize', { width: w, height: h });
        this.dialog?.commands.emit('setScreen', size);
        p.field.position.set(0, -top);
        p.field.commands.emit('setViewport', view);
        if (this.context) this.logic.send({ type: 'PROJECT_REACH', project: view.reachPlane });

        // Only scenery extends behind the host's corner buttons on a narrow phone.
        const s = (this.ui = wide ? Math.min(1.23, full / 530, (w - 160) / 384) : Math.min(1.3, (w - 12) / 384, full / 650));
        const place = (part: Placeable, x: number, y: number, scale = s) => {
            part.position.set(x, y);
            part.scale.set(scale);
        };
        p.hint.commands.emit('setWidth', 196);
        // Match .play-options in playControls.css, including the 40px cap on tablets.
        const button = Math.min(40, w * 0.105);
        const edge = Math.min(8, w * 0.021);
        const hud = button / p.hud.layoutWidth;
        place(p.hud, w - edge - button, 5, hud);
        place(p.pause, 5, 5, s);
        const bar = Math.min(s, full / 820);
        const bottom = h - p.start.layoutHeight * bar - 6;
        place(p.start, w - p.start.layoutWidth * bar - 10, bottom, bar);
        const speech = wide ? Math.min(s, (w * 0.32) / 318) : Math.min(bar, (w - 152 * bar - 22) / 316);
        const y = wide ? Math.max(5, full * 0.09 - top) : h - 110 * speech;
        this.placeThreat(this.threatProgress);
        place(p.advisor, 200 * speech + 4, y, speech);
        place(p.hint, 4, y + 32 * speech, speech);
        place(p.banner, w / 2, (h - top) / 2);
        this.placeMenu();
    }

    /** Anchor the order panel at the same projected pad used for taps, even during rotation. */
    private placeMenu(): void {
        const ctx = this.context,
            view = this.view;
        if (!ctx || this.menuPad === null || !view) return;
        const { width, height, topInset = 0 } = this.size;
        const pad = view.project(ctx.rules.pads[this.menuPad] ?? ctx.rules.village!.sites[this.menuPad - ctx.rules.pads.length]);
        const menu = this.parts.menu;
        const s = Math.min(this.ui, (height - 12) / menu.layoutHeight);
        const w = MENU_WIDTH * s,
            h = menu.layoutHeight * s;
        const x = pad.x * view.scale,
            y = pad.y * view.scale - topInset;
        const above = y - 130 * view.scale - h;
        const below = y + 34 * view.scale;
        const minY = view.wide ? 6 : 52 * this.ui;
        const margin = Math.min(54, width - w - 6);
        const top = above >= minY ? above : below;
        const side = x < width / 2 ? x + 138 * view.scale : x - w - 138 * view.scale;
        menu.scale.set(s);
        menu.position.set(Math.max(6, Math.min(width - w - margin, view.wide ? side : x - w / 2)), Math.max(minY, Math.min(height - h - 6, view.wide ? y - h / 2 : top)));
    }
}
