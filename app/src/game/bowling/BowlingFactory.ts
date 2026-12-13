import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BowlingLogic } from './BowlingLogic';
import type { BowlingConfig } from './config';
import { FIELD } from './lane';

export interface BowlingComponents extends PuzzleScreen {
    field: PhysicsField;
    frame: TextPlate;
    score: TextPlate;
    sheet: TextPlate;
    tools: ActionBar;
}

const ART = {
    lane: 'bowlingLane',
    pin: 'bowlingPin',
    ball: 'bowlingBall',
    hall: 'bowlingHall',
} as const;
const TITLE = 'bowlingTitle';
const BACKGROUND = GameFactory.backgroundRole('bowling');

/** Creates the „Боулинг“ screen in the gold skin: the lane, the frame and score, the score sheet line and the tools. */
export class BowlingFactory extends GameFactory<BowlingConfig, BowlingComponents, BowlingLogic> {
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

    createLogic(): BowlingLogic {
        return new BowlingLogic();
    }

    createComponents(): BowlingComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: FIELD.width, height: FIELD.height, radius: 12, assets: { background: this.picture('hall'), color: 0x1f1a24, edge: 0xc9a24b } });
        const frame = kit.plate('', 170);
        const score = kit.plate('', 170);
        const sheet = kit.line('', 376, 26);
        const tools = kit.bar(
            [
                { id: 'CURVE', label: t.curves[0] },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 300, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, frame, score, sheet, tools,
            plates: [frame, score],
            body: [field, sheet, tools],
            all: [backdrop, title, menu, frame, score, field, sheet, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
