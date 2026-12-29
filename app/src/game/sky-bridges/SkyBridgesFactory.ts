import { VoxelView } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { PALETTE, type SkyBridgesConfig } from './config';
import { SkyBridgesLogic } from './SkyBridgesLogic';

/** The pack's atlas of block tiles (4 × 4, see `config.TILES`). Without it the blocks are flat colours. */
export const ATLAS_ROLE = 'skyBridgesBlocks';

/** Builds the 3D view of blocks with the game's texts and look, and the logic. */
export class SkyBridgesFactory extends GameFactory<SkyBridgesConfig, VoxelView, SkyBridgesLogic> {
    protected readonly assetRoles = [];
    protected readonly optionalAssetRoles = [ATLAS_ROLE];
    protected readonly eagerAssetRoles = [ATLAS_ROLE];

    createComponents(): VoxelView {
        const { dig, place, unavailable } = this.config.texts;
        return this.create(VoxelView, {
            texts: { dig, place, unavailable },
            assets: { atlas: this.optionalAsset(ATLAS_ROLE) },
            palette: PALETTE,
        });
    }

    createLogic(): SkyBridgesLogic {
        return new SkyBridgesLogic();
    }
}
