import type { Modal, SignalMap } from '../../components';
import { Game } from './Game';
import type { AnyComponent, AssetPackRequest, SceneSize } from './GameHost';

/** What a screen game needs of its factory (`GameFactory`). */
export interface ScreenFactory<Parts, Logic> {
    readonly assetPack: AssetPackRequest;
    createComponents(): Parts;
    createLogic(): Logic;
}

/** What a screen game does with its logic itself; each game knows the class of its own (a `GameLogic`). */
export interface AnyGameLogic {
    destroy(): void;
}

/** The texts of the usual menu. */
export interface MenuTexts {
    menu: { title: string; newGame: string; rules: string; back: string };
    rules: string;
}

/** What the usual menu asks the game's factory for. */
export interface MenuDialog {
    title: string;
    message: string;
    buttons: { label: string; value: string; gold?: boolean }[];
}

/**
 * A game whose factory makes a set of parts for the scene and one logic – nearly every game. It keeps what they all
 * do the same way: the parts and the logic end with the game, one dialog at a time over the table, the menu with
 * „Нова игра“ and „Правила“, and commands sent only when a value has changed (`once`).
 */
export abstract class ScreenGame<C extends object, Cmd extends SignalMap, Out extends SignalMap, Parts, Logic extends AnyGameLogic = AnyGameLogic> extends Game<C, Cmd, Out> {
    protected abstract readonly factory: ScreenFactory<Parts, Logic>;
    protected parts!: Parts;
    protected logic!: Logic;
    /** The scene's size at the last layout. */
    protected size: SceneSize = { width: 400, height: 800 };
    /** What opens when the dialog on the screen has faded out. */
    protected next: (() => void) | null = null;
    private dialog: Modal | null = null;
    private readonly lastShown = new Map<unknown, string>();

    /** Every part on the scene, back to front. */
    protected abstract sceneOrder(): AnyComponent[];

    protected get assetPack(): AssetPackRequest {
        return this.factory.assetPack;
    }

    protected teardown(): void {
        this.closeDialog();
        this.stopLogic();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    /** Stop the logic (and the game's own clocks). */
    protected stopLogic(): void {
        this.logic?.destroy();
    }

    /** Call it first in `layout()`: remembers the size and fits the open dialog to it. */
    protected setScreen(size: SceneSize): void {
        this.size = size;
        this.dialog?.commands.emit('setScreen', size);
    }

    /** Calls `apply` only when `value` changed since the last time for `key`. */
    protected once(key: unknown, value: string, apply: () => void): void {
        if (this.lastShown.get(key) === value) return;
        this.lastShown.set(key, value);
        apply();
    }

    /** Forgets what `once` has shown: everything is sent again. */
    protected showAgain(): void {
        this.lastShown.clear();
    }

    // ---------------------------------------------------------------- dialogs

    /** A dialog (the menu, the rules, a question) is open: a game that runs by itself waits meanwhile. */
    protected get dialogOpen(): boolean {
        return this.dialog !== null;
    }

    /** Shows a dialog, one at a time: while another is open the new one is not shown. `onChoice` gets the value of the button. */
    protected openDialog(dialog: Modal, onChoice: (value: string) => void): void {
        if (this.dialog) {
            dialog.destroy({ children: true });
            return;
        }
        this.dialog = dialog;
        this.host.scene.add(dialog);
        dialog.commands.emit('setScreen', this.size);
        dialog.output.on('close').subscribe(onChoice);
        dialog.output.on('closed').subscribe(() => {
            this.closeDialog(dialog);
            // what was chosen opens only when this dialog has faded out (its `closed`), not after a guessed delay
            const next = this.next;
            this.next = null;
            next?.();
        });
    }

    protected closeDialog(dialog: Modal | null = this.dialog): void {
        if (!dialog) return;
        if (this.dialog === dialog) this.dialog = null;
        this.host.scene.remove(dialog);
        dialog.destroy({ children: true });
    }

    /** The usual menu: a new game, the rules (the same dialog with a text), back. */
    protected showMenu(texts: MenuTexts, make: (dialog: MenuDialog) => Modal, newGame: () => void, message = ''): void {
        if (this.dialog) return;
        const m = texts.menu;
        const buttons = [{ label: m.newGame, value: 'new', gold: true }, { label: m.rules, value: 'rules' }, { label: m.back, value: 'back' }];
        this.openDialog(make({ title: m.title, message, buttons }), (value) => {
            if (value === 'new') newGame();
            if (value === 'rules') this.next = () => this.showMenu(texts, make, newGame, texts.rules);
        });
    }
}
