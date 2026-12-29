import type { Observable } from 'rxjs';
import type { GameTable } from './GameTable';
import type { GameNetwork, GameNetworkOptions } from './GameNetwork';
import type { GamePage, GameStorage } from './GameStorage';
import { cardCode, type CardData, type Component } from '../../components';

/** Any component. The game puts only components on the scene, never elements. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyComponent = Component<any, any, any>;

/** A component class (`new (settings, context)`); the context is injected by the host. */
export type ComponentClass<S, T extends AnyComponent> = new (settings?: S, context?: never) => T;

/**
 * Assets live apart from the games, in packs (`public/asset-packs/<pack>/pack.json`).
 * A pack maps roles (table, cardBack, opponent…) to files; a game asks for a pack and the roles it uses.
 */
export interface AssetPackRequest {
    pack: string;
    /** Roles the pack must have. */
    roles: readonly string[];
    /** Roles loaded only when the pack has them (e.g. card faces: without them the cards are drawn). */
    optional?: readonly string[];
    /** Roles whose pixels a component reads while it is built (a 3D texture, an atlas): loaded before the game is built, never later. */
    eager?: readonly string[];
}

/** What was loaded from a pack. */
export interface LoadedPack {
    pack: string;
    /** The look the pack's pictures belong to (e.g. 'gold'), or null. */
    skin: string | null;
    /** Roles that were loaded (asked ones + the optional ones the pack has). */
    roles: ReadonlySet<string>;
}

/** The name a pack's file is loaded under, used in component configs: '<pack>/<role>'. */
export function packAsset(pack: string, role: string): string {
    return `${pack}/${role}`;
}

/** The role of one card face in a pack: card7C, card10H, cardAS… */
export function cardFaceRole(card: CardData): string {
    return `card${cardCode(card)}`;
}

export interface SceneSize {
    /** Extra space above the playable area available for scenery. */
    topInset?: number;
    /** Gap between the visible rightmost top control and the scene edge. */
    controlRightInset?: number;
    width: number;
    height: number;
}

/** The part of the screen a game draws on. */
export interface GameScene {
    add(...components: AnyComponent[]): void;
    remove(...components: AnyComponent[]): void;
    /** The current size on subscribe, then every change. */
    readonly size$: Observable<SceneSize>;
}

/**
 * Everything a game needs from the app. The game package defines it and core implements it,
 * so the game never imports core (dependency inversion).
 */
export interface GameHost {
    /** Catalog instructions for games without their own rules screen. */
    readonly rulesText?: string;
    /** A local simulation can wait while the host's menu is open. */
    readonly menuOpen?: boolean;
    /** The next scene is still loading: nothing may move (`Game.sceneFrames`). */
    readonly sceneHeld?: boolean;
    /**
     * The next level begins by itself, without a button (those the page knows by their ids): a natural break,
     * where the page may show an ad. `sceneHeld` is true while it does.
     */
    levelBreak?(): void;
    /** Resolves when the pictures of the built scene have arrived; the game's logic starts after it. */
    firstScene?(): Promise<void>;
    /**
     * The page has its own menu button (play.html's header): a game with a menu hides its MENU button and opens
     * its menu on the `menu` command instead (`Game.useMenu`).
     */
    readonly pageMenu?: boolean;
    /** Build a component with its dependencies injected (theme, assets, overlay…). */
    create<S, T extends AnyComponent>(type: ComponentClass<S, T>, settings?: S): T;
    /**
     * Load the asked roles of an asset pack (as `packAsset(pack, role)`); resolves when a game can be built with them:
     * every texture has its size. On a play page the pictures themselves come by priority (first the visible ones).
     * Components created afterwards use the pack's theme (colors, fonts), if it has one.
     */
    loadPack(request: AssetPackRequest): Promise<LoadedPack>;
    /** What was loaded from a pack, or null before `loadPack`. */
    loadedPack(pack: string): LoadedPack | null;
    /**
     * The address of a pack's folder (ends with `/`): for files a component reads itself – 3D models –
     * which are not pictures `loadPack` loads. Games pass it in a component's config; components never build it.
     */
    packUrl(pack: string): string;
    readonly scene: GameScene;
    /** The UI material the page chose; a game may lay its parts out for it (the parts draw it themselves). */
    readonly look: { readonly glass: boolean; readonly table: boolean; /** The Emerald table's geometry (table and glass). */ readonly tableLayout: boolean };
    /** Data kept on this device (best scores, banks, progress); never throws. */
    readonly storage: GameStorage;
    /** The page: address parameters, whether it is hidden, key presses. */
    readonly page: GamePage;
    /**
     * A connection to a game server (online games). Core gives a real WebSocket for `url`, or runs
     * `localServer` inside the page. Closed with the game. Hosts without a network leave it out.
     */
    network?(options: GameNetworkOptions): GameNetwork;
    /**
     * A table of the server with other people, when the page asks for one: resolves when everybody has a seat.
     * null: the player plays against the computer.
     */
    joinTable?(): Promise<GameTable | null>;
}
