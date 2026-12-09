import { BuildFactory } from '../build-kit/BuildFactory';
import type { MaterialId } from '../build-kit/materials';
import type { QuakeConfig } from './config';

/** The pictures of „Земетресение“ in the gold pack (`gold/games/quake/…`; without them: drawn). */
export const QUAKE_ART = {
    tank: 'quakeTank',
    slab: 'quakeSlab',
    /** The building plot's own ground and dressing (else the building games'). */
    rock: 'quakeGround',
    rockTop: 'quakeGroundTop',
    tuft1: 'quakeWeeds',
    bush1: 'quakeRubble1',
    bush2: 'quakeRubble2',
    stone1: 'quakeCone',
    stone2: 'quakeBarrier',
} as const;

/** Creates the „Земетресение“ screen in the gold skin (the building games' screen) and its logic. */
export class QuakeFactory extends BuildFactory<QuakeConfig> {
    protected readonly id = 'quake';
    protected readonly gameArt = QUAKE_ART;
    readonly materialIds: MaterialId[] = ['wood', 'steel', 'cable'];
}
