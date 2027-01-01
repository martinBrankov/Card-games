import { ActionBar, ArcheryRange, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, fillHeight, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ArcheryLogic } from './ArcheryLogic';
import type { ArcheryConfig } from './config';
import { FACE_RADIUS, LEVELS } from './rules';

export interface ArcheryComponents extends PuzzleScreen {
    range: ArcheryRange;
    end: TextPlate;
    score: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'archeryTitle';
const BACKGROUND = GameFactory.backgroundRole('archery');
/** The range: its own size, and how tall it may grow on a tall phone (more room under the face to hold and aim). */
const RANGE = { width: 360, height: 440, most: 620 };

/** Creates the „Стрелба с лък“ screen in the gold skin: the range, the end and score, the line and the tools. */
export class ArcheryFactory extends GameFactory<ArcheryConfig, ArcheryComponents, ArcheryLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'archeryMeadow', 'archeryStand', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset('archeryMeadow') ?? this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): ArcheryLogic {
        return new ArcheryLogic();
    }

    createComponents(): ArcheryComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const lv = LEVELS[this.config.level] ?? LEVELS.easy;
        const range = this.create(ArcheryRange, { transparent: true, width: RANGE.width, height: RANGE.height, assets: { standImage: this.optionalAsset('archeryStand') }, faceRadius: FACE_RADIUS, scale: lv.scale, texts: { wind: t.wind, calm: t.calm } });
        const end = kit.plate('', 170);
        const score = kit.plate('', 170);
        const status = kit.line(t.aim, 376, 26).asHint(t.aim);
        const tools = kit.bar(
            [
                { id: 'NEXT', label: t.next },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 300, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, range, end, score, status, tools,
            plates: [end, score],
            maximizeBoard: true,
            message: status,
            body: [range, tools],
            fitBoard: (aspect) => range.commands.emit('setHeight', aspect === null ? RANGE.height : fillHeight(aspect, RANGE.width, RANGE.height, RANGE.most)),
            all: [backdrop, title, menu, end, score, range, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
