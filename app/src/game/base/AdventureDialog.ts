import { Modal, type ModalConfig } from '../../components';
import type { GameHost } from './GameHost';

type Options = {
    title: string;
    summary: NonNullable<ModalConfig['summary']>;
    resume?: string;
    restart: string;
};

/** Use the page menu's overlay and resize stream. Keep the simulation stopped through the closing animation. */
export class AdventureDialog {
    private dialog?: Modal;

    constructor(private readonly host: GameHost) {}

    get open() { return !!this.dialog; }

    show({ title, summary, resume, restart }: Options, choose: (action: 'resume' | 'restart') => void) {
        if (this.dialog) return;
        const dialog = this.dialog = this.host.create(Modal, {
            texts: { title },
            summary,
            buttons: [
                ...(resume ? [{ label: resume, value: 'resume', glyph: 'play' }] : []),
                { label: restart, value: 'restart', secondary: !!resume },
            ],
            buttonLayout: 'column',
            dismissValue: resume ? 'resume' : null,
        });
        this.host.scene.add(dialog);
        const resize = this.host.scene.size$.subscribe(size => dialog.commands.emit('setScreen', size));
        dialog.once('destroyed', () => resize.unsubscribe());
        let action: string | undefined;
        dialog.output.on('close').subscribe(value => { action = value; });
        dialog.output.on('closed').subscribe(() => {
            this.clear();
            if (action === 'resume' || action === 'restart') choose(action);
        });
    }

    confirm(paused: boolean) {
        this.dialog?.commands.emit('close', paused ? 'resume' : 'restart');
    }

    clear() {
        if (!this.dialog) return;
        this.host.scene.remove(this.dialog);
        this.dialog.destroy({ children: true });
        this.dialog = undefined;
    }
}
