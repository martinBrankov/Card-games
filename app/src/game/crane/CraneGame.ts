import type { FieldBody, Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { reach, standing, topEdges } from '../build-kit/dressing';
import type { Body, StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { CraneFactory, type CraneComponents } from './CraneFactory';
import type { CraneLogic } from './CraneLogic';
import { DEFAULT_CRANE_CONFIG, type CraneConfig } from './config';
import type { CraneEmitted, CranePhase } from './moves';
import { Drop, MODES, SITE, dropBlock, fixBlock, hook, newSite, type CraneMode } from './site';

export interface CraneCommands {
    restart: void;
}

export interface CraneOutput {
    phase: CranePhase;
    dropped: void;
    landed: { perfect: boolean };
    missed: void;
    over: void;
}

type Emitted<T extends CraneEmitted['type']> = Extract<CraneEmitted, { type: T }>;

const STORE = 'crane.record';
/** Views that are not bodies: the block on the hook, the arm, the trolley, the cab. */
const HANG_VIEW = 900000;
const ARM_VIEW = 900001;
const TROLLEY_VIEW = 900002;
const CAB_VIEW = 900003;
/**
 * The crane's tower on the right (Martin: „the crane's base on the right side“): its mast from the ground up past
 * any tower the view can climb to, px. An area's texture repeats from the field's origin: `left` is a multiple of
 * `width`, so the lattice lines up with the mast's sides.
 */
const MAST = { left: 320, width: 20, top: -8000 };
const MAST_X = MAST.left + MAST.width / 2;
/** The mast's footing on the ground and the cab under the arm, px. */
const BASE_WIDTH = 60;
const CAB = { width: 40, height: 31 };
/** The arm: as wide as the view and a little more; its root (the picture's left end, mirrored) this far past the mast's middle, px. */
const ARM = { width: SITE.width + 40, height: 14, root: 12 };
/** The tower's top stays this far below the view's top, px. */
const TOP_IN_VIEW = 300;

/**
 * „Кран“: a crane swings a floor over the tower; tap to let it go. It falls with real physics (`site.ts`):
 * on the tower it becomes a floor (snapped over the one below when it lands right on it – a combo of
 * perfect drops scores more); hanging too far over the edge it tips off and a life is lost. The view rises
 * with the tower. Three modes (menu levels) with their own record; `CraneLogic` counts.
 */
export class CraneGame extends PhysicsGame<CraneConfig, CraneCommands, CraneOutput> {
    private readonly factory: CraneFactory;
    private logic!: CraneLogic;
    private tower: Body[] = [];
    private falling: Drop | null = null;
    private top: number = SITE.ground;
    private clock = 0;
    private viewY = 0;

    constructor(settings: Settings<CraneConfig> | undefined, host: GameHost) {
        super('Crane', DEFAULT_CRANE_CONFIG, settings, host);
        this.factory = new CraneFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): CraneComponents {
        return this.parts as CraneComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): CraneComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    private get mode(): CraneMode {
        return MODES[this.logic.snapshot?.context.mode ?? 0];
    }

    private get phase(): CranePhase {
        const s = this.logic.snapshot;
        return s?.hasTag('swinging') ? 'swinging' : s?.hasTag('falling') ? 'falling' : 'over';
    }

    protected startLogic(level: string): void {
        const mode = Math.max(0, Math.min(MODES.length - 1, Number(level) || 0));
        this.logic.start({ mode, record: this.record(mode) });
        this.startLoop();
    }

    protected newGame(level: string): void {
        const mode = Math.max(0, Math.min(MODES.length - 1, Number(level) || 0));
        this.logic.send({ type: 'PLAY', mode });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), () => this.drop());
        this.listen(p.tools.output.on('action'), (id) => (id === 'DROP' ? this.drop() : this.logic.send({ type: 'RETRY' })));
        const on = <T extends CraneEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('start', () => this.openSite());
        on('landed', (e) => {
            if (e.perfect && e.combo > 0) {
                this.showBanner({ title: this.config.texts.perfect.replace('{combo}', String(e.combo)), tone: 'success' });
                setTimeout(() => this.phase !== 'over' && this.hideBanner(), 700);
            }
            this.notify('landed', { perfect: e.perfect });
        });
        on('missed', () => this.notify('missed'));
        on('over', (e) => {
            const t = this.config.texts;
            const ctx = this.logic.snapshot?.context;
            if (ctx && e.record) this.saveRecord(ctx.mode, ctx.score);
            const details = (e.record ? t.record : t.overDetails).replace('{floors}', String(e.floors)).replace('{score}', String(e.score));
            this.showBanner({ title: t.over, subtitle: details, tone: e.record ? 'success' : 'warning' });
            this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    // ---------------------------------------------------------------- the site

    private openSite(): void {
        this.hideBanner();
        this.clearWorld();
        const { world, foundation } = newSite();
        this.world = world;
        this.tower = [];
        this.falling = null;
        this.top = SITE.ground;
        this.clock = 0;
        this.viewY = 0;
        this.field.commands.emit('setView', { x: 0, y: 0 });
        this.showGround();
        this.show(foundation, { picture: this.factory.art('foundation'), color: 0x8a8478, edge: 0x3a3630, layer: 1 });
        this.showCrane();
    }

    /** The ground (on past the field's edges, with its gravel edge) and the things lying about on it. */
    private showGround(): void {
        const a = (key: Parameters<CraneFactory['art']>[0]) => this.factory.art(key);
        const top = SITE.ground + 30;
        const points = reach([{ x: -20, y: top }, { x: SITE.width + 20, y: top }, { x: SITE.width + 20, y: top + 400 }, { x: -20, y: top + 400 }], { left: 0, right: SITE.width, bottom: SITE.height });
        const ground = a('ground');
        const mast = [
            { x: MAST.left, y: MAST.top },
            { x: MAST.left + MAST.width, y: MAST.top },
            { x: MAST.left + MAST.width, y: top + 4 },
            { x: MAST.left, y: top + 4 },
        ];
        this.field.commands.emit('setAreas', [
            { points: mast, picture: a('mast'), color: 0xd69c16, tile: MAST.width },
            { points, picture: ground, color: 0x6a5a40, tile: 120, edge: ground ? undefined : 0x3a2a18, trims: [{ picture: a('groundTop'), faces: 'up', height: 16, sink: 6 }] },
        ]);
        const edges = topEdges(points);
        const middle = SITE.width / 2;
        // the tower's footing stands where the right barrier and cone were
        this.field.commands.emit('setDecor', [
            ...standing(edges, { pictures: [a('base')], width: [BASE_WIDTH, BASE_WIDTH], sink: 4 }, [MAST_X], 6),
            ...standing(edges, { pictures: [a('barrier')], width: [40, 40], sink: 3 }, [16], 7),
            ...standing(edges, { pictures: [a('cone')], width: [14, 14], sink: 2 }, [52], 8),
            ...standing(edges, { pictures: [a('bricks')], width: [46, 46], sink: 3 }, [middle - 100], 9),
            ...standing(edges, { pictures: [a('pipes')], width: [50, 50], sink: 3 }, [middle + 88], 10),
        ]);
    }

    private blockLook(): Omit<FieldBody, 'id' | 'shape' | 'x' | 'y' | 'angle'> {
        return { picture: this.factory.art('block'), color: 0xc8a070, edge: 0x5a3a20, layer: 2 };
    }

    /** The arm across the top of the view (its root on the tower, right), the cab under it, the trolley and the block on the hook (while swinging). */
    private showCrane(): void {
        const f = this.field.commands;
        const at = hook(this.mode, this.clock, this.top);
        const arm = this.viewY + 10;
        f.emit('addBody', { id: ARM_VIEW, shape: { type: 'box', width: ARM.width, height: ARM.height }, x: MAST_X + ARM.root - ARM.width / 2, y: arm, picture: this.factory.art('arm'), mirror: true, color: 0xd8a020, edge: 0x5a4010, layer: 3 });
        f.emit('addBody', { id: CAB_VIEW, shape: { type: 'box', width: CAB.width, height: CAB.height }, x: MAST_X, y: arm + ARM.height / 2 + CAB.height / 2 - 2, picture: this.factory.art('cab'), color: 0xd69c16, edge: 0x5a4010, layer: 3 });
        f.emit('addBody', { id: TROLLEY_VIEW, shape: { type: 'box', width: 30, height: 20 }, x: at.x, y: arm + 8, picture: this.factory.art('trolley'), color: 0x4a4a4a, edge: 0x1a1a1a, layer: 3 });
        const swinging = this.phase === 'swinging';
        if (swinging) f.emit('addBody', { id: HANG_VIEW, shape: { type: 'box', width: this.mode.block, height: SITE.blockH }, x: at.x, y: at.y, ...this.blockLook(), layer: 3 });
        else f.emit('removeBody', HANG_VIEW);
        f.emit('setGuides', swinging ? [{ points: [{ x: at.x, y: arm + 16 }, { x: at.x, y: at.y - SITE.blockH / 2 }], color: 0x2a2a2a, width: 2 }] : []);
    }

    private drop(): void {
        if (this.phase !== 'swinging') return;
        const at = hook(this.mode, this.clock, this.top);
        const block = dropBlock(this.world, this.mode, at);
        this.falling = new Drop(block, this.top, this.tower[this.tower.length - 1]?.x ?? SITE.width / 2);
        this.show(block, this.blockLook());
        this.logic.send({ type: 'DROP' });
        this.notify('dropped');
    }

    // ---------------------------------------------------------------- every frame

    protected frame(dt: number): void {
        this.clock += dt;
        super.frame(dt);
        // the view rises with the tower
        const want = Math.min(0, this.top - TOP_IN_VIEW);
        this.viewY += (want - this.viewY) * Math.min(1, dt * 3);
        this.field.commands.emit('setView', { x: 0, y: this.viewY });
        this.showCrane();
    }

    protected afterStep(_events: StepEvents, dt: number): void {
        const drop = this.falling;
        if (!drop || this.phase !== 'falling') return;
        const result = drop.update(dt);
        if (!result) return;
        this.falling = null;
        if (!result.landed) return this.miss(drop.block);
        this.forget(drop.block);
        const fixed = fixBlock(this.world, drop.block, this.mode, result.perfect ? drop.centre : null);
        this.show(fixed, this.blockLook());
        this.tower.push(fixed);
        this.top = Math.min(this.top, fixed.y - SITE.blockH / 2);
        if (result.perfect) this.field.commands.emit('burst', { x: fixed.x, y: fixed.y - SITE.blockH / 2, color: 0xffd860, count: 14, size: 3 });
        this.logic.send({ type: 'LANDED', perfect: result.perfect });
    }

    private miss(block: Body): void {
        this.field.commands.emit('burst', { x: block.x, y: Math.min(block.y, this.top + 40), color: 0xc8a070, count: 12, size: 3 });
        this.forget(block);
        this.logic.send({ type: 'MISSED' });
    }

    // ---------------------------------------------------------------- state on screen

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        this.notify('phase', this.phase);
        const ctx = s.context;
        this.p.floors.commands.emit('setText', t.floors.replace('{floors}', String(ctx.floors)).replace('{score}', String(ctx.score)));
        this.p.lives.commands.emit('setText', t.lives.replace('{lives}', '♥'.repeat(ctx.lives) + '♡'.repeat(Math.max(0, 3 - ctx.lives))));
        this.p.tools.commands.emit('showOnly', this.phase === 'over' ? ['RETRY'] : ['DROP', 'RETRY']);
    }

    private record(mode: number): number {
        try {
            return Number(globalThis.localStorage?.getItem(`${STORE}.${mode}`)) || 0;
        } catch {
            return 0;
        }
    }

    private saveRecord(mode: number, score: number): void {
        try {
            globalThis.localStorage?.setItem(`${STORE}.${mode}`, String(score));
        } catch {
            // no storage: the record lasts this visit
        }
    }
}
