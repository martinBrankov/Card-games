import { Container, Text } from 'pixi.js';
import { TextInput } from '../../components/input/TextInput';
import { VirtualKeyboard } from '../../components/input/VirtualKeyboard';
import { theme } from '../../components/theme';
import { caption, column } from '../ui';
import type { Story } from '../types';

const W = 300;

export const textInputStory: Story = {
    id: 'text-input',
    name: 'TextInput + клавиатура',
    group: 'Контроли',
    create({ stage, log, action }) {
        const view = new Container();
        const keyboard = new VirtualKeyboard({ stage });

        const status = new Text({ text: '', style: { fontFamily: theme.mono, fontSize: 13, fill: theme.muted } });

        const common = (name: string) => ({
            keyboard,
            width: W,
            onChange: (v: string) => (status.text = `${name}: "${v}"`),
            onSubmit: (v: string) => log(`${name} ↵ "${v}"`),
        });

        const name = new TextInput({ ...common('Име'), placeholder: 'Само букви, до 16', charset: 'letters', maxLength: 16 });
        const room = new TextInput({ ...common('Стая'), placeholder: 'Само цифри, 6', charset: 'digits', maxLength: 6 });
        const message = new TextInput({ ...common('Съобщение'), placeholder: 'Всичко: букви, цифри, символи' });
        const code = new TextInput({ ...common('Код'), placeholder: 'A-Z и 0-9 (собствено правило)', charset: /[A-Z0-9]/, maxLength: 8 });
        const disabled = new TextInput({ width: W, value: 'Не може да се пише', disabled: true });

        column(view, [
            caption('Име – charset: letters'),
            name,
            10,
            caption('Код на стая – charset: digits'),
            room,
            10,
            caption('Съобщение – charset: all'),
            message,
            10,
            caption('Собствен charset: /[A-Z0-9]/'),
            code,
            10,
            caption('Disabled'),
            disabled,
            8,
            status,
        ]);

        // Slide content up when the keyboard would cover the focused field
        let screenW = 0;
        let screenH = 0;
        const place = () => {
            const scale = Math.min(1, (screenW - 32) / W);
            view.scale.set(scale);
            view.x = Math.round((screenW - W * scale) / 2);
            let y = 16;
            const focused = TextInput.focused;
            if (focused && keyboard.isShown) {
                const bottom = y + (focused.y + 48) * scale;
                const limit = screenH - keyboard.keyboardHeight - 12;
                if (bottom > limit) y -= bottom - limit;
            }
            view.y = Math.round(y);
        };
        keyboard.onVisibilityChange = () => place();
        for (const input of [name, room, message, code]) input.onFocus = () => place();

        action('Изчисти', () => {
            for (const input of [name, room, message, code]) input.value = '';
            status.text = '';
        });
        action('Вкл/изкл', () => {
            for (const input of [name, room, message]) input.disabled = !input.disabled;
        });

        return {
            view,
            layout(w, h) {
                screenW = w;
                screenH = h;
                place();
            },
            destroy() {
                TextInput.focused?.blur();
                keyboard.destroy();
            },
        };
    },
};
