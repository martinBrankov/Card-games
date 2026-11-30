import { Container } from 'pixi.js';
import { Button, Label } from '../../../elements';
import type { Story } from '../types';

const GAP = 12;

/** Live buttons: tap them and watch the state + the app bus in the log. */
export const buttonStory: Story = {
    id: 'button',
    name: 'Button · интерактивен',
    group: 'Контроли',
    create({ create, log, action }) {
        const view = new Container();
        const readout = create(Label, { texts: { text: 'Докосни бутон' }, size: 14, font: 'mono', color: 0x8b9bab, anchorX: 0.5 });

        const watch = (b: Button, name: string): Button => {
            b.output.on('stateChange').subscribe((state) => readout.commands.emit('setText', `${name}: ${state} · ${b.isActive ? 'active' : 'inactive'}`));
            return b;
        };

        // ids put them on the app bus – their output shows up in the log as ◆ …
        let count = 0;
        const play = watch(create(Button, { id: 'play', texts: { label: 'Натисни' } }), 'Натисни');
        play.output.on('press').subscribe(() => log(`Натисни × ${++count}`));

        const sound = watch(create(Button, { id: 'sound', texts: { label: 'Звук: вкл' }, width: 150, toggle: true }), 'Звук');
        sound.output.on('toggle').subscribe((on) => sound.commands.emit('setLabel', on ? 'Звук: вкл' : 'Звук: изкл'));

        const tabNames = ['Маса', 'Ръка', 'Чат'];
        const tabs = tabNames.map((name, i) => watch(create(Button, { id: `tab-${i}`, texts: { label: name }, variant: 'secondary', minWidth: 84, active: i === 0 }), `Таб ${name}`));
        tabs.forEach((tab) => tab.output.on('press').subscribe(() => tabs.forEach((t) => t.commands.emit('setActive', t === tab))));

        const icons = [
            watch(create(Button, { id: 'icon-play', icon: 'play' }), 'Play'),
            watch(create(Button, { id: 'icon-plus', icon: 'plus', variant: 'secondary', toggle: true, active: false }), 'Plus (toggle)'),
            watch(create(Button, { id: 'icon-close', icon: 'close', variant: 'danger' }), 'Close'),
            watch(create(Button, { id: 'icon-text', icon: 'send', texts: { label: 'Изпрати' }, variant: 'secondary' }), 'Икона + текст'),
        ];
        const disabled = watch(create(Button, { id: 'disabled', texts: { label: 'Изключен' }, disabled: true }), 'Изключен');

        const rows: Button[][] = [[play, sound], tabs, icons.slice(0, 3), [icons[3]], [disabled]];
        for (const row of rows) view.addChild(...row);
        view.addChild(readout);

        const all = rows.flat();
        let off = false;
        action('Изключи всички', () => {
            off = !off;
            all.forEach((b) => b.commands.emit('setDisabled', off || b === disabled));
            log(off ? 'всички disabled' : 'всички enabled');
        });
        action('Вкл/изкл „Изключен“', () => {
            const next = !disabled.isDisabled;
            disabled.commands.emit('setDisabled', next);
            disabled.commands.emit('setLabel', next ? 'Изключен' : 'Включен');
        });

        return {
            view,
            layout(w, h) {
                let y = 0;
                let maxW = 0;
                for (const row of rows) {
                    const rowW = row.reduce((s, b) => s + b.buttonWidth, 0) + GAP * (row.length - 1);
                    let x = -rowW / 2;
                    for (const b of row) {
                        b.position.set(Math.round(x), Math.round(y));
                        x += b.buttonWidth + GAP;
                    }
                    maxW = Math.max(maxW, rowW);
                    y += 48 + GAP * 2;
                }
                readout.position.set(0, y + 4);
                const scale = Math.min(1, (w - 24) / maxW);
                view.scale.set(scale);
                view.position.set(Math.round(w / 2), Math.round((h - (y + 24) * scale) / 2));
            },
        };
    },
};
