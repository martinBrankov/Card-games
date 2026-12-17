import { ActionBar, AlphabetCard, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { AlphabetLogic } from './AlphabetLogic';
import type { AlphabetConfig } from './config';
import { WORDS, pictureRole } from './rules';

export interface AlphabetComponents extends PuzzleScreen {
    card: AlphabetCard;
    stars: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const TITLE = 'alphabetTitle';
const BACKGROUND = GameFactory.backgroundRole('alphabet');

/** Creates the „Азбука“ screen in the gold skin: the card with the tiles, the stars won, the line and a new-round button. */
export class AlphabetFactory extends GameFactory<AlphabetConfig, AlphabetComponents, AlphabetLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...WORDS.map(pictureRole), KIDS_STAR, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    /** The picture of a word (asset alias) or null until GPT's picture is in the pack. */
    picture(word: number): string | null {
        return this.optionalAsset(pictureRole(WORDS[word]));
    }

    createLogic(): AlphabetLogic {
        return new AlphabetLogic();
    }

    createComponents(): AlphabetComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const card = this.create(AlphabetCard, { width: 360, cardHeight: 340, tilesHeight: 120 });
        const stars = starPlate((type, settings) => this.create(type as never, settings as never) as never, kit, this.optionalAsset(KIDS_STAR));
        const hint = kit.line(t.hints.letter, 340, 22).asHint();
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, card, stars, hint, tools,
            plates: [stars],
            body: [card, hint, tools],
            all: [backdrop, title, menu, stars, card, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
