import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BasketballLogic } from './BasketballLogic';
import type { BasketballConfig } from './config';
import { FIELD } from './court';

export interface BasketballComponents extends PuzzleScreen {
    field: PhysicsField;
    score: TextPlate;
    time: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const ART = {
    ball: 'basketballBall',
    court: 'basketballCourt',
    parquet: 'basketballParquet',
} as const;
const TITLE = 'basketballTitle';
const BACKGROUND = GameFactory.backgroundRole('basketball');

/** Creates the „Баскетбол“ screen in the gold skin: the court from the side, the score and clock, the line and the tools. */
export class BasketballFactory extends GameFactory<BasketballConfig, BasketballComponents, BasketballLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND, ...Object.values(ART)];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    picture(name: keyof typeof ART): string | null {
        return this.optionalAsset(ART[name]);
    }

    createLogic(): BasketballLogic {
        return new BasketballLogic();
    }

    createComponents(): BasketballComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: FIELD.width, height: FIELD.height, radius: 12, assets: { background: this.picture('court'), color: 0x1b2433, edge: 0xc9a24b } });
        const score = kit.plate('', 170);
        const time = kit.plate('', 170);
        const status = kit.line(t.aim, 376, 26);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, score, time, status, tools,
            plates: [score, time],
            body: [field, status, tools],
            all: [backdrop, title, menu, score, time, field, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
