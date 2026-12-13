import { ActionBar, Modal, RunnerTrack, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { RunnerLogic } from './RunnerLogic';
import type { RunnerConfig } from './config';
import { FIELD, FOX, GROUND } from './rules';

export interface RunnerComponents extends PuzzleScreen {
    track: RunnerTrack;
    metres: TextPlate;
    acorns: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

/** Pictures the track takes when the pack has them (ordered from GPT); without them it draws its own. */
const ART = {
    forest: 'runnerForest',
    fox: 'runnerFox',
    stump: 'runnerStump',
    logs: 'runnerLogs',
    rock: 'runnerRock',
    branch: 'runnerBranch',
} as const;
const TITLE = 'runnerTitle';
const BACKGROUND = GameFactory.backgroundRole('runner');

/** Creates the „Безкрайно бягане“ screen in the gold skin: the forest track, metres and acorns, the line and the tools. */
export class RunnerFactory extends GameFactory<RunnerConfig, RunnerComponents, RunnerLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND, ...Object.values(ART)];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): RunnerLogic {
        return new RunnerLogic();
    }

    createComponents(): RunnerComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const art = (name: keyof typeof ART) => this.optionalAsset(ART[name]);
        const track = this.create(RunnerTrack, {
            width: FIELD.width,
            height: FIELD.height,
            ground: GROUND,
            runnerX: FOX.x,
            runnerW: FOX.w,
            runnerH: FOX.h,
            duckH: FOX.duckH,
            sceneBackdrop: !!this.optionalAsset(BACKGROUND), assets: { runnerForestImage: art('forest'), runnerFoxImage: art('fox'), runnerStumpImage: art('stump'), runnerLogsImage: art('logs'), runnerRockImage: art('rock'), runnerBranchImage: art('branch') },
        });
        const metres = kit.plate('', 170);
        const acorns = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26);
        const tools = kit.bar([{ id: 'NEW', label: t.again, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, track, metres, acorns, status, tools,
            plates: [metres, acorns],
            body: [track, status, tools],
            all: [backdrop, title, menu, metres, acorns, track, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
