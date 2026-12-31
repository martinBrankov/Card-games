import { ActionBar, Backdrop, Banner, Modal, Picture, PowerMeter, PlayerScore, TextPlate, type ActionBarItem } from '../../components';
import { GoldSkin } from '../skins/GoldSkin';

/** Roles every puzzle takes from the `gold` pack (the skin + the menu button). */
export const PUZZLE_ROLES: readonly string[] = [...GoldSkin.roles, 'menuButton'];
/** Landscape table pictures (optional: only for the wide layout). */
export const PUZZLE_WIDE_ROLES: readonly string[] = GoldSkin.wideRoles;
/** The title picture: this wide, but never taller than this (a tall one – a crane over the name, animals around it – gets narrower so the counters under it stay clear). */
const TITLE_PICTURE = { width: 236, maxHeight: 60 };

type Create = <T>(type: new (...args: never[]) => T, settings: object) => T;

/** For `fitBoard`: the height a board `width` wide needs to fill a room of `aspect` (height ÷ width), from its own
 * height up to `most`. */
export function fillHeight(aspect: number, width: number, own: number, most: number): number {
    return Math.max(own, Math.min(most, Math.floor(width * aspect)));
}

/** For `fitBoard` of a row of cards: the width a board `height` tall needs to fill a room of `aspect` – narrower
 * shows the cards bigger – between `widest` and `narrowest`. */
export function fillWidth(aspect: number, height: number, widest: number, narrowest: number): number {
    return aspect > 0 ? Math.min(widest, Math.max(narrowest, Math.ceil(height / aspect))) : widest;
}

/** A choice in a puzzle's dialog. */
export interface PuzzleDialogButton {
    label: string;
    value: string;
    gold?: boolean;
}

/**
 * The parts every puzzle screen shares, in the gold skin (like Маджонг): the table, a title plate,
 * the menu button, counter plates, rows of buttons, the banner and dialogs. A puzzle's factory makes
 * one with its own `create` / `asset` and builds its board itself.
 */
export class PuzzleKit {
    readonly gold: GoldSkin;

    constructor(
        private readonly create: Create,
        asset: (role: string) => string,
        private readonly wide: boolean,
        /** The puzzle's themed background (asset name), or null = the wooden surround with the green table. */
        private readonly cover: string | null = null,
    ) {
        this.gold = new GoldSkin(asset);
    }

    /** The themed background on its own (the board sits right on it), or the green table on the surround. */
    backdrop(wideCoverY = 0.5): Backdrop {
        const skin = this.gold.backdrop({ wide: this.wide, cover: this.cover, table: !this.cover });
        return this.create(Backdrop, { ...skin, assets: { ...skin.assets, wideCoverY } });
    }

    /** The game's name on a gold-edged plate – or its own title picture (asset alias) when the pack has one. */
    title(text: string, picture: string | null = null): TextPlate | Picture {
        if (picture) {
            const title = this.create(Picture, { image: picture, width: TITLE_PICTURE.width, anchorX: 0, anchorY: 0 });
            const height = title.layoutHeight;
            if (height > TITLE_PICTURE.maxHeight) title.commands.emit('setSize', { width: (TITLE_PICTURE.width * TITLE_PICTURE.maxHeight) / height });
            return title;
        }
        return this.create(TextPlate, { width: 236, height: 46, texts: { text }, color: this.gold.cream, fontScale: 0.5, assets: { background: this.gold.namePlate(), icon: null } });
    }

    replayButton(label: string): ActionBar {
        return this.bar([{ id: 'NEW', label, gold: true }], { maxWidth: 216, height: 46, fontSize: 17 });
    }

    /** The round menu button (top left). */
    menuButton(): ActionBar {
        return this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: this.gold.pictureButton('menuButton') }] });
    }

    /** A counter plate („ВРЕМЕ 1:05“). */
    plate(text = '', width = 122): TextPlate {
        return this.create(TextPlate, { width, height: 40, texts: { text }, color: this.gold.cream, fontScale: 0.42, assets: { background: this.gold.plate(), icon: null } });
    }

    /** The two players of a game over its board, at the sides of the row; `middle`: leaves room for a plate between them. */
    players(you: string, bot: string, middle = false, portrait: 'left' | 'right' = 'left'): [PlayerScore, PlayerScore] {
        const width = middle ? 142 : 192;
        const player = (name: string, side: 'left' | 'right', image: string) => this.create(PlayerScore, { width, side, image, texts: { name }, glow: this.gold.glow, textColor: this.gold.cream });
        return [player(you, 'left', this.gold.avatar('player')), player(bot, 'right', this.gold.avatar(portrait))];
    }

    /** What stands between the two players (moves, the pile). */
    betweenPlayers(): TextPlate {
        return this.plate('', 96);
    }

    /** Message lines always have soft shading. Use asHint(text) for temporary instructions. */
    line(text = '', width = 360, height = 24): TextPlate {
        return this.create(TextPlate, { width, height, texts: { text }, color: this.gold.cream, fontScale: 0.62, assets: { background: null, icon: null } }).asHint(false);
    }

    /** How strong a shot is („СИЛА [████░░] 64%“ on a plate); `idle` is shown instead while it is 0 – a hint that fades, or with `fadeIdle: false` a status line that stays. */
    meter(label: string, idle = '', width = 320, fadeIdle = true): PowerMeter {
        return this.create(PowerMeter, { width, height: 40, texts: { label, idle }, fadeIdle, color: this.gold.cream, assets: { background: this.gold.namePlate() } });
    }

    /** A row of buttons; `gold` ids get the gold look, the rest the dark one. */
    bar(actions: { id: string; label: string; gold?: boolean }[], options: { maxWidth?: number; height?: number; fontSize?: number; gap?: number } = {}): ActionBar {
        const items: ActionBarItem[] = actions.map((a) => ({ id: a.id, label: a.label, assets: this.gold.button(a.gold ? 'gold' : 'dark') }));
        return this.create(ActionBar, { maxWidth: options.maxWidth ?? 384, buttonHeight: options.height ?? 46, gap: options.gap ?? 8, font: 'serif', fontSize: options.fontSize ?? 15, actions: items });
    }

    /** A row of steps (1 · Посока, 2 · Фалц…): the current one gold, the others dark – `setActive` on the bar picks it. */
    steps(actions: { id: string; label: string }[], options: { maxWidth?: number; height?: number; fontSize?: number; gap?: number } = {}): ActionBar {
        const gold = this.gold.button('gold');
        const dark = this.gold.button('dark');
        const items: ActionBarItem[] = actions.map((a) => ({ id: a.id, label: a.label, assets: { active: gold.active, inactive: dark.inactive } }));
        return this.create(ActionBar, { maxWidth: options.maxWidth ?? 384, buttonHeight: options.height ?? 40, gap: options.gap ?? 8, font: 'serif', fontSize: options.fontSize ?? 15, actions: items });
    }

    banner(width = 320, height = 100): Banner {
        return this.create(Banner, { width, height, ...this.gold.banner() });
    }

    /** A dialog in the gold look (menu, levels, rules). */
    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[]; grid?: boolean }): Modal {
        const look = this.gold.dialog();
        return this.create(Modal, {
            texts: { title: settings.title, message: settings.message ?? '' },
            buttons: settings.buttons.map((b) => ({ label: b.label, value: b.value, assets: b.gold ? look.gold : look.dark })),
            buttonLayout: settings.grid ? 'grid' : 'column',
            font: 'serif',
            textColor: look.text,
            dismissValue: 'back',
            width: 320,
            assets: { dialog: look.dialog, dim: 0.6 },
        });
    }
}
