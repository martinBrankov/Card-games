import { Subject, type Observable } from 'rxjs';
import { VirtualKeyboard } from '../../components';
import { TextInput } from '../../elements';
import type { Injector } from '../di/Injector';
import type { Stage } from '../Stage';

export interface KeyboardVisibility {
    visible: boolean;
    height: number;
}

/**
 * Connects every TextInput to the one on-screen keyboard – without them knowing each other.
 *
 * input `focus {charset}` → keyboard `open {charset}`
 * keyboard `key` / `backspace` / `enter` → focused input `insert` / `backspace` / `submit`
 * input `blur` → keyboard `close` (unless another input takes the focus right away)
 */
export class KeyboardService {
    readonly keyboard: VirtualKeyboard;
    private focused: TextInput | null = null;
    private closePending = false;
    private readonly visibility = new Subject<KeyboardVisibility>();

    /** Keyboard slid in / out (to move content out of its way). */
    readonly visibility$: Observable<KeyboardVisibility> = this.visibility.asObservable();

    constructor(injector: Injector, stage: Stage) {
        this.keyboard = injector.create(VirtualKeyboard, { id: 'keyboard' });
        stage.overlay.addChild(this.keyboard);
        stage.onResize((width, height) => this.keyboard.commands.emit('setScreen', { width, height }));

        this.routeKeysToFocusedInput();
        this.keyboard.output.on('visibility').subscribe((v) => this.visibility.next(v));
        injector.onCreate((instance) => {
            if (instance instanceof TextInput) this.register(instance);
        });
    }

    get isShown(): boolean {
        return this.keyboard.isShown;
    }

    get height(): number {
        return this.keyboard.keyboardHeight;
    }

    /** The input that has the keyboard right now. */
    get target(): TextInput | null {
        return this.focused;
    }

    /** Called automatically for every TextInput created through the injector. */
    register(input: TextInput): void {
        input.output.on('focus').subscribe(({ charset }) => {
            this.focused = input;
            this.closePending = false;
            this.keyboard.commands.emit('open', { charset });
        });
        input.output.on('blur').subscribe(() => {
            if (this.focused !== input) return;
            this.focused = null;
            this.closeSoon();
        });
    }

    private routeKeysToFocusedInput(): void {
        const out = this.keyboard.output;
        out.on('key').subscribe((text) => this.focused?.commands.emit('insert', text));
        out.on('backspace').subscribe(() => this.focused?.commands.emit('backspace'));
        out.on('enter').subscribe(() => this.focused?.commands.emit('submit'));
    }

    /** Next microtask – focusing another input right away cancels it (no bounce). */
    private closeSoon(): void {
        this.closePending = true;
        queueMicrotask(() => {
            if (this.closePending) this.keyboard.commands.emit('close');
            this.closePending = false;
        });
    }
}
