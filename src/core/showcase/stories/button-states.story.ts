import { Container } from 'pixi.js';
import { Button, CONTROL_STATES, Label, type ButtonVariant } from '../../../elements';
import type { Story } from '../types';

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'danger'];
const CELL_W = 104;
const GAP = 10;

/** Every state side by side (forced, so hover is visible on a phone too). */
export const buttonStatesStory: Story = {
    id: 'button-states',
    name: 'Button · всички състояния',
    group: 'Контроли',
    create({ create, log, action }) {
        const view = new Container();
        const buttons: Button[] = [];
        const caption = (text: string, color: number | null = 0x8b9bab) => create(Label, { texts: { text }, size: 13, color });

        CONTROL_STATES.forEach((state, col) => {
            const t = caption(state);
            t.configure({ anchorX: 0.5 });
            t.position.set(col * (CELL_W + GAP) + CELL_W / 2, 0);
            view.addChild(t);
        });

        const rows: { title: string; settings: object }[] = [
            { title: 'Button с текст · active', settings: { texts: { label: 'Играй' }, width: CELL_W, height: 44 } },
            { title: 'Button с текст · inactive', settings: { texts: { label: 'Играй' }, width: CELL_W, height: 44, active: false } },
            { title: 'Button с икона · active', settings: { icon: 'play', width: 52, height: 52 } },
            { title: 'Button с икона · inactive', settings: { icon: 'play', width: 52, height: 52, active: false } },
        ];

        let y = 28;
        for (const row of rows) {
            const title = caption(row.title, null);
            title.y = y;
            view.addChild(title);
            y += 24;
            CONTROL_STATES.forEach((state, col) => {
                const b = create(Button, row.settings);
                b.commands.emit('forceState', state);
                b.eventMode = 'none';
                b.position.set(col * (CELL_W + GAP) + (CELL_W - b.buttonWidth) / 2, y);
                buttons.push(b);
                view.addChild(b);
            });
            y += 52 + 22;
        }
        const naturalW = CONTROL_STATES.length * CELL_W + (CONTROL_STATES.length - 1) * GAP;

        let variant = 0;
        const variantBtn = action('Вариант: primary', () => {
            variant = (variant + 1) % VARIANTS.length;
            buttons.forEach((b) => b.commands.emit('setVariant', VARIANTS[variant]));
            variantBtn.textContent = `Вариант: ${VARIANTS[variant]}`;
            log(`variant = ${VARIANTS[variant]}`);
        });

        return {
            view,
            layout(w, h) {
                const scale = Math.min(1, (w - 24) / naturalW);
                view.scale.set(scale);
                view.position.set(Math.round((w - naturalW * scale) / 2), Math.max(16, Math.round((h - y * scale) / 2)));
            },
        };
    },
};
