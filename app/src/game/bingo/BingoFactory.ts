import { ActionBar, BallTray, Modal, NumberBoard, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BingoLogic } from './BingoLogic';
import { LETTERS } from './rules';
import type { BingoConfig } from './config';

export interface BingoComponents extends PuzzleScreen {
    /** Two cards each, side by side: the first two cards on top, the next two below. */
    boards: [NumberBoard, NumberBoard];
    balls: BallTray;
    bank: TextPlate;
    win: TextPlate;
    result: TextPlate;
    bets: ActionBar;
    actions: ActionBar;
}

/** GPT pictures of „Бинго“ in the gold pack (`gold/games/bingo/…`; without them: drawn). */
export const BINGO_ART = {
    frame: 'bingoFrame',
    ball: 'bingoBall',
    cell: 'bingoCell',
    daub: 'bingoDaub',
    win: 'bingoWin',
} as const;

const TITLE = 'bingoTitle';
const BACKGROUND = GameFactory.backgroundRole('bingo');

/** Creates the „Бинго“ screen in the gold skin: two framed pairs of cards, the balls, the result and the buttons. */
export class BingoFactory extends GameFactory<BingoConfig, BingoComponents, BingoLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(BINGO_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    private art(key: keyof typeof BINGO_ART): string | null {
        return this.optionalAsset(BINGO_ART[key]);
    }

    createLogic(): BingoLogic {
        return new BingoLogic();
    }

    /** Two cards in one frame: 10 columns (a gap after the fifth) under Б И Н Г О twice. */
    private board(): NumberBoard {
        // the card frame: 900 × 504 px (= 450 × 252 points), its window from 44,5 / 27,5 / 45 / 28,5 points in
        return this.create(NumberBoard, {
            columns: 10,
            rows: 5,
            numbers: new Array(50).fill(0),
            cell: 26,
            gap: 2,
            splitEvery: 5,
            split: 12,
            headers: [...LETTERS, ...LETTERS],
            padding: 6,
            frame: { picture: this.art('frame'), slice: [50, 32, 50, 32], window: [44.5, 27.5, 45, 28.5], scale: 0.84 },
            assets: {
                tiles: { idle: this.art('cell'), marked: this.art('cell') },
                daub: this.art('daub'),
                win: this.art('win'),
                colors: { idle: 0xf3e6c4, picked: 0xf3e6c4, hit: 0xf3e6c4, drawn: 0xf3e6c4, marked: 0xf3e6c4 },
                text: { idle: 0x5a1018, picked: 0x5a1018, hit: 0x5a1018, drawn: 0x5a1018, marked: 0x3a0810 },
                header: 0xffd36a,
                back: 0x2a0810,
            },
        });
    }

    createComponents(): BingoComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const boards: [NumberBoard, NumberBoard] = [this.board(), this.board()];
        const balls = this.create(BallTray, { width: 372, size: 52, small: 32, gap: 3, assets: { ball: this.art('ball'), text: 0x5a1018, back: 0x2a0810, edge: 0xc9a24b } });
        const result = kit.plate('', 372).asHint(false);
        const bank = kit.plate('', 170);
        const win = kit.plate('', 170);
        const bets = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.bet} 0` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 40, fontSize: 16 },
        );
        const actions = kit.bar(
            [
                { id: 'DEAL', label: t.deal },
                { id: 'PLAY', label: t.play, gold: true },
                { id: 'FAST', label: t.fast },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 340, height: 48, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, boards, balls, bank, win, result, bets, actions,
            plates: [bank, win],
            // two cards side by side: every row keeps one scale
            maximizeBoard: false,
            body: [...boards, balls, result, bets, actions],
            all: [backdrop, title, menu, bank, win, ...boards, balls, result, bets, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
