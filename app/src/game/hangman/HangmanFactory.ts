import { ActionBar, Gallows, LetterPicker, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { HangmanLogic } from './HangmanLogic';
import type { HangmanConfig } from './config';

export interface HangmanComponents extends PuzzleScreen {
    gallows: Gallows;
    word: TextPlate;
    letters: LetterPicker;
    category: TextPlate;
    wrong: TextPlate;
    streak: TextPlate;
    tools: ActionBar;
}

/** Creates the „Бесеница“ screen in the gold skin: the gallows, the word, the letter keys, a new-word button. */
export class HangmanFactory extends GameFactory<HangmanConfig, HangmanComponents, HangmanLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = PUZZLE_WIDE_ROLES;
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles));
        return this.kitCache;
    }

    createLogic(): HangmanLogic {
        return new HangmanLogic();
    }

    createComponents(): HangmanComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const gallows = this.create(Gallows, { width: 200, height: 190, parts: this.config.maxWrong });
        const word = this.create(TextPlate, { width: 384, height: 60, texts: { text: '' }, color: kit.gold.cream, fontScale: 0.5, assets: { background: kit.gold.plate(), icon: null } });
        const letters = this.create(LetterPicker, { keyWidth: 42, keyHeight: 46, gap: 5 });
        const category = kit.plate('', 140);
        const wrong = kit.plate('', 116);
        const streak = kit.plate('', 104);
        const tools = kit.bar([{ id: 'NEW', label: t.nextWord, gold: true }], { maxWidth: 220, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner(300, 96);
        return {
            backdrop, title, menu, banner, gallows, word, letters, category, wrong, streak, tools,
            plates: [category, wrong, streak],
            body: [gallows, word, letters, tools],
            all: [backdrop, title, menu, category, wrong, streak, gallows, word, letters, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
