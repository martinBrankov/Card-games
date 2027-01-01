import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import type { AssetPackRequest } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleConfig, PuzzleScreen, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import { BuildLogic } from './BuildLogic';
import { BUILD_BLEED, BUILD_FIELD, BUILD_ZOOM } from './dressing';
import { MATERIAL_ORDER, type MaterialId } from './materials';

/** Texts every building game has (Bulgarian, in the game's config). */
export interface BuildTexts extends PuzzleTexts {
    level: string;
    /** „{cost} / {budget} лв“. */
    budget: string;
    materials: Record<MaterialId, string>;
    undo: string;
    clear: string;
    test: string;
    stop: string;
    edit: string;
    next: string;
    hint: string;
    overBudget: string;
    empty: string;
    won: string;
    /** „{stars}  ·  {cost} от {budget} лв“. */
    wonDetails: string;
    allDone: string;
    failed: string;
    failedDetails: string;
}

export interface BuildConfig extends PuzzleConfig {
    texts: BuildTexts;
}

export interface BuildComponents extends PuzzleScreen {
    field: PhysicsField;
    level: TextPlate;
    budget: TextPlate;
    /** Each material twice: `wood` (dark) and `wood*` (gold, the chosen one). */
    materials: ActionBar;
    hint: TextPlate;
    tools: ActionBar;
}

/**
 * The pictures every building game shares (`gold/games/build/…`; without them: drawn). The dressing (`rockTop` …
 * `mist`: a grassy lip and a ragged face on the rock, tufts, bushes, stones, mist at the bottom) softens where the
 * rock meets the landscape; without it, none. A game may have its own of any of them (`gameArt`, same key).
 */
export const BUILD_ART = {
    road: 'buildRoad',
    wood: 'buildWood',
    steel: 'buildSteel',
    cable: 'buildCable',
    joint: 'buildJoint',
    anchor: 'buildAnchor',
    rock: 'buildRock',
    water: 'buildWater',
    flag: 'buildFlag',
    truck: 'buildTruck',
    wheel: 'buildWheel',
    rockTop: 'buildRockTop',
    rockSide: 'buildRockSide',
    tuft1: 'buildTuft1',
    tuft2: 'buildTuft2',
    bush1: 'buildBush1',
    bush2: 'buildBush2',
    stone1: 'buildStone1',
    stone2: 'buildStone2',
    mist: 'buildMist',
} as const;

// the field's size lives with the pure dressing (the levels' broken cliffs use it too, in the logic simulations)
export { BUILD_FIELD };

/**
 * Makes the screen of a building game in the gold skin: the field (clear over the game's one full-screen
 * landscape: the level's rock, water and the design), level and budget plates, the materials (the chosen one gold), a hint line and the tools
 * (undo, clear, test / stop, edit, next). A game's factory names its own pictures (`gameArt`).
 */
export abstract class BuildFactory<C extends BuildConfig> extends GameFactory<C, BuildComponents, BuildLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    /** The game's own pictures (key → role). */
    protected abstract readonly gameArt: Record<string, string>;
    /** The game's id (its background role, title role). */
    protected abstract readonly id: string;
    /** Materials of this game, in button order. */
    abstract readonly materialIds: MaterialId[];
    private kitCache: PuzzleKit | null = null;

    /** The pack with the shared pictures and the game's own as optional roles (known only once the subclass is built). */
    override get assetPack(): AssetPackRequest {
        const optional = [...PUZZLE_WIDE_ROLES, ...Object.values(BUILD_ART), ...Object.values(this.gameArt), this.titleRole, GameFactory.backgroundRole(this.id)];
        return { pack: this.config.assetPack, roles: this.assetRoles, optional };
    }

    private get titleRole(): string {
        return GameFactory.backgroundRole(this.id).replace(/^background(.)/, (_, c: string) => c.toLowerCase()) + 'Title';
    }

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(GameFactory.backgroundRole(this.id)));
        return this.kitCache;
    }

    /** A shared picture (asset alias) or null. */
    art(key: keyof typeof BUILD_ART): string | null {
        return this.optionalAsset(BUILD_ART[key]);
    }

    /** One of the game's own pictures, or null. */
    own(key: string): string | null {
        const role = this.gameArt[key];
        return role ? this.optionalAsset(role) : null;
    }

    /** The game's own picture of a shared kind (its rock, its bushes), else the shared one, else null. */
    dress(key: keyof typeof BUILD_ART): string | null {
        return this.own(key) ?? this.art(key);
    }

    createLogic(): BuildLogic {
        return new BuildLogic();
    }

    createComponents(): BuildComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: BUILD_FIELD.width, height: BUILD_FIELD.height, surface: false, bleed: BUILD_BLEED, zoom: BUILD_ZOOM });
        const level = kit.plate('', 196);
        const budget = kit.plate('', 164);
        const order = MATERIAL_ORDER.filter((m) => this.materialIds.includes(m));
        const materials = kit.bar(
            order.flatMap((m) => [
                { id: m, label: t.materials[m] },
                { id: `${m}*`, label: t.materials[m], gold: true },
            ]),
            { maxWidth: 360, height: 40, fontSize: 14, gap: 6 },
        );
        const hint = kit.line(t.hint, 360, 22).asHint();
        const tools = kit.bar(
            [
                { id: 'UNDO', label: t.undo },
                { id: 'CLEAR', label: t.clear },
                { id: 'TEST', label: t.test, gold: true },
                { id: 'STOP', label: t.stop },
                { id: 'EDIT', label: t.edit },
                { id: 'NEXT', label: t.next, gold: true },
            ],
            { maxWidth: 360, fontSize: 15 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(this.titleRole));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, level, budget, materials, hint, tools,
            plates: [level, budget],
            replayButton: kit.replayButton(this.config.texts.menu.newGame),
            message: hint,
            body: [field, materials, tools],
            all: [backdrop, title, menu, level, budget, field, hint, materials, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
