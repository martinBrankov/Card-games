import type { FieldBody, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { BUILD_FIELD } from '../build-kit/BuildFactory';
import { BuildGame, type Outcome } from '../build-kit/BuildGame';
import { vehiclePose, type Truss } from '../truss';
import { DEFAULT_RAMP_CONFIG, type RampConfig } from './config';
import { CAR, Jump, addCar } from './jump';
import { BOTTOM, LEVELS, START, type RampLevel } from './levels';
import { RampFactory } from './RampFactory';

/** Field ids of the car, its wheels and the flag. */
const CAR_VIEW = 40000;
const WHEEL_VIEW = 40001;
const FLAG_VIEW = 40010;
const FLAG = { w: 16, h: 30 };
/** The car's picture (GPT's, 2 : 1) around its frame's middle: its wheel arches over the axles (measured: 22 % and 78 % of its width, the wheels' centres at 81 % of its height). */
const CAR_PICTURE = { width: 46, height: 23, lift: 0 };

/**
 * „Рампа“: a car comes down the hill; build a ramp from road, wood and steel within the budget so that it
 * jumps the gap (`jump.ts`) and stops past the flag on its wheels. Six jumps (`levels.ts`): higher banks,
 * a wall, a low ceiling, two gaps. Building, budget and stress colours are the building games' (`BuildGame`).
 */
export class RampGame extends BuildGame<RampConfig, RampLevel> {
    protected readonly levels = LEVELS;
    protected readonly storeKey = 'ramp';
    /** The cliffs go down past the field with broken walls: only their bottom is pushed on. */
    protected readonly rockBounds = { left: 0, right: BUILD_FIELD.width, bottom: BOTTOM };
    protected readonly factory: RampFactory;
    private jump: Jump | null = null;

    constructor(settings: Settings<RampConfig> | undefined, host: GameHost) {
        super('Ramp', DEFAULT_RAMP_CONFIG, settings, host);
        this.factory = new RampFactory(host, this.config);
    }

    protected setupTest(truss: Truss, level: RampLevel): void {
        this.jump = new Jump(addCar(truss), level);
    }

    protected testFrame(dt: number): Outcome {
        const result = this.jump?.update(dt, this.time) ?? null;
        if (!result) return null;
        if (result === 'landed') return { passed: true };
        const t = this.config.texts;
        return { passed: false, reason: result === 'fell' ? t.fell : result === 'tipped' ? t.tipped : t.stuck };
    }

    private carLook(x: number, y: number, angle: number): FieldBody {
        return { id: CAR_VIEW, shape: { type: 'box', width: CAR_PICTURE.width, height: CAR_PICTURE.height }, x, y: y - CAR_PICTURE.lift, angle, picture: this.factory.own('car'), color: 0xc83a2a, edge: 0x5a1a10, layer: 3 };
    }

    private wheelLook(i: number, x: number, y: number, angle = 0): FieldBody {
        return { id: WHEEL_VIEW + 1 + i, shape: { type: 'circle', radius: CAR.wheelRadius }, x, y, angle, picture: this.factory.art('wheel'), pictureScale: 1.05, color: 0x2a2a2a, edge: 0x8a8a8a, layer: 3 };
    }

    /** The flag past the gap and the car waiting on the hill. */
    protected drawExtras(level: RampLevel): void {
        const f = this.field.commands;
        const ground = Math.min(...level.rock.flatMap((poly) => poly.filter((p) => p.x >= level.finish + 20 && p.x <= level.finish + 40).map((p) => p.y)), 257);
        f.emit('addBody', { id: FLAG_VIEW, shape: { type: 'box', width: FLAG.w, height: FLAG.h }, x: level.finish + 30, y: ground - FLAG.h / 2, picture: this.factory.art('flag'), color: 0xd83a2a, edge: 0x6a1a10, layer: 1 });
        const wheelY = START.y - CAR.wheelRadius;
        const bottom = wheelY - CAR.drop;
        f.emit('addBody', this.carLook(START.x + CAR.length / 2, bottom - CAR.height / 2, 0));
        CAR.axles.forEach((ax, i) => f.emit('addBody', this.wheelLook(i, START.x + ax, wheelY)));
    }

    protected showActors(): void {
        const car = this.jump?.car;
        if (!car) return;
        const pose = vehiclePose(car);
        this.showActor(this.carLook(pose.x, pose.y, pose.angle));
        car.wheels.forEach((w, i) => this.showActor(this.wheelLook(i, w.x, w.y, w.angle)));
    }

    protected moveActors(): void {
        const car = this.jump?.car;
        if (!car) return;
        const pose = vehiclePose(car);
        const poses = [{ id: CAR_VIEW, x: pose.x + Math.sin(pose.angle) * CAR_PICTURE.lift, y: pose.y - Math.cos(pose.angle) * CAR_PICTURE.lift, angle: pose.angle }];
        car.wheels.forEach((w, i) => poses.push({ id: WHEEL_VIEW + 1 + i, x: w.x, y: w.y, angle: w.angle }));
        this.field.commands.emit('moveBodies', poses);
    }
}
