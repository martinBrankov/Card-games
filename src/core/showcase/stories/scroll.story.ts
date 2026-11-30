import { Container, Graphics } from 'pixi.js';
import { Button, Label, Panel, ScrollView } from '../../../elements';
import type { Story } from '../types';

const ROW_H = 56;

export const scrollStory: Story = {
    id: 'scroll',
    name: 'ScrollView',
    group: 'Подреждане',
    create({ create, log, action }) {
        const scroll = create(ScrollView, { id: 'scroll', width: 320, height: 400, paddingBottom: 8 });
        const frame = new Graphics();
        const view = new Container();
        view.addChild(frame, scroll);
        let count = 0;
        let rowW = 320;

        const addRow = () => {
            const i = ++count;
            const row = new Container({ label: `Row:${i}` });
            const bg = create(Panel, { width: rowW - 12, height: ROW_H - 6, background: { fill: i % 2 ? 0x17212c : 0x1f2c3a, radius: 10 } });
            const text = create(Label, { texts: { text: `Ред ${i}` }, size: 17, anchorY: 0.5 });
            text.position.set(14, (ROW_H - 6) / 2);
            const button = create(Button, { texts: { label: 'Вземи' }, height: 36, minWidth: 80, fontSize: 15 });
            button.position.set(rowW - 12 - button.buttonWidth - 8, (ROW_H - 6 - 36) / 2);
            button.output.on('press').subscribe(() => log(`натиснат ред ${i}`));
            row.addChild(bg, text, button);
            row.position.set(6, (i - 1) * ROW_H + 6);
            scroll.content.addChild(row);
        };
        const rebuild = (n: number) => {
            for (const c of scroll.content.removeChildren()) c.destroy({ children: true });
            count = 0;
            for (let i = 0; i < n; i++) addRow();
            scroll.commands.emit('refresh');
        };
        rebuild(40);

        action('Горе', () => scroll.commands.emit('scrollTo', { y: 0 }));
        action('Долу', () => scroll.commands.emit('scrollToBottom', {}));
        action('+ ред', () => {
            addRow();
            scroll.commands.emit('scrollToBottom', {});
        });

        return {
            view,
            layout(w, h) {
                const sw = Math.min(360, w - 24);
                const sh = h - 32;
                if (sw !== rowW) {
                    rowW = sw;
                    rebuild(count);
                }
                scroll.commands.emit('setSize', { width: sw, height: sh });
                frame.clear().roundRect(-2, -2, sw + 4, sh + 4, 12).stroke({ width: 1.5, color: 0x2d3d4f });
                view.position.set(Math.round((w - sw) / 2), 16);
            },
        };
    },
};
