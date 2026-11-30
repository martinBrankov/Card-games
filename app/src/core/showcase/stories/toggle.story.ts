import { Container } from 'pixi.js';
import { Toggle } from '../../../elements';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

const W = 280;

export const toggleStory: Story = {
    id: 'toggle',
    name: 'Toggle',
    group: 'Контроли',
    create({ create, action }) {
        const view = new Container();
        const sound = create(Toggle, { id: 'toggle-sound', texts: { label: 'Звук' }, width: W, value: true });
        const music = create(Toggle, { id: 'toggle-music', texts: { label: 'Музика' }, width: W });
        const vibration = create(Toggle, { id: 'toggle-vibration', texts: { label: 'Вибрация' }, width: W, value: true });
        const offDisabled = create(Toggle, { texts: { label: 'Изключен (off)' }, width: W, disabled: true });
        const onDisabled = create(Toggle, { texts: { label: 'Изключен (on)' }, width: W, value: true, disabled: true });
        const bare = create(Toggle, { id: 'toggle-bare' });

        const height = column(view, [
            caption('С надпис (тапни целия ред)'), sound, music, vibration, 16,
            caption('Disabled'), offDisabled, onDisabled, 16,
            caption('Без надпис'), bare,
        ]);
        const live = [sound, music, vibration, bare];

        action('Обърни всички', () => live.forEach((t) => t.commands.emit('setValue', !t.isOn)));
        let off = false;
        action('Вкл/изкл', () => {
            off = !off;
            live.forEach((t) => t.commands.emit('setDisabled', off));
        });

        return { view, layout: (w, h) => fit(view, w, h, W, height) };
    },
};
