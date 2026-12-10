import type { FieldBody, FieldGuide, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { BUILD_FIELD } from '../build-kit/BuildFactory';
import { BuildGame, type Outcome } from '../build-kit/BuildGame';
import type { Truss } from '../truss';
import { DEFAULT_QUAKE_CONFIG, type QuakeConfig } from './config';
import { GROUND, LEVELS, type QuakeLevel } from './levels';
import { QuakeFactory } from './QuakeFactory';
import { MIN_PLATFORM, Shake, spanOf, topOf, type ShakeStage } from './shake';

/** Field ids of the foundation slab, the water tank and the flag at the line. */
const SLAB_VIEW = 40000;
const TANK_VIEW = 40001;
const GHOST_VIEW = 40002;
const FLAG_VIEW = 40010;
/**
 * The water tank (Martin: about three times as big as it was, 28 × 26), in its picture's shape, standing with
 * the middle between its feet on the middle of the platform (Martin: „centred by its legs, not by the
 * picture“): `feet` = where that middle is in the picture, a share of its width from the left (GPT's tank:
 * 157 of 270 px – the tap on its left makes the picture wider there).
 */
const TANK = { w: 68, h: 84, feet: 0.58 };
/** The tank's place shown on the line while building: faint, over the mark of the narrowest platform. */
const GHOST_ALPHA = 0.3;
const SEAT = { color: 0xfff4d6, width: 3, alpha: 0.95, tick: 9 };
const SLAB_H = 14;

/**
 * „Земетресение“: build a tower up to the gold line from wood, steel and ropes within the budget; the test
 * puts a water tank on its top platform (at least `MIN_PLATFORM` wide – its seat is marked on the line),
 * sways the ground and then blows the wind (`shake.ts`) – the tank must still be at the line at the end.
 * Six towers (`levels.ts`). Building, budget and stress colours are
 * the building games' (`BuildGame`).
 */
export class QuakeGame extends BuildGame<QuakeConfig, QuakeLevel> {
    protected readonly levels = LEVELS;
    protected readonly storeKey = 'quake';
    protected readonly factory: QuakeFactory;
    /** A flat building plot: no mist. */
    protected readonly misty = false;
    private shake: Shake | null = null;
    private stage: ShakeStage | null = null;
    private slabX = 0;

    constructor(settings: Settings<QuakeConfig> | undefined, host: GameHost) {
        super('Quake', DEFAULT_QUAKE_CONFIG, settings, host);
        this.factory = new QuakeFactory(host, this.config);
    }

    protected structureOptions() {
        return { jointRadius: 3 };
    }

    /** Not tested: a tower below the line, or with a top too narrow for the tank's legs. */
    protected notReady(level: QuakeLevel): string | null {
        const top = topOf(this.design.joints.filter((j) => !j.anchor));
        const t = this.config.texts;
        if (!top.length || Math.min(...top.map((j) => j.y)) > level.mark) return t.tooLow;
        return spanOf(top) >= MIN_PLATFORM ? null : t.tooNarrow;
    }

    protected setupTest(truss: Truss, level: QuakeLevel): void {
        this.field.commands.emit('removeBody', GHOST_VIEW);
        this.shake = new Shake(truss, this.structure!, level);
        this.stage = null;
    }

    protected testFrame(): Outcome {
        const shake = this.shake;
        if (!shake) return null;
        const stage = shake.stage(this.time);
        if (stage !== this.stage) {
            this.stage = stage;
            const t = this.config.texts;
            this.setHint(stage === 'calm' ? t.calm : stage === 'quake' ? t.quake : stage === 'wind' ? t.wind : '');
        }
        const result = shake.update(this.time);
        return result === 'stood' ? { passed: true } : result === 'fell' ? { passed: false, reason: this.config.texts.failedDetails } : null;
    }

    /** The gold line, and while building the seat on it: the narrowest top the tank can stand on (`MIN_PLATFORM`). */
    protected levelGuides(level: QuakeLevel): FieldGuide[] {
        const line: FieldGuide = { points: [{ x: 8, y: level.mark }, { x: BUILD_FIELD.width - 30, y: level.mark }], color: 0xf0c050, width: 2, alpha: 0.9, dashed: true };
        if (this.phase !== 'building') return [line];
        const left = seatMiddle(level) - MIN_PLATFORM / 2;
        const right = left + MIN_PLATFORM;
        const y = level.mark;
        const seat = [
            { x: left, y: y - SEAT.tick },
            { x: left, y },
            { x: right, y },
            { x: right, y: y - SEAT.tick },
        ];
        return [line, { points: seat, color: SEAT.color, width: SEAT.width, alpha: SEAT.alpha }];
    }

    private slabLook(level: QuakeLevel, dx = 0): FieldBody {
        const xs = level.anchors.map((a) => a.x);
        const left = Math.min(...xs) - 24;
        const right = Math.max(...xs) + 24;
        this.slabX = (left + right) / 2;
        return { id: SLAB_VIEW, shape: { type: 'box', width: right - left, height: SLAB_H }, x: this.slabX + dx, y: GROUND + SLAB_H / 2 - 2, picture: this.factory.own('slab'), color: 0x9a9488, edge: 0x4a4640, layer: 0 };
    }

    /** The foundation slab, the flag at the line and the tank's faint place on the line (until the test). */
    protected drawExtras(level: QuakeLevel): void {
        const f = this.field.commands;
        f.emit('addBody', this.slabLook(level));
        f.emit('addBody', this.tankLook(GHOST_VIEW, { x: seatMiddle(level), y: level.mark, angle: 0 }, GHOST_ALPHA, 1));
        f.emit('addBody', { id: FLAG_VIEW, shape: { type: 'box', width: 16, height: 30 }, x: BUILD_FIELD.width - 18, y: level.mark - 13, picture: this.factory.art('flag'), color: 0xd83a2a, edge: 0x6a1a10, layer: 1 });
    }

    protected showActors(): void {
        const tank = this.shake?.tank;
        if (tank) this.showActor(this.tankLook(TANK_VIEW, tank, 1, 3));
    }

    /** The tank standing on `at` (see `tankPose`). */
    private tankLook(id: number, at: { x: number; y: number; angle: number }, alpha: number, layer: number): FieldBody {
        return { id, shape: { type: 'box', width: TANK.w, height: TANK.h }, ...tankPose(at), picture: this.factory.own('tank'), color: 0x8a5a3a, edge: 0x3a2010, alpha, layer };
    }

    protected moveActors(): void {
        const s = this.structure;
        const tank = this.shake?.tank;
        if (!s || !tank) return;
        const anchor = [...s.nodes.values()].find((n) => n.fixed);
        const first = this.levelSpec.anchors[0];
        const dx = anchor ? anchor.x - first.x : 0;
        this.field.commands.emit('moveBodies', [
            { id: TANK_VIEW, ...tankPose(tank) },
            { id: SLAB_VIEW, x: this.slabX + dx, y: GROUND + SLAB_H / 2 - 2 },
        ]);
    }
}

/**
 * The tank picture's middle and turn when the tank stands on the platform at `at`: the middle between its feet
 * on `at` (the picture moved back along the platform by how far that is from its middle), its feet 2 px into
 * the platform, upright to it.
 */
function tankPose(at: { x: number; y: number; angle: number }): { x: number; y: number; angle: number } {
    const up = TANK.h / 2 - 2;
    const back = (TANK.feet - 0.5) * TANK.w;
    const cos = Math.cos(at.angle);
    const sin = Math.sin(at.angle);
    return { x: at.x + sin * up - cos * back, y: at.y - cos * up - sin * back, angle: at.angle };
}

/** Where the seat for the tank is shown on the line: over the middle of the foundation. */
function seatMiddle(level: QuakeLevel): number {
    const xs = level.anchors.map((a) => a.x);
    return (Math.min(...xs) + Math.max(...xs)) / 2;
}
