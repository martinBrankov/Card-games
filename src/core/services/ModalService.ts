import { firstValueFrom } from 'rxjs';
import { Modal, type ModalConfig } from '../../components';
import type { Settings } from '../../elements';
import type { Injector } from '../di/Injector';
import type { Stage } from '../Stage';

/**
 * Opens dialogs in the overlay and gives back the pressed button's value.
 *
 * ```ts
 * const answer = await modals.open({ texts: { title: 'Изход?' }, buttons: [{ label: 'Да', value: 'yes' }] });
 * ```
 */
export class ModalService {
    private readonly open$ = new Set<Modal>();

    constructor(
        private readonly injector: Injector,
        private readonly stage: Stage,
    ) {}

    async open(settings: Settings<ModalConfig>): Promise<string> {
        const modal = this.injector.create(Modal, settings);
        this.stage.overlay.addChild(modal);
        this.open$.add(modal);
        const offResize = this.stage.onResize((width, height) => modal.commands.emit('setScreen', { width, height }));

        modal.output.on('closed').subscribe(() => {
            offResize();
            this.open$.delete(modal);
            modal.destroy({ children: true });
        });
        return firstValueFrom(modal.output.on('close'));
    }

    /** Close every open dialog with `value`. */
    closeAll(value = ''): void {
        for (const m of this.open$) m.commands.emit('close', value);
    }
}
