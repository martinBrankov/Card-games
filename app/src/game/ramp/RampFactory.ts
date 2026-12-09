import { BuildFactory } from '../build-kit/BuildFactory';
import type { MaterialId } from '../build-kit/materials';
import type { RampConfig } from './config';

/** The pictures of „Рампа“ in the gold pack (`gold/games/ramp/…`; without them: drawn). */
export const RAMP_ART = {
    car: 'rampCar',
    /** The red canyon's own rock and dressing (else the building games'). */
    rock: 'rampRock',
    rockTop: 'rampRockTop',
    rockSide: 'rampRockSide',
    tuft1: 'rampTuft',
    bush1: 'rampShrub1',
    bush2: 'rampShrub2',
} as const;

/** Creates the „Рампа“ screen in the gold skin (the building games' screen) and its logic. */
export class RampFactory extends BuildFactory<RampConfig> {
    protected readonly id = 'ramp';
    protected readonly gameArt = RAMP_ART;
    readonly materialIds: MaterialId[] = ['road', 'wood', 'steel'];
}
