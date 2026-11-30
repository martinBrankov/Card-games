import { Container } from 'pixi.js';
import { Toggle } from '../../components/Toggle';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

const W = 280;

export const toggleStory: Story = {
    id: 'toggle',
    name: 'Toggle',
    group: 'Контроли',
    create({ log, action }) {
        const view = new Container();

        const sound = new Toggle({ label: 'Звук', width: W, value: true, onChange: (v) => log(`звук: ${v}`) });
        const music = new Toggle({ label: 'Музика', width: W, onChange: (v) => log(`музика: ${v}`) });
        const vibration = new Toggle({ label: 'Вибрация', width: W, value: true, onChange: (v) => log(`вибрация: ${v}`) });
        const offDisabled = new Toggle({ label: 'Изключен (off)', width: W, disabled: true });
        const onDisabled = new Toggle({ label: 'Изключен (on)', width: W, value: true, disabled: true });
        const bare = new Toggle({ onChange: (v) => log(`без надпис: ${v}`) });

        const height = column(view, [
            caption('С надпис (тапни целия ред)'),
            sound,
            music,
            vibration,
            16,
            caption('Disabled'),
            offDisabled,
            onDisabled,
            16,
            caption('Без надпис'),
            bare,
        ]);

        action('Обърни всички', () => {
            for (const t of [sound, music, vibration, bare]) t.value = !t.value;
        });
        action('Вкл/изкл', () => {
            for (const t of [sound, music, vibration, bare]) t.disabled = !t.disabled;
        });

        return { view, layout: (w, h) => fit(view, w, h, W, height) };
    },
};
