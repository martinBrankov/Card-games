import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BasketballLogic } from './BasketballLogic';
import type { BasketballConfig } from './config';
import { FIELD, FLOOR_Y } from './court';

export interface BasketballComponents extends PuzzleScreen {
    field: PhysicsField;
    score: TextPlate;
    time: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const ART = {
    rim: 'basketballRim',
    backboard: 'basketballBackboard',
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
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.picture('court') ?? this.optionalAsset(BACKGROUND));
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
        const field = this.create(PhysicsField, { width: FIELD.width, height: FIELD.height, surface: false, clip: false });
        const score = kit.plate('', 170);
        const time = kit.plate('', 170);
        const status = kit.line(t.aim, 376, 26).asHint(t.aim);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, score, time, status, tools,
            plates: [score, time],
            maximizeBoard: true,
            surround: ({ left, right, bottom }) => {
                const strip = (top: number, end: number) => [{ x: left, y: top }, { x: right, y: top }, { x: right, y: end }, { x: left, y: end }];
                field.commands.emit('setAreas', [
                    { points: strip(FLOOR_Y, bottom + 1), picture: this.picture('parquet'), tile: FIELD.height, color: 0xc98a4b },
                    { points: strip(FLOOR_Y - 4, FLOOR_Y), color: 0x8a5a2b },
                ]);
            },
            message: status,
            body: [field, tools],
            all: [backdrop, field, title, menu, score, time, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
