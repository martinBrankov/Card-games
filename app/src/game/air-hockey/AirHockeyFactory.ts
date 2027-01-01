import { Modal, PhysicsField, type PlayerScore, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { AirHockeyLogic } from './AirHockeyLogic';
import type { AirHockeyConfig } from './config';
import { RINK, TABLE_FRAME } from './rink';

export interface AirHockeyComponents extends PuzzleScreen {
    field: PhysicsField;
    you: PlayerScore;
    bot: PlayerScore;
    hint: TextPlate;
}

/** GPT pictures of „Аерохокей“ in the gold pack (`gold/games/air-hockey/…`; without them: drawn). */
export const AIR_HOCKEY_ART = { table: 'airHockeyTable', puck: 'airHockeyPuck', malletPlayer: 'airHockeyMalletPlayer', malletBot: 'airHockeyMalletBot' } as const;

/** The title picture (the name on a walnut plate). */
const TITLE = 'airHockeyTitle';
const BACKGROUND = GameFactory.backgroundRole('air-hockey');

/** Creates the „Аерохокей“ screen in the gold skin: the rink (physics field) and the score plates. */
export class AirHockeyFactory extends GameFactory<AirHockeyConfig, AirHockeyComponents, AirHockeyLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(AIR_HOCKEY_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    art(key: keyof typeof AIR_HOCKEY_ART): string | null {
        return this.optionalAsset(AIR_HOCKEY_ART[key]);
    }

    createLogic(): AirHockeyLogic {
        return new AirHockeyLogic();
    }

    createComponents(): AirHockeyComponents {
        const t = this.config.texts;
        const kit = this.kit;
        // Keep the full chrome frame around the unchanged 290 × 520 physics world.
        const table = this.art('table');
        const dx = table ? TABLE_FRAME.x : 0;
        const dy = table ? TABLE_FRAME.y : 0;
        const field = this.create(PhysicsField, {
            width: RINK.width + 2 * dx,
            height: RINK.height + 2 * dy,
            radius: 26,
            assets: { background: table, color: 0x141c26, edge: 0xc9a24b },
        });
        if (table) field.commands.emit('setView', { x: -dx, y: -dy });
        const [you, bot] = kit.players(t.you, this.config.botName);
        const hint = kit.line(t.hint, 340, 22).asHint();
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, you, bot, hint,
            plates: [],
            players: [you, bot],
            replayButton: kit.replayButton(this.config.texts.menu.newGame),
            message: hint,
            body: [field],
            all: [backdrop, title, menu, bot, you, field, hint, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
