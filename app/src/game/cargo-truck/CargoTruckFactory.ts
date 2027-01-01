import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { BUILD_ART } from '../build-kit/BuildFactory';
import { BUILD_BLEED } from '../build-kit/dressing';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { CargoTruckLogic } from './CargoTruckLogic';
import type { CargoTruckConfig } from './config';

export interface CargoTruckComponents extends PuzzleScreen {
    field: PhysicsField;
    level: TextPlate;
    crates: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

/** The pictures of „Камион с товар“ in the gold pack (`gold/games/cargo-truck/…`); the truck, its wheels, the planks and the flag are the building games' (`gold/games/build/…`). */
export const CARGO_TRUCK_ART = {
    ground: 'cargoTruckGround',
    crate: 'cargoTruckCrate',
    /** The dressing of the road (without it, none): its grassy verge, trees and a fence behind it, bushes and flowers, reeds at the water. */
    groundTop: 'cargoTruckGroundTop',
    tree1: 'cargoTruckTree1',
    tree2: 'cargoTruckTree2',
    fence: 'cargoTruckFence',
    bush: 'cargoTruckBush',
    flowers: 'cargoTruckFlowers',
    reeds: 'cargoTruckReeds',
} as const;

const TITLE = 'cargoTruckTitle';
const BACKGROUND = GameFactory.backgroundRole('cargo-truck');
/** The field (the window onto the road), px. */
export const CARGO_FIELD = { width: 360, height: 420 };

/** Creates the „Камион с товар“ screen in the gold skin: the road (a physics field the camera moves over), road and crates plates, the hint, retry / next. */
export class CargoTruckFactory extends GameFactory<CargoTruckConfig, CargoTruckComponents, CargoTruckLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(CARGO_TRUCK_ART), BUILD_ART.truck, BUILD_ART.wheel, BUILD_ART.wood, BUILD_ART.flag, BUILD_ART.water, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    art(key: keyof typeof CARGO_TRUCK_ART): string | null {
        return this.optionalAsset(CARGO_TRUCK_ART[key]);
    }

    /** A picture shared with the building games. */
    shared(key: 'truck' | 'wheel' | 'wood' | 'flag' | 'water'): string | null {
        return this.optionalAsset(BUILD_ART[key]);
    }

    createLogic(): CargoTruckLogic {
        return new CargoTruckLogic();
    }

    createComponents(): CargoTruckComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: CARGO_FIELD.width, height: CARGO_FIELD.height, surface: false, bleed: BUILD_BLEED });
        const level = kit.plate('', 196);
        const crates = kit.plate('', 164);
        const hint = kit.line(t.hint, 360, 22).asHint();
        const tools = kit.bar([{ id: 'RETRY', label: t.retry }, { id: 'NEXT', label: t.next, gold: true }], { maxWidth: 300, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, level, crates, hint, tools,
            plates: [level, crates],
            message: hint,
            body: [field, tools],
            all: [backdrop, title, menu, level, crates, field, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
