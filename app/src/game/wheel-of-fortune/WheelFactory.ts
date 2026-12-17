import { ActionBar, Modal, SpinWheel, TextPlate, type WheelSector } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { picturePlate, pictureButton } from '../skins/pictureLooks';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { times } from '../casino-kit/bank';
import { WheelLogic } from './WheelLogic';
import type { WheelConfig } from './config';

export interface WheelComponents extends PuzzleScreen {
    wheel: SpinWheel;
    bank: TextPlate;
    win: TextPlate;
    result: TextPlate;
    bets: ActionBar;
    spins: ActionBar;
}

/** GPT pictures of „Колело на късмета“ in the gold pack (`gold/games/wheel-of-fortune/…`; without them: drawn). */
export const WHEEL_ART = {
    wheel: 'wheelOfFortuneWheel',
    hub: 'wheelOfFortuneHub',
    pointer: 'wheelOfFortunePointer',
    panel: 'wheelOfFortunePanel',
    spin: 'wheelOfFortuneSpin',
    glint: 'wheelOfFortuneGlint',
} as const;

const TITLE = 'wheelOfFortuneTitle';
const BACKGROUND = GameFactory.backgroundRole('wheel-of-fortune');
/** The wheel's diameter, px. */
export const WHEEL_SIZE = 300;
/** 9-slice edges of the panel and the button (texture points of the @2x pictures). */
const PANEL_SLICE: [number, number, number, number] = [40, 32, 40, 32];
const BUTTON_SLICE: [number, number, number, number] = [36, 30, 36, 30];

/** The colour of a sector by what it pays (×0 dark … ×10 gold). */
export function sectorLook(m: number): WheelSector {
    const label = `×${times(m)}`;
    if (m >= 10) return { label, color: 0xd4a020, textColor: 0x2b1a0a };
    if (m >= 5) return { label, color: 0xc8641a };
    if (m >= 3) return { label, color: 0x9a2030 };
    if (m >= 2) return { label, color: 0x6a2a8a };
    if (m >= 1.5) return { label, color: 0x245a8a };
    if (m > 0) return { label, color: 0x1f6b4a };
    return { label: '×0', color: 0x14201c, textColor: 0x9aa89e };
}

/** Creates the „Колело на късмета“ screen in the gold skin: the wheel, the result panel, the bets and the spin button. */
export class WheelFactory extends GameFactory<WheelConfig, WheelComponents, WheelLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(WHEEL_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    private art(key: keyof typeof WHEEL_ART): string | null {
        return this.optionalAsset(WHEEL_ART[key]);
    }

    createLogic(): WheelLogic {
        return new WheelLogic();
    }

    createComponents(): WheelComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const wheel = this.create(SpinWheel, {
            size: WHEEL_SIZE,
            band: { inner: 0.2, outer: 0.88 },
            labelRadius: 0.62,
            labelSize: 15,
            labelTurn: 'radial',
            pointer: true,
            assets: { wheel: this.art('wheel'), hub: this.art('hub'), hubSize: 0.3, pointer: this.art('pointer'), glint: this.art('glint') },
        });
        const panel = this.art('panel');
        const result = this.create(TextPlate, { width: 300, height: 46, texts: { text: t.ready }, color: kit.gold.cream, fontScale: 0.42, assets: { background: panel ? picturePlate(panel, PANEL_SLICE) : kit.gold.namePlate(), icon: null } }).asHint(t.ready);
        const bank = kit.plate('', 170);
        const win = kit.plate('', 170);
        const bets = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.bet} 0` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 42, fontSize: 16 },
        );
        const spinPicture = this.art('spin');
        const spins = this.create(ActionBar, {
            maxWidth: 300,
            buttonHeight: 54,
            gap: 8,
            font: 'serif',
            fontSize: 19,
            actions: [
                { id: 'SPIN', label: t.spin, assets: spinPicture ? pictureButton(spinPicture, BUTTON_SLICE, kit.gold.darkBrown, kit.gold.cream) : kit.gold.button('gold') },
                { id: 'REFILL', label: t.refill, assets: kit.gold.button('gold') },
            ],
        });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, wheel, bank, win, result, bets, spins,
            plates: [bank, win],
            body: [wheel, result, bets, spins],
            all: [backdrop, title, menu, bank, win, wheel, result, bets, spins, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
