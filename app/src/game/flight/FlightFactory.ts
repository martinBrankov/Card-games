import { ActionBar, FlightSky, Modal, RosterPanel, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { FlightLogic } from './FlightLogic';
import { MAX_PLANES, RATE } from './rules';
import type { FlightConfig } from './config';

export interface FlightComponents extends PuzzleScreen {
    sky: FlightSky;
    roster: RosterPanel;
    bank: TextPlate;
    win: TextPlate;
    bets: ActionBar;
    autos: ActionBar;
    planes: ActionBar[];
}

/** GPT pictures of „Полет“ in the gold pack (`gold/games/flight/…`; without them: drawn). */
export const FLIGHT_ART = {
    player: 'flightPlayer',
    blue: 'flightRivalBlue',
    ivory: 'flightRivalIvory',
    contrail: 'flightContrail',
    cloud: 'flightCloud',
    panel: 'flightPanel',
} as const;

const TITLE = 'flightTitle';
const BACKGROUND = GameFactory.backgroundRole('flight');

/** Creates the „Полет“ screen in the gold skin: the sky, who is in the room, the bet, the auto cash-out and the main button. */
export class FlightFactory extends GameFactory<FlightConfig, FlightComponents, FlightLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(FLIGHT_ART), TITLE, BACKGROUND];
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
            width: 380,
            height: 270,
            rate: RATE,
            planeWidth: 72,
            assets: { sky: this.optionalAsset(BACKGROUND), cloud: this.art('cloud'), contrail: this.art('contrail'), planes: [this.art('player'), this.art('blue'), this.art('ivory')] },
        });
        // the panel picture: 900 × 448 px (450 × 224 points), corners of 48 × 36 points
        const roster = this.create(RosterPanel, {
            width: 380,
            rows: 2,
            rowHeight: 20,
            fontSize: 13,
            texts: { title: t.roster, empty: t.rosterEmpty },
            columns: [
                { share: 0.4, align: 'left' },
                { share: 0.22, align: 'right' },
                { share: 0.38, align: 'right' },
            ],
            assets: { panel: this.art('panel'), slice: [48, 36, 48, 36], scale: 0.5, padding: [20, 8] },
        });
        const bank = kit.plate('', 170);
        const win = kit.plate('', 170);
        const bets = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.bet} 0` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 38, fontSize: 15 },
        );
        const autos = kit.bar(
            [
                { id: 'AUTO_DOWN', label: '−' },
                { id: 'AUTO', label: t.autoOff },
                { id: 'AUTO_UP', label: '+' },
            ],
            { maxWidth: 300, height: 38, fontSize: 15 },
        );
        const planes = Array.from({ length: MAX_PLANES }, (_, slot) => kit.bar(
            [
                { id: 'PLACE', label: t.place, gold: slot < 4 },
                { id: 'CASH', label: t.cash, gold: true },
                { id: 'WAIT', label: t.wait },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 360, height: 40, fontSize: 16 },
        ));
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, sky, roster, bank, win, bets, autos, planes,
            plates: [bank, win],
            body: [sky, bets, autos, ...planes, roster],
            all: [backdrop, title, menu, bank, win, sky, bets, autos, ...planes, roster, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
