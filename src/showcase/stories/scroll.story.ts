import { Container, Graphics, Text } from 'pixi.js';
import { ScrollContainer } from '../../components/ScrollContainer';
import { TextButton } from '../../components/button/TextButton';
import { theme } from '../../components/theme';
import type { Story } from '../types';

const ROW_H = 56;

export const scrollStory: Story = {
    id: 'scroll',
    name: 'ScrollContainer',
    group: 'Подреждане',
    create({ log, action }) {
        const scroll = new ScrollContainer({ width: 320, height: 400, paddingBottom: 8 });
        let count = 0;
        let rowW = 320;

        const addRow = () => {
            const i = ++count;
            const row = new Container({ label: `Row:${i}` });
            row.addChild(new Graphics().roundRect(0, 0, rowW - 12, ROW_H - 6, 10).fill(i % 2 ? theme.panel : theme.panelHover));
            const t = new Text({ text: `Ред ${i}`, style: { fontFamily: theme.font, fontSize: 17, fill: theme.text } });
            t.anchor.set(0, 0.5);
            t.position.set(14, (ROW_H - 6) / 2);
            const btn = new TextButton({ text: 'Вземи', height: 36, minWidth: 80, fontSize: 15, onPress: () => log(`натиснат ред ${i}`) });
            btn.position.set(rowW - 12 - btn.buttonWidth - 8, (ROW_H - 6 - 36) / 2);
            row.addChild(t, btn);
            row.position.set(6, (i - 1) * ROW_H + 6);
            scroll.content.addChild(row);
        };
        for (let i = 0; i < 40; i++) addRow();
        scroll.refresh();

        action('Горе', () => scroll.scrollTo(0));
        action('Долу', () => scroll.scrollToBottom());
        action('+ ред', () => {
            addRow();
            scroll.scrollToBottom();
        });

        const frame = new Graphics();
        const view = new Container();
        view.addChild(frame, scroll);

        return {
            view,
            layout(w, h) {
                const sw = Math.min(360, w - 24);
                const sh = h - 32;
                if (sw !== rowW) {
                    rowW = sw;
                    // rebuild rows at the new width
                    const n = count;
                    for (const c of scroll.content.removeChildren()) c.destroy({ children: true });
                    count = 0;
                    for (let i = 0; i < n; i++) addRow();
                }
                scroll.setSize(sw, sh);
                frame.clear().roundRect(-2, -2, sw + 4, sh + 4, 12).stroke({ width: 1.5, color: theme.border });
                view.position.set(Math.round((w - sw) / 2), 16);
            },
        };
    },
};
