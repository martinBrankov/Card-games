import type { AnyComponent, ComponentClass, GameAsset, GameHost } from './GameHost';

/**
 * Creates the dependencies of one game: which assets to load, which components to build
 * (with their texts and asset names) and the game logic.
 * The game asks for the parts and wires them together; it never builds them itself.
 */
export abstract class GameFactory<Config, Components, Logic> {
    constructor(
        protected readonly host: GameHost,
        protected readonly config: Config,
    ) {}

    /** Files to load before `createComponents()`. Their aliases are used in the component configs. */
    abstract get assets(): readonly GameAsset[];

    /** Every component of the game, configured, not on the scene yet. */
    abstract createComponents(): Components;

    /** The game logic (state machine). */
    abstract createLogic(): Logic;

    /** Build one component through the host (dependency injection). */
    protected create<S, T extends AnyComponent>(type: ComponentClass<S, T>, settings?: S): T {
        return this.host.create(type, settings);
    }
}
