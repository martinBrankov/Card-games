import { Container, Text } from 'pixi.js';
import { Chip, ChipStack, chipsFor } from '../../components/cards/Chips';
import { moveTo, wait } from '../../components/cards/motion';
import { theme } from '../../components/theme';
import type { Story } from '../types';

export const chipsStory: Story = {
    id: 'chips',
    name: 'Chips · залог',
    group: 'Карти',
    create({ log, action }) {
        const view = new Container();
        const fly = new Container({ label: 'flyingChips' }); // above everything in this story

        const player = new ChipStack({ amount: 1000 });
        const pot = new ChipStack({ amount: 0, chipSize: 40 });
        const pLabel = new Text({ text: 'Ти', style: { fontFamily: theme.font, fontSize: 14, fill: theme.muted } });
        const potLabel = new Text({ text: 'Пот', style: { fontFamily: theme.font, fontSize: 14, fill: theme.muted } });
        pLabel.anchor.set(0.5);
        potLabel.anchor.set(0.5);

        // all denominations in a row
        const legend = new Container();
        [1, 5, 25, 100, 500].forEach((v, i) => {
            const c = new Chip(v, 44);
            c.x = i * 54;
            legend.addChild(c);
        });

        view.addChild(legend, potLabel, pot, pLabel, player, fly);

        /** Chips fly from one stack to the other, then the amounts update. */
        const transfer = async (from: ChipStack, to: ChipStack, amount: number) => {
            amount = Math.min(amount, from.amount);
            if (amount <= 0) return;
            from.amount -= amount;
            const chips = chipsFor(amount).slice(0, 8);
            const start = fly.toLocal(from.topPoint());
            const end = fly.toLocal(to.topPoint());
            await Promise.all(
                chips.map(async (d, i) => {
                    const chip = new Chip(d.value, 36);
                    chip.scale.y = 0.62;
                    chip.position.set(start.x + (Math.random() - 0.5) * 10, start.y);
                    fly.addChild(chip);
                    await moveTo(chip, fly, { x: end.x + (Math.random() - 0.5) * 16, y: end.y + (Math.random() - 0.5) * 6 }, { delay: i * 50, duration: 380 });
                    chip.destroy({ children: true });
                }),
            );
            to.amount += amount;
        };

        let busy = false;
        const bet = (n: number) => async () => {
            if (busy) return;
            busy = true;
            await transfer(player, pot, n);
            log(`залог ${n} → пот ${pot.amount}`);
            busy = false;
        };
        action('Залог 25', bet(25));
        action('Залог 100', bet(100));
        action('All-in', async () => {
            await bet(player.amount)();
        });
        action('Вземи пота', async () => {
            if (busy) return;
            busy = true;
            await wait(50);
            await transfer(pot, player, pot.amount);
            log(`спечели! общо ${player.amount}`);
            busy = false;
        });

        return {
            view,
            layout(w, h) {
                legend.position.set(Math.round(w / 2 - 108), 60);
                pot.position.set(Math.round(w / 2), Math.round(h * 0.42));
                potLabel.position.set(Math.round(w / 2), Math.round(h * 0.42) - 70);
                player.position.set(Math.round(w / 2), Math.round(h * 0.8));
                pLabel.position.set(Math.round(w / 2), Math.round(h * 0.8) - 60);
            },
        };
    },
};
