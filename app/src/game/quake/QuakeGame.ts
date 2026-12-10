import type { FieldBody, FieldGuide, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { BUILD_FIELD } from '../build-kit/BuildFactory';
import { BuildGame, type Outcome } from '../build-kit/BuildGame';
import type { Truss } from '../truss';
import { DEFAULT_QUAKE_CONFIG, type QuakeConfig } from './config';
import { GROUND, LEVELS, type QuakeLevel } from './levels';
import { QuakeFactory } from './QuakeFactory';
import { Shake, type ShakeStage } from './shake';

/** Field ids of the foundation slab, the water tank and the flag at the line. */
const SLAB_VIEW = 40000;
const TANK_VIEW = 40001;
const FLAG_VIEW = 40010;
/** The water tank (Martin: about three times as big as it was, 28 × 26), in its picture's shape, standing on the middle of the platform. */
const TANK = { w: 68, h: 84 };
const SLAB_H = 14;

/**
 * „Земетресение“: build a tower up to the gold line from wood, steel and ropes within the budget; the test
 * puts a water tank on its top joint, sways the ground and then blows the wind (`shake.ts`) – the tank
 * must still be at the line at the end. Six towers (`levels.ts`). Building, budget and stress colours are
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

    protected notReady(level: QuakeLevel): string | null {
        const top = Math.min(...this.design.joints.filter((j) => !j.anchor).map((j) => j.y));
        return top <= level.mark ? null : this.config.texts.tooLow;
    }

    protected setupTest(truss: Truss, level: QuakeLevel): void {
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

    protected levelGuides(level: QuakeLevel): FieldGuide[] {
        return [{ points: [{ x: 8, y: level.mark }, { x: BUILD_FIELD.width - 30, y: level.mark }], color: 0xf0c050, width: 2, alpha: 0.9, dashed: true }];
    }

    private slabLook(level: QuakeLevel, dx = 0): FieldBody {
        const xs = level.anchors.map((a) => a.x);
        const left = Math.min(...xs) - 24;
        const right = Math.max(...xs) + 24;
        this.slabX = (left + right) / 2;
        return { id: SLAB_VIEW, shape: { type: 'box', width: right - left, height: SLAB_H }, x: this.slabX + dx, y: GROUND + SLAB_H / 2 - 2, picture: this.factory.own('slab'), color: 0x9a9488, edge: 0x4a4640, layer: 0 };
    }

    /** The foundation slab and the flag at the line. */
    protected drawExtras(level: QuakeLevel): void {
        const f = this.field.commands;
        f.emit('addBody', this.slabLook(level));
        f.emit('addBody', { id: FLAG_VIEW, shape: { type: 'box', width: 16, height: 30 }, x: BUILD_FIELD.width - 18, y: level.mark - 13, picture: this.factory.art('flag'), color: 0xd83a2a, edge: 0x6a1a10, layer: 1 });
    }

    protected showActors(): void {
        const tank = this.shake?.tank;
        if (tank) this.showActor({ id: TANK_VIEW, shape: { type: 'box', width: TANK.w, height: TANK.h }, ...tankPose(tank), picture: this.factory.own('tank'), color: 0x8a5a3a, edge: 0x3a2010, layer: 3 });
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

/** The tank's middle and turn when it stands on the platform at `at` (its foot 2 px into it, upright to the platform). */
function tankPose(at: { x: number; y: number; angle: number }): { x: number; y: number; angle: number } {
    const up = TANK.h / 2 - 2;
    return { x: at.x + Math.sin(at.angle) * up, y: at.y - Math.cos(at.angle) * up, angle: at.angle };
}
