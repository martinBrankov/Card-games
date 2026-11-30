import { Container } from 'pixi.js';
import { PlayingCard, RANKS, SUITS, type CardData } from '../../components/PlayingCard';
import type { Story } from '../types';

function randomCard(): CardData {
    return {
        rank: RANKS[Math.floor(Math.random() * RANKS.length)],
        suit: SUITS[Math.floor(Math.random() * SUITS.length)],
    };
}

export const playingCardStory: Story = {
    id: 'playing-card',
    name: 'PlayingCard',
    group: 'Карти',
    create({ log, action }) {
        const view = new Container();

        const cards = [
            new PlayingCard({ rank: 'A', suit: 'S' }),
            new PlayingCard({ rank: 'Q', suit: 'H' }),
            new PlayingCard({ rank: '10', suit: 'D' }),
            new PlayingCard({ rank: '7', suit: 'C', faceUp: false }),
        ];

        for (const card of cards) {
            card.onTap = (c) => {
                c.selected = !c.selected;
                log(`${c.card.rank}${c.card.suit} selected = ${c.selected}`);
            };
            view.addChild(card);
        }

        action('Обърни всички', async () => {
            await Promise.all(cards.map((c) => c.flip()));
            log('flip');
        });
        action('Случайни', () => {
            for (const c of cards) c.setCard(randomCard());
            log(cards.map((c) => c.card.rank + c.card.suit).join(' '));
        });

        return {
            view,
            layout(w, h) {
                // 2×2 grid on narrow screens, one row on wide ones
                const cw = cards[0].cardWidth;
                const ch = cards[0].cardHeight;
                const gap = 24;
                const perRow = w >= cw * 4 + gap * 5 ? 4 : 2;
                const rows = Math.ceil(cards.length / perRow);
                const totalW = perRow * cw + (perRow - 1) * gap;
                const totalH = rows * ch + (rows - 1) * gap;
                cards.forEach((card, i) => {
                    const col = i % perRow;
                    const row = Math.floor(i / perRow);
                    card.position.set(col * (cw + gap) + cw / 2, row * (ch + gap) + ch / 2);
                });
                view.position.set(Math.round((w - totalW) / 2), Math.round((h - totalH) / 2));
            },
        };
    },
};
