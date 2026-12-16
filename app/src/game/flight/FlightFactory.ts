import { ActionBar, FlightSky, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { FlightLogic } from './FlightLogic';
import { MAX_PLANES, RATE } from './rules';
import type { FlightConfig } from './config';

export interface FlightComponents extends PuzzleScreen {
    sky: FlightSky;
    summary: TextPlate;
    bank: TextPlate;
    win: TextPlate;
    bets: ActionBar;
    autos: ActionBar;
    planes: ActionBar[];
    replay: ActionBar;
}

/** GPT pictures of „Полет“ in the gold pack (`gold/games/flight/…`; without them: drawn). */
export const FLIGHT_ART = {
    chips: 'flightChips',
    player: 'flightPlayer',
    blue: 'flightRivalBlue',
    ivory: 'flightRivalIvory',
    contrail: 'flightContrail',
    cloud: 'flightCloud',
    panel: 'flightPanel',
} as const;

const TITLE = 'flightTitle';
const BACKGROUND = GameFactory.backgroundRole('flight');

/** Creates the „Полет“ screen in the gold skin: the sky, the bet, auto cash-out and three plane controls. */
export class FlightFactory extends GameFactory<FlightConfig, FlightComponents, FlightLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, FLIGHT_ART.chips, FLIGHT_ART.player, FLIGHT_ART.cloud, FLIGHT_ART.contrail, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    private art(key: keyof typeof FLIGHT_ART): string | null {
        return this.optionalAsset(FLIGHT_ART[key]);
    }

    createLogic(): FlightLogic {
        return new FlightLogic();
    }

    createComponents(): FlightComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const sky = this.create(FlightSky, {
            width: 400,
            height: 580,
            rate: RATE,
            planeWidth: 112,
            transparent: true,
            assets: { cloud: this.art('cloud'), contrail: this.art('contrail'), planes: [this.art('player')] },
        });
        const summary = this.create(TextPlate, { width: 354, height: 54, assets: { background: kit.gold.plate(), icon: null } });
        const transparent = { fill: 0, fillAlpha: 0 };
        const metric = { width: 177, height: 54, padding: 18, fontScale: 0.37 };
        const bank = this.create(TextPlate, { ...metric, heading: t.bank, divider: true, assets: { icon: this.art('chips'), background: transparent } });
        const win = this.create(TextPlate, { ...metric, heading: t.win, assets: { background: transparent, icon: null } });
        const stepper = (id: string, value: string) => this.create(ActionBar, {
            maxWidth: 188, buttonHeight: 52, gap: 0, fontSize: 20, surface: kit.gold.plate(),
            actions: [
                { id: id + '_DOWN', label: '−' },
                { id, heading: value, label: '', share: 2.45 },
                { id: id + '_UP', label: '+' },
            ],
        });
        const bets = stepper('BET', t.bet);
        const autos = stepper('AUTO', t.autoHeading);
        const planes = Array.from({ length: MAX_PLANES }, () => kit.bar(
            [
                { id: 'PLACE', label: t.place, gold: true },
                { id: 'CASH', label: t.cash, gold: true },
                { id: 'CANCEL', label: t.cancel },
                { id: 'WAIT', label: t.wait },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 188, height: 60, fontSize: 16 },
        ));
        const replay = kit.bar([{ id: 'NEXT', label: t.menu.newGame, gold: true }], { maxWidth: 188, height: 46 });
        replay.visible = false;
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, sky, summary, bank, win, bets, autos, planes, replay,
            plates: [bank, win],
            body: [sky, bets, autos, ...planes],
            all: [backdrop, sky, title, menu, summary, bank, win, bets, autos, ...planes, replay, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
