import type { FieldBody, FieldGuide, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { World, type Body, type StepEvents, type Vec } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { GROUND, LEVELS, type Material } from './levels';
import { RANGE, arc, breakage, buildLevel, clampPull, launchStone, launchVelocity, materialOf } from './range';
import { SlingshotFactory, type SlingshotComponents } from './SlingshotFactory';
import type { SlingshotLogic } from './SlingshotLogic';
import { DEFAULT_SLINGSHOT_CONFIG, type SlingshotConfig } from './config';
import type { SlingshotEmitted, SlingshotPhase } from './types';

export interface SlingshotCommands {
    restart: void;
}

export interface SlingshotOutput {
    phase: SlingshotPhase;
    shot: void;
    smash: { what: string };
    won: void;
    failed: void;
}

type Emitted<T extends SlingshotEmitted['type']> = Extract<SlingshotEmitted, { type: T }>;

const PROGRESS_KEY = 'slingshot.opened';
/** Views that are not bodies of the world: the slingshot and the stone in its pouch. */
const SLING_VIEW = 500000;
const PRONG_VIEW = 500001;
const POUCH_VIEW = 500010;
/** The slingshot's picture (its fork's tips at the pouch, its foot in the ground; GPT's is 573 × 1005). */
const SLING_SIZE = { w: 58, h: 100 };
/**
 * The ground: the earth (repeat size) from the ground's line on past the field, and the grassy strip along its top
 * (GPT's strip is 1536 × 253: 260 px of it are 43 px tall; its grass stands this far above the line), px.
 */
const EARTH_TILE = 120;
const STRIP = { height: 43, above: 12 };
/** The ground reaches this far past the field (under the bleed: its end is never seen), px. */
const GROUND_REACH = { x: 200, y: 700 };
/** A press this close to the pouch takes the stone, px. */
const GRAB = 70;
/** The tips of the fork the band hangs from. */
const PRONGS = [
    { x: RANGE.sling.x - 18, y: RANGE.sling.y - 8 },
    { x: RANGE.sling.x + 18, y: RANGE.sling.y - 8 },
];
const COLORS: Record<Material | 'jar', number> = { wood: 0x9a6a3a, stone: 0x8a8a86, glass: 0x7ac8d8, jar: 0xc0683a };
const EDGES: Record<Material | 'jar', number> = { wood: 0x4a2a10, stone: 0x3a3a38, glass: 0x2a7a8a, jar: 0x5a2a10 };

function loadOpened(): number {
    try {
        return Math.max(1, Number(globalThis.localStorage?.getItem(PROGRESS_KEY)) || 1);
    } catch {
        return 1;
    }
}

function saveOpened(opened: number): void {
    try {
        globalThis.localStorage?.setItem(PROGRESS_KEY, String(opened));
    } catch {
        // no storage: the opened levels last this visit
    }
}

/**
 * „Прашка“: pull the stone back in the slingshot and let go; it flies in an arc (dots show it) into
 * towers of wood, stone and glass with amphorae on them. Everything stacks, tips and falls by physics
 * (`range.ts`: boxes that turn); hits too fast for a material break it, amphorae break when hit, dropped
 * or tipped. `SlingshotLogic` counts stones and points; six levels.
 */
export class SlingshotGame extends PhysicsGame<SlingshotConfig, SlingshotCommands, SlingshotOutput> {
    private readonly factory: SlingshotFactory;
    private logic!: SlingshotLogic;
    private stone: Body | null = null;
    private pulling = false;
    private pull: Vec = { x: 0, y: 0 };
    private still = 0;
    private flight = 0;

    constructor(settings: Settings<SlingshotConfig> | undefined, host: GameHost) {
        super('Slingshot', DEFAULT_SLINGSHOT_CONFIG, settings, host);
        this.factory = new SlingshotFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): SlingshotComponents {
        return this.parts as SlingshotComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): SlingshotComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level: Number(level) || 0, opened: loadOpened() });
        this.startLoop();
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'PLAY', level: Number(level) || 0 });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private get phase(): SlingshotPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('aiming') ? 'aiming' : s?.hasTag('flying') ? 'flying' : s?.hasTag('won') ? 'won' : 'failed';
    }

    private look(body: Body): Omit<FieldBody, 'id' | 'shape' | 'x' | 'y'> {
        const m = materialOf(body) ?? 'wood';
        if (m === 'jar') return { picture: this.factory.art('jar'), pictureScale: 1.08, color: COLORS.jar, edge: EDGES.jar, layer: 2 };
        const s = body.shape as { width: number; height: number };
        const square = Math.abs(s.width - s.height) < 2;
        const standing = s.height > s.width * 1.5;
        return { picture: this.factory.block(m, square), pictureTurn: standing ? Math.PI / 2 : 0, color: COLORS[m], edge: EDGES[m], alpha: m === 'glass' ? 0.85 : 1, layer: 1 };
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.world = new World({ hz: RANGE.hz, iterations: 12 });
        this.listen(p.field.output.on('press'), (pt) => {
            if (this.phase !== 'aiming') return;
            if (Math.hypot(pt.x - RANGE.sling.x, pt.y - RANGE.sling.y) < GRAB) this.pulling = true;
        });
        this.listen(p.field.output.on('drag'), (pt) => {
            if (!this.pulling) return;
            this.pull = clampPull({ x: pt.x - RANGE.sling.x, y: pt.y - RANGE.sling.y });
            this.showPouch();
        });
        this.listen(p.field.output.on('release'), () => this.release());
        this.listen(p.tools.output.on('action'), (id) => this.logic.send({ type: id === 'NEXT' ? 'NEXT' : 'RETRY' }));

        const on = <T extends SlingshotEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('level', (e) => this.buildLevel(e.level));
        on('won', (e) => {
            const t = this.config.texts;
            const opened = this.logic.snapshot?.context.opened ?? 1;
            saveOpened(opened);
            this.showBanner({ title: e.last ? t.allDone : t.won, subtitle: t.wonDetails.replace('{score}', String(e.score)).replace('{bonus}', String(e.bonus)), tone: 'success' });
            this.notify('won');
        });
        on('failed', () => {
            const t = this.config.texts;
            this.showBanner({ title: t.failed, subtitle: t.failedDetails, tone: 'warning' });
            this.notify('failed');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    // ---------------------------------------------------------------- the level

    private buildLevel(index: number): void {
        this.hideBanner();
        this.clearWorld();
        this.stone = null;
        this.pulling = false;
        this.pull = { x: 0, y: 0 };
        const bodies = buildLevel(this.world, LEVELS[index]);
        const f = this.field.commands;
        const left = -GROUND_REACH.x;
        const right = RANGE.width + GROUND_REACH.x;
        const bottom = RANGE.height + GROUND_REACH.y;
        const strip = this.factory.art('ground');
        f.emit('setAreas', [
            {
                points: [{ x: left, y: GROUND }, { x: right, y: GROUND }, { x: right, y: bottom }, { x: left, y: bottom }],
                picture: this.factory.art('earth'),
                color: 0x6a4428,
                tile: EARTH_TILE,
                edge: strip ? undefined : 0x6a9a3a,
                trims: [{ picture: strip, faces: 'up', height: STRIP.height, sink: STRIP.height - STRIP.above }],
            },
        ]);
        for (const b of [...bodies.blocks, ...bodies.jars]) this.show(b, this.look(b));
        const sling = this.factory.art('sling');
        f.emit('addBody', { id: SLING_VIEW, shape: { type: 'box', width: SLING_SIZE.w, height: SLING_SIZE.h }, x: RANGE.sling.x, y: GROUND - SLING_SIZE.h / 2 + 4, picture: sling, color: 0x6a4424, edge: 0x3a2010, layer: 0, alpha: sling ? 1 : 0 });
        if (!sling) {
            f.emit('addBody', { id: PRONG_VIEW, shape: { type: 'capsule', length: GROUND - RANGE.sling.y, radius: 4 }, x: RANGE.sling.x, y: (GROUND + RANGE.sling.y) / 2 + 6, angle: Math.PI / 2, color: 0x7a4a24, edge: 0x3a2010, layer: 0 });
            PRONGS.forEach((t, i) => f.emit('addBody', { id: PRONG_VIEW + 1 + i, shape: { type: 'capsule', length: 22, radius: 3.5 }, x: (t.x + RANGE.sling.x) / 2, y: t.y + 8, angle: Math.PI / 2 + (i ? -0.5 : 0.5), color: 0x7a4a24, edge: 0x3a2010, layer: 0 }));
        }
        this.showPouch();
    }

    /** The stone in the pouch (where the pull holds it), the band and the arc's dots. */
    private showPouch(): void {
        const f = this.field.commands;
        if (this.phase !== 'aiming') {
            f.emit('removeBody', POUCH_VIEW);
            f.emit('setGuides', []);
            return;
        }
        const at = { x: RANGE.sling.x + this.pull.x, y: RANGE.sling.y + this.pull.y };
        f.emit('addBody', { id: POUCH_VIEW, shape: { type: 'circle', radius: RANGE.stone }, x: at.x, y: at.y, picture: this.factory.art('stone'), pictureScale: 1.1, color: 0x8a8a84, edge: 0x3a3a38, layer: 3 });
        const guides: FieldGuide[] = PRONGS.map((t) => ({ points: [t, at], color: 0x3a2410, width: 3, alpha: 0.95 }));
        if (Math.hypot(this.pull.x, this.pull.y) > 12) for (const dot of arc(at, launchVelocity(this.pull))) guides.push({ circle: { x: dot.x, y: dot.y, radius: 1.6 }, color: 0xfff4d6, width: 2, alpha: 0.8 });
        f.emit('setGuides', guides);
    }

    private release(): void {
        if (!this.pulling) return;
        this.pulling = false;
        const pull = this.pull;
        this.pull = { x: 0, y: 0 };
        if (Math.hypot(pull.x, pull.y) < 12 || this.phase !== 'aiming') {
            this.showPouch();
            return;
        }
        // the stone leaves the pouch: no stone, band or dots there while it flies
        this.field.commands.emit('removeBody', POUCH_VIEW);
        this.field.commands.emit('setGuides', []);
        this.stone = launchStone(this.world, pull);
        this.show(this.stone, { picture: this.factory.art('stone'), pictureScale: 1.1, color: 0x8a8a84, edge: 0x3a3a38, layer: 3 });
        this.still = 0;
        this.flight = 0;
        this.logic.send({ type: 'SHOT' });
        this.notify('shot');
    }

    protected afterStep(events: StepEvents, dt: number): void {
        for (const body of breakage(this.world, events)) {
            const m = materialOf(body);
            this.field.commands.emit('burst', { x: body.x, y: body.y, color: m ? COLORS[m] : 0x8a8a84, count: m === 'jar' ? 16 : 10, size: 3 });
            this.forget(body);
            if (body === this.stone) this.stone = null;
            if (m) {
                this.logic.send({ type: 'BROKE', what: m });
                if (m !== 'stone') this.notify('smash', { what: m });
            }
        }
        if (this.phase !== 'flying') return;
        this.flight += dt;
        this.still = this.world.resting(6) ? this.still + dt : 0;
        if (this.still > this.config.settleS || this.flight > this.config.maxFlightS) {
            if (this.stone) this.forget(this.stone);
            this.stone = null;
            this.logic.send({ type: 'SETTLED' });
        }
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase = this.phase;
        this.notify('phase', phase);
        const ctx = s.context;
        this.p.level.commands.emit('setText', `${t.level} ${ctx.level + 1} · ${LEVELS[ctx.level].name}`);
        this.p.stones.commands.emit('setText', `${t.stones} ${ctx.stones} · ${t.score} ${ctx.score}`);
        const last = ctx.level + 1 >= LEVELS.length;
        this.p.tools.commands.emit('showOnly', phase === 'won' && !last ? ['RETRY', 'NEXT'] : ['RETRY']);
        if (phase === 'aiming') this.showPouch();
        else if (phase !== 'flying') this.field.commands.emit('setGuides', []);
    }
}
