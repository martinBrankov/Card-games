/**
 * The test of „Рампа“ (pure): a car drives down the hill and over whatever was built; it has made it when
 * its rear passes the flag with its wheels on the ground; it failed when it falls, lands on its roof, or
 * stands still too long.
 */
import { addVehicle, drive, steer, tilt, vehiclePose, type Truss, type Vehicle, type VehicleSpec } from '../truss';
import { ROAD, START, type RampLevel } from './levels';

export const CAR: VehicleSpec = { length: 36, height: 12, wheelRadius: 6, axles: [5, 31], drop: 1, mass: 3, wheelMass: 0.4, spring: 0.002, grip: 0.7 };
/** px/s along the ground. */
export const SPEED = 220;
const FALLEN = 90;
const STUCK_S = 2.5;
const LIMIT_S = 12;

export type JumpResult = 'landed' | 'fell' | 'tipped' | 'stuck' | null;

/** How quickly the driver steadies the car in the air (share of its turning per second), and levels it (rad/s per rad). */
const STEADY = 6;
const LEVEL = 2.5;

/** The car on the hill top, driving; in the air the driver keeps it steady and turns it towards level. */
export function addCar(truss: Truss): Vehicle {
    const car = addVehicle(truss, CAR, START.x, START.y, 1);
    drive(car, SPEED);
    truss.beforeSubstep = (h) => {
        if (car.wheels.some((w) => w.touching)) return;
        const angle = vehiclePose(car).angle;
        steer(car, -LEVEL * Math.atan2(Math.sin(angle), Math.cos(angle)), Math.min(1, STEADY * h));
    };
    return car;
}

/** Watches one car's run. */
export class Jump {
    private best = -Infinity;
    private still = 0;
    private upside = 0;

    constructor(
        readonly car: Vehicle,
        private readonly level: RampLevel,
    ) {}

    update(dt: number, time: number): JumpResult {
        const pose = vehiclePose(this.car);
        const rear = Math.min(...this.car.body.map((n) => n.x));
        const onGround = this.car.wheels.some((w) => w.touching);
        // over the line it brakes (and stops before the wall); it has made it when it is on its wheels there
        if (rear > this.level.finish) {
            drive(this.car, 0);
            if (onGround && tilt(this.car) < 1.2) return 'landed';
        }
        if (pose.y > ROAD + FALLEN || (this.level.water !== null && pose.y > this.level.water)) return 'fell';
        this.upside = tilt(this.car) > 1.6 ? this.upside + dt : 0;
        if (this.upside > 0.8) return 'tipped';
        if (pose.x > this.best + 1) {
            this.best = pose.x;
            this.still = 0;
        } else this.still += dt;
        if (this.still > STUCK_S || time > LIMIT_S) return 'stuck';
        return null;
    }
}
