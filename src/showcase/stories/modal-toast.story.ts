import { Container } from 'pixi.js';
import { Modal } from '../../components/Modal';
import { Toaster } from '../../components/Toast';
import { TextButton } from '../../components/button/TextButton';
import { TextInput } from '../../components/input/TextInput';
import { VirtualKeyboard } from '../../components/input/VirtualKeyboard';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

export const modalToastStory: Story = {
    id: 'modal-toast',
    name: 'Modal · Toast',
    group: 'Прозорци',
    create({ stage, log }) {
        const view = new Container();
        const toaster = new Toaster(stage);
        const keyboard = new VirtualKeyboard({ stage });
        const W = 260;

        const confirm = new TextButton({
            text: 'Потвърждение',
            width: W,
            onPress: async () => {
                const ok = await Modal.open(stage, {
                    title: 'Да напуснеш ли играта?',
                    message: 'Ще загубиш точките от текущия рунд.',
                    buttons: [
                        { label: 'Остани', value: false, secondary: true },
                        { label: 'Напусни', value: true, variant: 'danger' },
                    ],
                    dismissValue: false,
                });
                log(`потвърждение → ${ok}`);
                toaster.show(ok ? 'Напусна играта' : 'Оставаш в играта', { type: ok ? 'warning' : 'info' });
            },
        });

        const info = new TextButton({
            text: 'Информация',
            width: W,
            variant: 'secondary',
            onPress: async () => {
                await Modal.open(stage, {
                    title: 'Победа! 🎉',
                    message: 'Отборът ти спечели 151 на 92 точки.\nСледваща игра след 10 секунди.',
                    buttons: [{ label: 'Супер', value: 'ok' }],
                });
                log('информация затворена');
            },
        });

        const withInput = new TextButton({
            text: 'С поле за текст',
            width: W,
            variant: 'secondary',
            onPress: async () => {
                const input = new TextInput({ keyboard, width: 280, placeholder: 'Име на стаята', maxLength: 20 });
                const res = await Modal.open(stage, {
                    title: 'Нова стая',
                    content: input,
                    buttons: [
                        { label: 'Отказ', value: '', secondary: true },
                        { label: 'Създай', value: 'create' },
                    ],
                });
                const name = input.value;
                input.blur();
                if (res === 'create' && name) toaster.show(`Стая „${name}“ е създадена`, { type: 'success' });
                else if (res === 'create') toaster.show('Името е празно', { type: 'error' });
            },
        });

        const toasts = (['info', 'success', 'warning', 'error'] as const).map(
            (type) =>
                new TextButton({
                    text: type,
                    width: 120,
                    height: 40,
                    fontSize: 15,
                    variant: type === 'error' ? 'danger' : 'secondary',
                    active: false,
                    onPress: () =>
                        toaster.show(
                            {
                                info: 'Иван се присъедини към масата',
                                success: 'Спечели взятката!',
                                warning: 'Остават 5 секунди за хода ти',
                                error: 'Връзката със сървъра прекъсна. Опитвам отново…',
                            }[type],
                            { type },
                        ),
                }),
        );
        const toastRow1 = new Container();
        const toastRow2 = new Container();
        toastRow1.addChild(toasts[0], toasts[1]);
        toastRow2.addChild(toasts[2], toasts[3]);
        toasts[1].x = toasts[3].x = 140;

        const height = column(view, [caption('Modal'), confirm, info, withInput, 18, caption('Toast (тапни, за да го скриеш)'), toastRow1, toastRow2], 10);

        return {
            view,
            layout: (w, h) => fit(view, w, h, W, height),
            destroy: () => {
                toaster.destroy();
                TextInput.focused?.blur();
                keyboard.destroy();
                for (const c of [...stage.overlay.children]) if (c.label === 'Modal') c.destroy({ children: true });
            },
        };
    },
};
