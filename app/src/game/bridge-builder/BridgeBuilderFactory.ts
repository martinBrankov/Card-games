import { BuildFactory } from '../build-kit/BuildFactory';
import type { MaterialId } from '../build-kit/materials';
import type { BridgeBuilderConfig } from './config';

/** The pictures of „Мостостроител“ in the gold pack (`gold/games/bridge-builder/…`; without them: drawn). */
export const BRIDGE_BUILDER_ART = {
    scene: 'bridgeBuilderScene',
} as const;

/** Creates the „Мостостроител“ screen in the gold skin (the building games' screen) and its logic. */
export class BridgeBuilderFactory extends BuildFactory<BridgeBuilderConfig> {
    protected readonly id = 'bridge-builder';
    protected readonly gameArt = BRIDGE_BUILDER_ART;
    readonly materialIds: MaterialId[] = ['road', 'wood', 'steel', 'cable'];
}
