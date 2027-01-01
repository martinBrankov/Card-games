import { ActionBar, CountingMat, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { CountingLogic } from './CountingLogic';
import type { CountingConfig } from './config';
import { KINDS } from './rules';

export interface CountingComponents extends PuzzleScreen {
    mat: CountingMat;
    stars: TextPlate;
    tools: ActionBar;
}

const TITLE = 'countingTitle';
const BACKGROUND = GameFactory.backgroundRole('counting');

/** Creates the „Броене“ screen in the gold skin: the mat with the number tiles, the stars won and a new-round button. The things are the pictures of Двойки, Балони and Форми. */
export class CountingFactory extends PuzzleFactory<CountingConfig, CountingComponents, CountingLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...KINDS.map((k) => k.role), KIDS_STAR, TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    /** The picture of a kind (asset alias) or null. */
    picture(kind: number): string | null {
        return this.optionalAsset(KINDS[kind].role);
    }

    createLogic(): CountingLogic {
        return new CountingLogic();
    }

    createComponents(): CountingComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const mat = this.create(CountingMat, { width: 360, bandHeight: 46, matHeight: 300, tilesHeight: 116 });
        const stars = starPlate((type, settings) => this.create(type as never, settings as never) as never, kit, this.optionalAsset(KIDS_STAR));
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, mat, stars, tools,
            plates: [stars],
            body: [mat, tools],
            all: [backdrop, title, menu, stars, mat, tools, banner],
        };
    }
}
