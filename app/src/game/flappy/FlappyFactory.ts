import { ActionBar, FlyerField, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { FlappyLogic } from './FlappyLogic';
import type { FlappyConfig } from './config';
import { BIRD, COLUMN, FIELD, GROUND } from './rules';

export interface FlappyComponents extends PuzzleScreen {
    sky: FlyerField;
    score: TextPlate;
    best: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'flappyTitle';
const BACKGROUND = GameFactory.backgroundRole('flappy');

/** Creates the „Летящо птиче“ screen in the gold skin: the sky with the columns, the score and best, the line and the tools. */
export class FlappyFactory extends GameFactory<FlappyConfig, FlappyComponents, FlappyLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'flappySky', 'flappyColumn', 'flappyBird', 'flappyCoin', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): FlappyLogic {
        return new FlappyLogic();
    }

    createComponents(): FlappyComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const sky = this.create(FlyerField, { sceneBackdrop: !!this.optionalAsset(BACKGROUND), assets: { flappySkyImage: this.optionalAsset('flappySky'), flappyColumnImage: this.optionalAsset('flappyColumn'), flappyBirdImage: this.optionalAsset('flappyBird'), flappyCoinImage: this.optionalAsset('flappyCoin') }, width: FIELD.width, height: FIELD.height, ground: GROUND, birdX: BIRD.x, birdR: BIRD.r, columnWidth: COLUMN.width });
        const score = kit.plate('', 170);
        const best = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar([{ id: 'NEW', label: t.again, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, sky, score, best, status, tools,
            plates: [score, best],
            message: status,
            body: [sky, tools],
            all: [backdrop, title, menu, score, best, sky, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
