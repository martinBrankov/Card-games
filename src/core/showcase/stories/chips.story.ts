import { Container } from 'pixi.js';
import { ChipStack } from '../../../components';
import { Chip, Label } from '../../../elements';
import type { Story } from '../types';

/** Stacks don't know each other: `gave` from one becomes `receive` on the other (wired here). */
export const chipsStory: Story = {
    id: 'chips',
    name: 'Chips · залог',
    group: 'Карти',
    create({ create, log, action }) {
        const view = new Container();
        const player = create(ChipStack, { id: 'player-chips', amount: 1000 });
        const pot = create(ChipStack, { id: 'pot', amount: 0, chipSize: 40 });
        const youLabel = create(Label, { texts: { text: 'Ти' }, size: 14, color: 0x8b9bab, anchorX: 0.5, anchorY: 0.5 });
        const potLabel = create(Label, { texts: { text: 'Пот' }, size: 14, color: 0x8b9bab, anchorX: 0.5, anchorY: 0.5 });
        const legend = new Container();
        [1, 5, 25, 100, 500].forEach((value, i) => {
            const chip = create(Chip, { value, size: 44 });
            chip.x = i * 54;
            legend.addChild(chip);
        });
        view.addChild(legend, potLabel, pot, youLabel, player);

        player.output.on('gave').subscribe(({ amount, from }) => pot.commands.emit('receive', { amount, from }));
        pot.output.on('gave').subscribe(({ amount, from }) => player.commands.emit('receive', { amount, from }));
        pot.output.on('change').subscribe((v) => log(`пот: ${v}`));

        action('Залог 25', () => player.commands.emit('give', 25));
        action('Залог 100', () => player.commands.emit('give', 100));
        action('All-in', () => player.commands.emit('give', player.value));
        action('Вземи пота', () => pot.commands.emit('give', pot.value));

        return {
            view,
            layout(w, h) {
                legend.position.set(Math.round(w / 2 - 108), 60);
                pot.position.set(Math.round(w / 2), Math.round(h * 0.42));
                potLabel.position.set(Math.round(w / 2), Math.round(h * 0.42) - 70);
                player.position.set(Math.round(w / 2), Math.round(h * 0.8));
                youLabel.position.set(Math.round(w / 2), Math.round(h * 0.8) - 60);
            },
        };
    },
};
