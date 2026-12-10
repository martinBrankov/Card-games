import type { FieldBody, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { BUILD_FIELD } from '../build-kit/BuildFactory';
import { BuildGame, type Outcome } from '../build-kit/BuildGame';
import { vehiclePose, type Truss, type Vehicle } from '../truss';
import { BridgeBuilderFactory } from './BridgeBuilderFactory';
import { DEFAULT_BRIDGE_BUILDER_CONFIG, type BridgeBuilderConfig } from './config';
import { Crossing, TRUCK, addTruck } from './crossing';
import { BOTTOM, FINISH, LEVELS, ROAD, START_X, type BridgeLevel } from './levels';

/** Field ids of the truck, its wheels and the flag. */
const TRUCK_VIEW = 40000;
const WHEEL_VIEW = 40001;
const FLAG_VIEW = 40010;
const FLAG = { w: 18, h: 34 };
/** The truck's picture (the same as Камион с товар's: 2.4 : 1) over its body. */
const TRUCK_BOX = { w: TRUCK.length + 10, h: (TRUCK.length + 10) / 2.4 };

/**
 * „Мостостроител“: build a bridge over the gap from beams of road, wood, steel and rope within the budget;
 * the test sends a truck over it (`crossing.ts`) – it must reach the flag. Six crossings (`levels.ts`), the
 * last with a heavy load. The building, the budget and the stress colours are the building games' (`BuildGame`).
 */
export class BridgeBuilderGame extends BuildGame<BridgeBuilderConfig, BridgeLevel> {
    protected readonly levels = LEVELS;
    protected readonly storeKey = 'bridge-builder';
    /** The cliffs go down past the field with broken walls: only their bottom is pushed on. */
    protected readonly rockBounds = { left: 0, right: BUILD_FIELD.width, bottom: BOTTOM };
    protected readonly factory: BridgeBuilderFactory;
    private crossing: Crossing | null = null;

    constructor(settings: Settings<BridgeBuilderConfig> | undefined, host: GameHost) {
        super('BridgeBuilder', DEFAULT_BRIDGE_BUILDER_CONFIG, settings, host);
        this.factory = new BridgeBuilderFactory(host, this.config);
    }

    protected setupTest(truss: Truss, level: BridgeLevel): void {
        this.crossing = new Crossing(addTruck(truss, level), level);
    }

    protected testFrame(dt: number): Outcome {
        const result = this.crossing?.update(dt, this.time) ?? null;
        if (!result) return null;
        if (result === 'crossed') return { passed: true };
        const t = this.config.texts;
        return { passed: false, reason: result === 'fell' ? t.fell : result === 'tipped' ? t.tipped : t.stuck };
    }

    private truckLook(x: number, y: number, angle: number): FieldBody {
        return { id: TRUCK_VIEW, shape: { type: 'box', width: TRUCK_BOX.w, height: TRUCK_BOX.h }, x, y: y - 4, angle, picture: this.factory.art('truck'), color: 0xc8962a, edge: 0x5a3a10, layer: 3 };
    }

    private wheelLook(i: number, x: number, y: number, angle = 0): FieldBody {
        return { id: WHEEL_VIEW + 1 + i, shape: { type: 'circle', radius: TRUCK.wheelRadius }, x, y, angle, picture: this.factory.art('wheel'), pictureScale: 1.05, color: 0x2a2a2a, edge: 0x8a8a8a, layer: 3 };
    }

    /** The flag on the far side and the truck parked at the start. */
    protected drawExtras(level: BridgeLevel): void {
        const f = this.field.commands;
        const fx = Math.min(BUILD_FIELD.width - 12, level.right + FINISH + TRUCK.length + 4);
        f.emit('addBody', { id: FLAG_VIEW, shape: { type: 'box', width: FLAG.w, height: FLAG.h }, x: fx, y: ROAD - FLAG.h / 2, picture: this.factory.art('flag'), color: 0xd83a2a, edge: 0x6a1a10, layer: 1 });
        const wheelY = ROAD - TRUCK.wheelRadius;
        const bottom = wheelY - TRUCK.drop;
        f.emit('addBody', this.truckLook(START_X + TRUCK.length / 2, bottom - TRUCK.height / 2, 0));
        TRUCK.axles.forEach((ax, i) => f.emit('addBody', this.wheelLook(i, START_X + ax, wheelY)));
    }

    protected showActors(): void {
        const truck = this.crossing?.truck;
        if (!truck) return;
        const pose = vehiclePose(truck);
        this.showActor(this.truckLook(pose.x, pose.y, pose.angle));
        truck.wheels.forEach((w, i) => this.showActor(this.wheelLook(i, w.x, w.y, w.angle)));
    }

    protected moveActors(): void {
        const truck: Vehicle | undefined = this.crossing?.truck;
        if (!truck) return;
        const pose = vehiclePose(truck);
        const lift = 4;
        const poses = [{ id: TRUCK_VIEW, x: pose.x + Math.sin(pose.angle) * lift, y: pose.y - Math.cos(pose.angle) * lift, angle: pose.angle }];
        truck.wheels.forEach((w, i) => poses.push({ id: WHEEL_VIEW + 1 + i, x: w.x, y: w.y, angle: w.angle }));
        this.field.commands.emit('moveBodies', poses);
    }
}
