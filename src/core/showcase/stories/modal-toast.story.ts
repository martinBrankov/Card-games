import { Container } from 'pixi.js';
import { Button, TextInput, focusManager } from '../../../elements';
import { MODALS, TOASTS } from '../../di/tokens';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

const W = 260;

export const modalToastStory: Story = {
    id: 'modal-toast',
    name: 'Modal · Toast',
    group: 'Прозорци',
    create({ injector, create, log }) {
        const view = new Container();
        const modals = injector.get(MODALS);
        const toasts = injector.get(TOASTS);

        const button = (label: string, variant: 'primary' | 'secondary' | 'danger' = 'primary', width = W, active = true) =>
            create(Button, { texts: { label }, width, variant, active });

        const confirm = button('Потвърждение');
        confirm.output.on('press').subscribe(async () => {
            const answer = await modals.open({
                texts: { title: 'Да напуснеш ли играта?', message: 'Ще загубиш точките от текущия рунд.' },
                buttons: [
                    { label: 'Остани', value: 'stay', secondary: true },
                    { label: 'Напусни', value: 'leave', variant: 'danger' },
                ],
                dismissValue: 'stay',
            });
            log(`потвърждение → ${answer}`);
            toasts.show(answer === 'leave' ? 'Напусна играта' : 'Оставаш в играта', answer === 'leave' ? 'warning' : 'info');
        });

        const info = button('Информация', 'secondary');
        info.output.on('press').subscribe(async () => {
            await modals.open({ texts: { title: 'Победа! 🎉', message: 'Отборът ти спечели 151 на 92 точки.\nСледваща игра след 10 секунди.' }, buttons: [{ label: 'Супер', value: 'ok' }] });
            log('информация затворена');
        });

        const withInput = button('С поле за текст', 'secondary');
        withInput.output.on('press').subscribe(async () => {
            const field = create(TextInput, { width: 280, maxLength: 20, texts: { placeholder: 'Име на стаята' } });
            const answer = await modals.open({
                texts: { title: 'Нова стая' },
                content: field,
                position: 'top',
                buttons: [
                    { label: 'Отказ', value: 'cancel', secondary: true },
                    { label: 'Създай', value: 'create' },
                ],
            });
            const name = field.text;
            if (answer !== 'create') return;
            toasts.show(name ? `Стая „${name}“ е създадена` : 'Името е празно', name ? 'success' : 'error');
        });

        const TYPES = { info: 'Иван се присъедини към масата', success: 'Спечели взятката!', warning: 'Остават 5 секунди за хода ти', error: 'Връзката със сървъра прекъсна. Опитвам отново…' } as const;
        const toastButtons = (Object.keys(TYPES) as (keyof typeof TYPES)[]).map((type) => {
            const b = button(type, type === 'error' ? 'danger' : 'secondary', 120, false);
            b.output.on('press').subscribe(() => toasts.show(TYPES[type], type));
            return b;
        });
        const row1 = new Container();
        const row2 = new Container();
        row1.addChild(toastButtons[0], toastButtons[1]);
        row2.addChild(toastButtons[2], toastButtons[3]);
        toastButtons[1].x = toastButtons[3].x = 140;
        Object.assign(row1, { layoutHeight: 48 });
        Object.assign(row2, { layoutHeight: 48 });

        const height = column(view, [caption('Modal (ModalService)'), confirm, info, withInput, 18, caption('Toast (ToastService · тапни, за да го скриеш)'), row1, row2], 10);

        return {
            view,
            layout: (w, h) => fit(view, w, h, W, height),
            destroy: () => {
                focusManager.blurAll();
                modals.closeAll();
                toasts.clear();
            },
        };
    },
};
