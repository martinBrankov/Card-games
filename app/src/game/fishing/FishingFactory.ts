import { ActionBar, FishingLake, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { FishingLogic } from './FishingLogic';
import type { FishingConfig } from './config';
import { BOTTOM, FIELD, KINDS, SURFACE, TIP } from './rules';

export interface FishingComponents extends PuzzleScreen {
    lake: FishingLake;
    time: TextPlate;
    score: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const SPECIES = ['fishingSprat', 'fishingPerch', 'fishingCarp', 'fishingPike', 'fishingCatfish'];
const TITLE = 'fishingTitle';
const BACKGROUND = GameFactory.backgroundRole('fishing');

/** Creates the „Риболов“ screen in the gold skin: the lake, the clock and the catch, the line and the tools. */
export class FishingFactory extends GameFactory<FishingConfig, FishingComponents, FishingLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'fishingLake', 'fishingFish', 'fishingFloat', 'fishingBoat', 'fishingBoot', ...SPECIES, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): FishingLogic {
        return new FishingLogic();
    }

    createComponents(): FishingComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const lake = this.create(FishingLake, {
            assets: {
                fishingLakeImage: this.optionalAsset('fishingLake'),
                fishingFishImage: this.optionalAsset('fishingFish'),
                fishingFloatImage: this.optionalAsset('fishingFloat'),
                fishingBoatImage: this.optionalAsset('fishingBoat'),
                fishingBootImage: this.optionalAsset('fishingBoot'),
                backgroundFishingImage: this.optionalAsset(BACKGROUND),
            },
            width: FIELD.width,
            height: FIELD.height,
            surface: SURFACE,
            bottom: BOTTOM,
            tip: TIP,
            kinds: KINDS.map((k, i) => ({ image: SPECIES[i] ? this.optionalAsset(SPECIES[i]) : null, size: k.size, colour: k.colour, boot: k.speed === 0 })),
        });
        const time = kit.plate('', 170);
        const score = kit.plate('', 170);
        const status = kit.line(t.cast, 376, 26).asHint(t.cast);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop(0.16);
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, lake, time, score, status, tools,
            plates: [time, score],
            message: status,
            body: [lake, tools],
            all: [backdrop, lake, title, menu, time, score, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
