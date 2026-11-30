import { Container, Graphics, Text } from 'pixi.js';
import { anchor, grid, stack, type Align } from '../../components/layout';
import { theme } from '../../components/theme';
import type { Story } from '../types';

function box(label: string, w: number, h: number, color: number): Container {
    const c = new Container({ label: `Box:${label}` });
    c.addChild(new Graphics().roundRect(0, 0, w, h, 8).fill(color));
    const t = new Text({ text: label, style: { fontFamily: theme.font, fontSize: 14, fontWeight: '700', fill: 0x111111 } });
    t.anchor.set(0.5);
    t.position.set(w / 2, h / 2);
    c.addChild(t);
    Object.assign(c, { layoutWidth: w, layoutHeight: h });
    return c;
}

const COLORS = [0xf5b642, 0x6ea2f8, 0x81c784, 0xf06a67, 0xba68c8, 0x4db6ac, 0xffb74d, 0x9575cd, 0x4fc3f7];

export const layoutStory: Story = {
    id: 'layout',
    name: 'Layout (Stack / Grid / Anchor)',
    group: 'Подреждане',
    create({ log, action }) {
        const view = new Container();
        const title = (t: string) => new Text({ text: t, style: { fontFamily: theme.font, fontSize: 13, fill: theme.muted } });

        // vertical stack with mixed widths
        const vTitle = title('stack – vertical');
        const vItems = [box('A', 120, 34, COLORS[0]), box('B', 70, 34, COLORS[1]), box('C', 160, 34, COLORS[2])];
        const vGroup = new Container();
        vGroup.addChild(...vItems);

        // horizontal stack
        const hTitle = title('stack – horizontal');
        const hItems = [box('1', 50, 50, COLORS[3]), box('2', 50, 30, COLORS[4]), box('3', 50, 70, COLORS[5])];
        const hGroup = new Container();
        hGroup.addChild(...hItems);

        // grid
        const gTitle = title('grid');
        const gItems = COLORS.map((c, i) => box(String(i + 1), 46, 46, c));
        const gGroup = new Container();
        gGroup.addChild(...gItems);

        view.addChild(vTitle, vGroup, hTitle, hGroup, gTitle, gGroup);

        // anchors: little boxes pinned to screen corners / edges
        const pins = new Container();
        const pinDefs: [string, number, number][] = [
            ['↖', 0, 0], ['↑', 0.5, 0], ['↗', 1, 0],
            ['←', 0, 0.5], ['→', 1, 0.5],
            ['↙', 0, 1], ['↓', 0.5, 1], ['↘', 1, 1],
        ];
        const pinBoxes = pinDefs.map(([l]) => box(l, 34, 34, 0x3d5168));
        pins.addChild(...pinBoxes);

        let align: Align = 'start';
        let columns = 3;

        const doLayout = () => {
            const v = stack(vItems, { gap: 6, align });
            const h = stack(hItems, { direction: 'horizontal', gap: 6, align });
            const g = grid(gItems, { columns, gap: 6 });
            stack([vTitle, vGroup, 14, hTitle, hGroup, 14, gTitle, gGroup], { gap: 6 });
            log(`align=${align} · columns=${columns} · sizes ${v.width}×${v.height}, ${h.width}×${h.height}, ${g.width}×${g.height}`);
        };
        doLayout();

        const alignBtn = action('align: start', () => {
            align = align === 'start' ? 'center' : align === 'center' ? 'end' : 'start';
            alignBtn.textContent = `align: ${align}`;
            doLayout();
        });
        const colsBtn = action('колони: 3', () => {
            columns = columns >= 5 ? 2 : columns + 1;
            colsBtn.textContent = `колони: ${columns}`;
            doLayout();
        });

        const root = new Container();
        root.addChild(view, pins);

        return {
            view: root,
            layout(w, h) {
                pinDefs.forEach(([, x, y], i) => anchor(pinBoxes[i], w, h, { x, y, offsetX: (0.5 - x) * 16, offsetY: (0.5 - y) * 16 }));
                const vw = 240;
                view.scale.set(Math.min(1, (w - 120) / vw));
                anchor(view, w, h, { x: 0.5, y: 0.5, size: { width: vw, height: view.height / view.scale.y } });
            },
        };
    },
};
