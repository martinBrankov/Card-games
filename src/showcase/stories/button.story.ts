import { Container, Text } from 'pixi.js';
import { Button, TextButton, type ButtonState } from '../../components/button';
import { closeIcon, playIcon, plusIcon } from '../../components/icons';
import type { Story } from '../types';

const GAP = 12;

/** Live buttons: tap them and watch the state readout. */
export const buttonStory: Story = {
    id: 'button',
    name: 'Button · интерактивен',
    group: 'Контроли',
    create({ log, action }) {
        const view = new Container();
        const all: Button[] = [];

        const readout = new Text({
            text: 'Докосни бутон',
            style: { fontFamily: 'ui-monospace, monospace', fontSize: 14, fill: 0x8b9bab },
        });
        readout.anchor.set(0.5, 0);

        const watch = <T extends Button>(b: T, name: string): T => {
            b.onStateChange = (state: ButtonState, active: boolean) => {
                readout.text = `${name}: ${state} · ${active ? 'active' : 'inactive'}`;
            };
            all.push(b);
            return b;
        };

        // 1. plain press
        let count = 0;
        const play = watch(
            new TextButton({ text: 'Натисни', onPress: () => log(`Натисни × ${++count}`) }),
            'Натисни',
        );

        // 2. toggle (active ⇄ inactive)
        const sound = watch(
            new TextButton({
                text: 'Звук: вкл',
                width: 150,
                toggle: true,
                onToggle: (on, b) => {
                    (b as TextButton).text = on ? 'Звук: вкл' : 'Звук: изкл';
                    log(`звук ${on ? 'вкл' : 'изкл'}`);
                },
            }),
            'Звук',
        );

        // 3. tabs – exactly one active
        const tabs = ['Маса', 'Ръка', 'Чат'].map((name, i) =>
            watch(
                new TextButton({
                    text: name,
                    variant: 'secondary',
                    minWidth: 84,
                    active: i === 0,
                    onPress: (b) => {
                        for (const t of tabs) t.active = t === b;
                        log(`таб: ${name}`);
                    },
                }),
                `Таб ${name}`,
            ),
        );

        // 4. icon buttons (no text)
        const icons = [
            watch(new Button({ content: playIcon(22), onPress: () => log('play') }), 'Play'),
            watch(new Button({ content: plusIcon(22), variant: 'secondary', toggle: true, active: false, onToggle: (on) => log(`plus ${on ? 'on' : 'off'}`) }), 'Plus (toggle)'),
            watch(new Button({ content: closeIcon(22), variant: 'danger', onPress: () => log('close') }), 'Close'),
        ];

        // 5. disabled
        const disabled = watch(new TextButton({ text: 'Изключен', disabled: true }), 'Изключен');

        const rows: Button[][] = [[play, sound], tabs, icons, [disabled]];
        for (const row of rows) for (const b of row) view.addChild(b);
        view.addChild(readout);

        action('Изключи всички', () => {
            const off = !play.disabled;
            for (const b of all) b.disabled = off;
            if (!off) disabled.disabled = true;
            log(off ? 'всички disabled' : 'всички enabled');
        });
        action('Вкл/изкл „Изключен“', () => {
            disabled.disabled = !disabled.disabled;
            disabled.text = disabled.disabled ? 'Изключен' : 'Включен';
        });

        return {
            view,
            layout(w, h) {
                // stack rows vertically, each row centred on x = 0
                let y = 0;
                let maxW = 0;
                for (const row of rows) {
                    const rowW = row.reduce((s, b) => s + b.buttonWidth, 0) + GAP * (row.length - 1);
                    const rowH = Math.max(...row.map((b) => b.buttonHeight));
                    let x = -rowW / 2;
                    for (const b of row) {
                        b.position.set(Math.round(x), Math.round(y + (rowH - b.buttonHeight) / 2));
                        x += b.buttonWidth + GAP;
                    }
                    maxW = Math.max(maxW, rowW);
                    y += rowH + GAP * 2;
                }
                readout.position.set(0, y + 4);
                const totalH = y + 24;

                const scale = Math.min(1, (w - 24) / maxW);
                view.scale.set(scale);
                view.position.set(Math.round(w / 2), Math.round((h - totalH * scale) / 2));
            },
        };
    },
};
