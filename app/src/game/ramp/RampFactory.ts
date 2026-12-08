import { BuildFactory } from '../build-kit/BuildFactory';
import type { MaterialId } from '../build-kit/materials';
import type { RampConfig } from './config';

/** The pictures of „Рампа“ in the gold pack (`gold/games/ramp/…`; without them: drawn). */
export const RAMP_ART = {
    scene: 'rampScene',
    car: 'rampCar',
} as const;

/** Creates the „Рампа“ screen in the gold skin (the building games' screen) and its logic. */
export class RampFactory extends BuildFactory<RampConfig> {
    protected readonly id = 'ramp';
    protected readonly gameArt = RAMP_ART;
    readonly materialIds: MaterialId[] = ['road', 'wood', 'steel'];
}
