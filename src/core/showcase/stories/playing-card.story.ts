import { Container } from 'pixi.js';
import { PlayingCard, RANKS, SUITS, cardCode } from '../../../elements';
import type { Story } from '../types';

export const playingCardStory: Story = {
    id: 'playing-card',
    name: 'PlayingCard',
    group: 'Карти',
    create({ create, log, action }) {
        const view = new Container();
        const cards = [
            create(PlayingCard, { id: 'card-1', card: { rank: 'A', suit: 'S' } }),
            create(PlayingCard, { id: 'card-2', card: { rank: 'Q', suit: 'H' } }),
            create(PlayingCard, { id: 'card-3', card: { rank: '10', suit: 'D' } }),
            create(PlayingCard, { id: 'card-4', card: { rank: '7', suit: 'C' }, faceUp: false }),
        ];
        const selected = new Set<PlayingCard>();
        cards.forEach((card) => {
            view.addChild(card);
            card.output.on('tap').subscribe((c) => {
                const on = !selected.has(card);
                if (on) selected.add(card);
                else selected.delete(card);
                card.commands.emit('setSelected', on);
                log(`${cardCode(c)} selected = ${on}`);
            });
        });

        action('Обърни всички', () => cards.forEach((c) => c.commands.emit('flip')));
        action('Случайни', () =>
            cards.forEach((c) => c.commands.emit('setCard', { rank: RANKS[Math.floor(Math.random() * RANKS.length)], suit: SUITS[Math.floor(Math.random() * SUITS.length)] })),
        );

        return {
            view,
            layout(w, h) {
                const cw = cards[0].cardWidth;
                const ch = cards[0].cardHeight;
                const gap = 24;
                const perRow = w >= cw * 4 + gap * 5 ? 4 : 2;
                const rows = Math.ceil(cards.length / perRow);
                const totalW = perRow * cw + (perRow - 1) * gap;
                const totalH = rows * ch + (rows - 1) * gap;
                cards.forEach((card, i) => card.position.set((i % perRow) * (cw + gap) + cw / 2, Math.floor(i / perRow) * (ch + gap) + ch / 2));
                view.position.set(Math.round((w - totalW) / 2), Math.round((h - totalH) / 2));
            },
        };
    },
};
