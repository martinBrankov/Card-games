import { ActionBar, FishingLake, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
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
export class FishingFactory extends PuzzleFactory<FishingConfig, FishingComponents, FishingLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'fishingLake', 'fishingFish', 'fishingFloat', 'fishingBoat', 'fishingBoot', ...SPECIES, TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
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
}
