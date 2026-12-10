import type { FieldBody, FieldGuide, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { BUILD_FIELD } from '../build-kit/BuildFactory';
import { BuildGame, type Outcome } from '../build-kit/BuildGame';
import type { Truss } from '../truss';
import { DEFAULT_QUAKE_CONFIG, type QuakeConfig } from './config';
import { GROUND, LEVELS, type QuakeLevel } from './levels';
import { QuakeFactory } from './QuakeFactory';
import { SEAT_WIDTH, Shake, seatOf, type ShakeStage } from './shake';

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
/** The tank's place shown on the line while building: faint, over the white seat mark (`SEAT_WIDTH` wide). */
const GHOST_ALPHA = 0.3;
const SEAT = { color: 0xfff4d6, width: 3, alpha: 0.95, tick: 9 };
const SLAB_H = 14;
/** The dust when a tank that nothing held lands. */
const DUST = { color: 0xd8c8a0, count: 16, size: 3 };

/**
 * „Земетресение“: build a tower up to the gold line from wood, steel and ropes within the budget; the test
 * puts a water tank on its seat (the white mark on the line – without the tower there, it falls to the
 * ground), sways the ground and then blows the wind (`shake.ts`) – the tank must still be at the line at the end.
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
    private dusted = false;

    constructor(settings: Settings<QuakeConfig> | undefined, host: GameHost) {
        super('Quake', DEFAULT_QUAKE_CONFIG, settings, host);
        this.factory = new QuakeFactory(host, this.config);
    }

    protected structureOptions() {
        return { jointRadius: 3 };
    }

    protected setupTest(truss: Truss, level: QuakeLevel): void {
        this.field.commands.emit('removeBody', GHOST_VIEW);
        this.shake = new Shake(truss, this.structure!, level);
        this.stage = null;
        this.dusted = false;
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
        if (shake.landed && !this.dusted) this.dust();
        const t = this.config.texts;
        return result === 'stood' ? { passed: true } : result === 'fell' ? { passed: false, reason: shake.missed ? t.missed : t.failedDetails } : null;
    }

    /** A tank that nothing held is down: dust under its feet, the hint cleared. */
    private dust(): void {
        this.dusted = true;
        this.setHint('');
        const at = this.shake!.tank;
        this.field.commands.emit('burst', { x: at.x, y: at.y, ...DUST });
        this.notify('crack');
    }

    /** The gold line, and while building the tank's seat on it: where the tower must hold it (`SEAT_WIDTH`). */
    protected levelGuides(level: QuakeLevel): FieldGuide[] {
        const line: FieldGuide = { points: [{ x: 8, y: level.mark }, { x: BUILD_FIELD.width - 30, y: level.mark }], color: 0xf0c050, width: 2, alpha: 0.9, dashed: true };
        if (this.phase !== 'building') return [line];
        const left = seatOf(level) - SEAT_WIDTH / 2;
        const right = left + SEAT_WIDTH;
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
        f.emit('addBody', this.tankLook(GHOST_VIEW, { x: seatOf(level), y: level.mark, angle: 0 }, GHOST_ALPHA, 1));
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
