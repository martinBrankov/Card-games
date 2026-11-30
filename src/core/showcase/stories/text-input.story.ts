import { Container } from 'pixi.js';
import { Label, TextInput, focusManager } from '../../../elements';
import { KEYBOARD } from '../../di/tokens';
import { caption, column } from '../ui';
import type { Story } from '../types';

const W = 300;

/**
 * Inputs never see the keyboard: the KeyboardService (core) opens it on `focus`
 * and routes its keys back as `insert` / `backspace` / `submit` commands.
 */
export const textInputStory: Story = {
    id: 'text-input',
    name: 'TextInput + клавиатура',
    group: 'Контроли',
    create({ injector, create, log, action }) {
        const view = new Container();
        const keyboard = injector.get(KEYBOARD);
        const status = create(Label, { size: 13, font: 'mono', color: 0x8b9bab });

        const input = (id: string, name: string, settings: object) => {
            const field = create(TextInput, { id, width: W, ...settings });
            field.output.on('change').subscribe((v) => status.commands.emit('setText', `${name}: "${v}"`));
            field.output.on('submit').subscribe((v) => log(`${name} ↵ "${v}"`));
            return field;
        };
        const name = input('name', 'Име', { charset: 'letters', maxLength: 16, texts: { placeholder: 'Само букви, до 16' } });
        const room = input('room', 'Стая', { charset: 'digits', maxLength: 6, texts: { placeholder: 'Само цифри, 6' } });
        const message = input('message', 'Съобщение', { texts: { placeholder: 'Всичко: букви, цифри, символи' } });
        const code = input('code', 'Код', { charset: /[A-Z0-9]/, maxLength: 8, texts: { placeholder: 'A-Z и 0-9 (собствено правило)' } });
        const disabled = create(TextInput, { width: W, value: 'Не може да се пише', disabled: true });
        const fields = [name, room, message, code];

        column(view, [
            caption('Име – charset: letters'), name, 10,
            caption('Код на стая – charset: digits'), room, 10,
            caption('Съобщение – charset: all'), message, 10,
            caption('Собствен charset: /[A-Z0-9]/'), code, 10,
            caption('Disabled'), disabled, 8,
            status,
        ]);

        // Slide the content up when the keyboard would cover the focused field
        let screenW = 0;
        let screenH = 0;
        const place = () => {
            const scale = Math.min(1, (screenW - 32) / W);
            view.scale.set(scale);
            view.x = Math.round((screenW - W * scale) / 2);
            let y = 16;
            const focused = keyboard.target;
            if (focused && fields.includes(focused) && keyboard.isShown) {
                const bottom = y + (focused.y + 48) * scale;
                const limit = screenH - keyboard.height - 12;
                if (bottom > limit) y -= bottom - limit;
            }
            view.y = Math.round(y);
        };
        const sub = keyboard.visibility$.subscribe(() => place());
        fields.forEach((f) => f.output.on('focus').subscribe(() => place()));

        action('Изчисти', () => {
            fields.forEach((f) => f.commands.emit('setValue', ''));
            status.commands.emit('setText', '');
        });
        let off = false;
        action('Вкл/изкл', () => {
            off = !off;
            [name, room, message].forEach((f) => f.commands.emit('setDisabled', off));
        });

        return {
            view,
            layout(w, h) {
                screenW = w;
                screenH = h;
                place();
            },
            destroy() {
                sub.unsubscribe();
                focusManager.blurAll();
            },
        };
    },
};
