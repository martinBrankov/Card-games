import { Container, Text } from 'pixi.js';
import { BUTTON_STATES, Button, TextButton, type ButtonVariant } from '../../components/button';
import { playIcon } from '../../components/icons';
import type { Story } from '../types';

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'danger'];
const CELL_W = 104;
const GAP = 10;

const captionStyle = { fontFamily: 'system-ui, sans-serif', fontSize: 13, fill: 0x8b9bab } as const;

/** Every state side by side (states are forced, so hover is visible on a phone too). */
export const buttonStatesStory: Story = {
    id: 'button-states',
    name: 'Button · всички състояния',
    group: 'Контроли',
    create({ log, action }) {
        const view = new Container();
        const buttons: Button[] = [];
        let variantIndex = 0;

        // column headers
        BUTTON_STATES.forEach((state, col) => {
            const t = new Text({ text: state, style: captionStyle });
            t.anchor.set(0.5, 0);
            t.position.set(col * (CELL_W + GAP) + CELL_W / 2, 0);
            view.addChild(t);
        });

        const rows: { title: string; make: () => Button }[] = [
            { title: 'TextButton · active', make: () => new TextButton({ text: 'Играй', width: CELL_W, height: 44 }) },
            { title: 'TextButton · inactive', make: () => new TextButton({ text: 'Играй', width: CELL_W, height: 44, active: false }) },
            { title: 'Button · active', make: () => new Button({ width: 52, height: 52, content: playIcon(20) }) },
            { title: 'Button · inactive', make: () => new Button({ width: 52, height: 52, content: playIcon(20), active: false }) },
        ];

        let y = 28;
        for (const row of rows) {
            const title = new Text({ text: row.title, style: { ...captionStyle, fill: 0xe6edf3 } });
            title.y = y;
            view.addChild(title);
            y += 24;

            let rowH = 0;
            BUTTON_STATES.forEach((state, col) => {
                const b = row.make();
                b.forcedState = state;
                b.eventMode = 'none'; // static preview
                b.position.set(col * (CELL_W + GAP) + (CELL_W - b.buttonWidth) / 2, y);
                rowH = Math.max(rowH, b.buttonHeight);
                buttons.push(b);
                view.addChild(b);
            });
            y += rowH + 22;
        }

        const naturalW = BUTTON_STATES.length * CELL_W + (BUTTON_STATES.length - 1) * GAP;

        const variantBtn = action('Вариант: primary', () => {
            variantIndex = (variantIndex + 1) % VARIANTS.length;
            const v = VARIANTS[variantIndex];
            for (const b of buttons) b.setSkin(v);
            variantBtn.textContent = `Вариант: ${v}`;
            log(`variant = ${v}`);
        });

        return {
            view,
            layout(w, h) {
                const scale = Math.min(1, (w - 24) / naturalW);
                view.scale.set(scale);
                view.position.set(Math.round((w - naturalW * scale) / 2), Math.max(16, Math.round((h - view.height) / 2)));
            },
        };
    },
};
