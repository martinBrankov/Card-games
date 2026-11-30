import { Toaster, type ToastType } from '../../components';
import type { Injector } from '../di/Injector';
import type { Stage } from '../Stage';

/** One Toaster for the whole app, in the overlay. */
export class ToastService {
    private readonly toaster: Toaster;

    constructor(injector: Injector, stage: Stage) {
        this.toaster = injector.create(Toaster, { id: 'toaster' });
        stage.overlay.addChild(this.toaster);
        stage.onResize((width, height) => this.toaster.commands.emit('setScreen', { width, height }));
    }

    show(message: string, type: ToastType = 'info', duration?: number): void {
        this.toaster.parent?.setChildIndex(this.toaster, this.toaster.parent.children.length - 1);
        this.toaster.commands.emit('show', { message, type, duration });
    }

    clear(): void {
        this.toaster.commands.emit('clear');
    }
}
