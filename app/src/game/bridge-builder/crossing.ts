/**
 * The test of „Мостостроител“ (pure): a truck drives from the left rock over the bridge to the flag on the
 * right. It has crossed when its rear passes the flag; it failed when it falls (into the water or the
 * gorge), turns over, or stands still too long.
 */
import { addVehicle, drive, tilt, vehiclePose, type Truss, type Vehicle, type VehicleSpec } from '../truss';
import { FINISH, ROAD, START_X, type BridgeLevel } from './levels';

export const TRUCK: VehicleSpec = { length: 50, height: 18, wheelRadius: 8, axles: [7, 43], drop: 1, mass: 12, wheelMass: 1, spring: 0.0004 };
/** px/s along the road. */
export const SPEED = 60;
/** Fell when its body is this far below the road, px. */
const FALLEN = 70;
/** No progress for this long = stuck, s. */
const STUCK_S = 3;
/** Every test ends by this time, s. */
const LIMIT_S = 20;

export type CrossingResult = 'crossed' | 'fell' | 'tipped' | 'stuck' | null;

/** The truck at the start, driving (its load makes it heavier). */
export function addTruck(truss: Truss, level: BridgeLevel): Vehicle {
    const truck = addVehicle(truss, { ...TRUCK, mass: TRUCK.mass * level.load }, START_X, ROAD, 1);
    drive(truck, SPEED);
    return truck;
}

/** Watches one truck's crossing. */
export class Crossing {
    private best = -Infinity;
    private still = 0;

    constructor(
        readonly truck: Vehicle,
        private readonly level: BridgeLevel,
    ) {}

    /** After a frame of `dt` s at test time `time`: how it ended, or null while it goes on. */
    update(dt: number, time: number): CrossingResult {
        const pose = vehiclePose(this.truck);
        const rear = Math.min(...this.truck.body.map((n) => n.x));
        if (rear > this.level.right + FINISH) {
            drive(this.truck, 0);
            return 'crossed';
        }
        if (pose.y > ROAD + FALLEN || (this.level.water !== null && pose.y > this.level.water)) return 'fell';
        if (tilt(this.truck) > 1.4) return 'tipped';
        if (pose.x > this.best + 1) {
            this.best = pose.x;
            this.still = 0;
        } else this.still += dt;
        if (this.still > STUCK_S || time > LIMIT_S) return 'stuck';
        return null;
    }
}
