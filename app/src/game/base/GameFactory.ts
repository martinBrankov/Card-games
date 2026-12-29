import { cardCode, type CardData } from '../../components';
import { cardFaceRole, packAsset, type AnyComponent, type AssetPackRequest, type ComponentClass, type GameHost, type LoadedPack } from './GameHost';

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
    /** Roles used when the pack has them (card faces…); without them the components draw their own. */
    protected readonly optionalAssetRoles: readonly string[] = [];

    /** Roles whose pixels the components read while they are built (`AssetPackRequest.eager`). */
    protected readonly eagerAssetRoles: readonly string[] = [];

    constructor(
        protected readonly host: GameHost,
        protected readonly config: Config,
    ) {}

    /** The pack to load before `createComponents()` (chosen in the game config). */
    get assetPack(): AssetPackRequest {
        return { pack: this.config.assetPack, roles: this.assetRoles, optional: this.optionalAssetRoles, eager: this.eagerAssetRoles };
    }

    /** Every component of the game, configured, not on the scene yet. */
    abstract createComponents(): Components;

    /** The game logic (state machine). */
    abstract createLogic(): Logic;

    /** What was loaded from the pack (known in `createComponents()`). */
    protected get pack(): LoadedPack | null {
        return this.host.loadedPack(this.config.assetPack);
    }

    /** Whether the pack is of the given skin and every one of `roles` was loaded from it. */
    protected hasSkin(skin: string, roles: readonly string[]): boolean {
        const pack = this.pack;
        return pack?.skin === skin && roles.every((role) => pack.roles.has(role));
    }

    /** Whether the loaded pack has this (optional) role. */
    protected hasRole(role: string): boolean {
        return this.pack?.roles.has(role) ?? false;
    }

    /** Asset name of an optional role, or null when the pack lacks it (the component then draws its own look). */
    protected optionalAsset(role: string): string | null {
        return this.hasRole(role) ? this.asset(role) : null;
    }

    /** Role of a gold-pack game's themed background (`gold/games/<game>/background@2x.webp`): „black-peter“ → „backgroundBlackPeter“. */
    static backgroundRole(game: string): string {
        return 'background' + game.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
    }

    /** Asset name of a role in the chosen pack, for component configs. */
    protected asset(role: string): string {
        return packAsset(this.config.assetPack, role);
    }

    /** Card code → asset name of its face, for `PlayingCardAssets.faces`. Faces the pack lacks are drawn. */
    protected cardFaces(deck: readonly CardData[]): Record<string, string> {
        return Object.fromEntries(deck.map((card) => [cardCode(card), this.asset(cardFaceRole(card))]));
    }

    /** Build one component through the host (dependency injection). */
    protected create<S, T extends AnyComponent>(type: ComponentClass<S, T>, settings?: S): T {
        return this.host.create(type, settings);
    }
}
