import { packAsset, type AnyComponent, type AssetPackRequest, type ComponentClass, type GameHost } from './GameHost';

/** Every game config names the asset pack it loads. */
export interface GameConfigWithAssets {
    assetPack: string;
}

/**
 * Creates the dependencies of one game: which assets to load, which components to build
 * (with their texts and asset names) and the game logic.
 * The game asks for the parts and wires them together; it never builds them itself.
 */
export abstract class GameFactory<Config extends GameConfigWithAssets, Components, Logic> {
    /** Roles this game takes from its asset pack, e.g. ['table', 'cardBack', 'opponent']. */
    protected abstract readonly assetRoles: readonly string[];

    constructor(
        protected readonly host: GameHost,
        protected readonly config: Config,
    ) {}

    /** The pack to load before `createComponents()` (chosen in the game config). */
    get assetPack(): AssetPackRequest {
        return { pack: this.config.assetPack, roles: this.assetRoles };
    }

    /** Every component of the game, configured, not on the scene yet. */
    abstract createComponents(): Components;

    /** The game logic (state machine). */
    abstract createLogic(): Logic;

    /** Asset name of a role in the chosen pack, for component configs. */
    protected asset(role: string): string {
        return packAsset(this.config.assetPack, role);
    }

    /** Build one component through the host (dependency injection). */
    protected create<S, T extends AnyComponent>(type: ComponentClass<S, T>, settings?: S): T {
        return this.host.create(type, settings);
    }
}
