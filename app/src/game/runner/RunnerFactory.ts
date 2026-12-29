import { ActionBar, Modal, RunnerTrack } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { RunnerLogic } from './RunnerLogic';
import type { RunnerConfig } from './config';
import { FIELD, FOX, GROUND } from './rules';

export interface RunnerComponents extends PuzzleScreen {
    track: RunnerTrack;
    again: ActionBar;
    tools: ActionBar;
}

/** Pictures the track takes when the pack has them (ordered from GPT); without them it draws its own. */
const ART = {
    valley: 'runnerValley',
    trail: 'runnerTrail',
    maple: 'runnerMaple',
    pines: 'runnerPines',
    ferns: 'runnerFerns',
    berries: 'runnerBerries',
    walk1: 'runnerWalk1',
    walk2: 'runnerWalk2',
    walk3: 'runnerWalk3',
    walk4: 'runnerWalk4',
    run1: 'runnerRun1',
    run2: 'runnerRun2',
    run3: 'runnerRun3',
    run4: 'runnerRun4',
    launch: 'runnerLaunch',
    float: 'runnerFloat',
    dive: 'runnerDive',
    crouch: 'runnerCrouch',
    fox: 'runnerFox',
    stump: 'runnerStump',
    logs: 'runnerLogs',
    rock: 'runnerRock',
    branch: 'runnerBranch',
    verge: 'runnerVerge',
    hud: 'runnerAutumnHud',
    coin: 'rabbitCoin',
    heart: 'rabbitHeart',
} as const;
const HARE = Array.from({ length: 14 }, (_, i) => 'runnerHare' + i);
const TITLE = 'runnerTitle';

/** Creates the „Безкрайно бягане“ screen in the gold skin: the forest track, metres and coins, and the controls. */
export class RunnerFactory extends GameFactory<RunnerConfig, RunnerComponents, RunnerLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, ...HARE, ...Object.values(ART)];
    /** The run starts with the page and its pictures change every few frames: it never stops for one. */
    protected readonly eagerAssetRoles = [...HARE, ...Object.values(ART)];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles));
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
            assets: {
                hud: art('hud'),
                hare: HARE.map(role => this.optionalAsset(role)),
                verge: art('verge'), runnerCoinImage: art('coin'), heartImage: art('heart'),
                valley: art('valley'), trail: art('trail'),
                maple: art('maple'), pines: art('pines'), ferns: art('ferns'), berries: art('berries'),
                walk: [art('walk1'), art('walk2'), art('walk3'), art('walk4')],
                run: [art('run1'), art('run2'), art('run3'), art('run4')],
                launch: art('launch'), float: art('float'), dive: art('dive'), crouch: art('crouch'),
                runnerFoxImage: art('fox'), runnerStumpImage: art('stump'), runnerLogsImage: art('logs'), runnerRockImage: art('rock'), runnerBranchImage: art('branch'),
            },
        });
        const again = kit.bar([{ id: 'NEW', label: t.again, gold: true }], { maxWidth: 188, height: 46, fontSize: 17 });
        again.visible = false;
        const padSize = 80;
        const tools = this.create(ActionBar, {
            maxWidth: 354, buttonHeight: padSize, gap: 354 - 2 * padSize, fontSize: 19, visible: ['DUCK', 'JUMP'],
            actions: [
                { id: 'DUCK', label: t.duck, onDown: true, directionPad: 'down' },
                { id: 'JUMP', label: t.jump, onDown: true, directionPad: 'up' },
            ],
        });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, track, again, tools,
            plates: [],
            body: [track, tools],
            all: [backdrop, track, title, menu, tools, again, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
