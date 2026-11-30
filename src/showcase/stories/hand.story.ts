import { Container, Graphics, Text } from 'pixi.js';
import { Hand } from '../../components/cards/Hand';
import { CardPile } from '../../components/cards/CardPile';
import { gather, moveTo, wait } from '../../components/cards/motion';
import type { PlayingCard, Rank } from '../../components/PlayingCard';
import { theme } from '../../components/theme';
import type { Story } from '../types';

const BELOT_RANKS: Rank[] = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

export const handStory: Story = {
    id: 'hand',
    name: 'Hand · Deck · анимации',
    group: 'Карти',
    create({ log, action }) {
        const view = new Container();

        const deck = new CardPile({ cards: CardPile.shuffledDeck(BELOT_RANKS), label: 'Тесте', cardWidth: 70 });
        const discard = new CardPile({ faceUp: true, label: 'Изиграни', cardWidth: 70 });

        // table area in the middle where played cards land
        const table = new Container({ label: 'Table' });
        const tableBg = new Graphics();
        const tableHint = new Text({ text: 'Плъзни карта нагоре, за да я изиграеш', style: { fontFamily: theme.font, fontSize: 13, fill: theme.muted } });
        tableHint.anchor.set(0.5);
        table.addChild(tableBg, tableHint);
        const played: PlayingCard[] = [];

        const hand = new Hand({
            cardWidth: 80,
            onSelect: (sel) => log(sel.length ? `избрана: ${sel.map((c) => c.card.rank + c.card.suit).join(' ')}` : 'няма избрана'),
            onReorder: (cards) => log(`подредба: ${cards.map((c) => c.card.rank + c.card.suit).join(' ')}`),
            onPlay: (card) => {
                playToTable(card);
                log(`изигра ${card.card.rank}${card.card.suit}`);
            },
        });

        const playToTable = (card: PlayingCard) => {
            const i = played.length;
            played.push(card);
            tableHint.visible = false;
            const spread = Math.min(4, played.length);
            void moveTo(card, table, { x: (i % 4 - (spread - 1) / 2) * 26, y: (Math.random() - 0.5) * 10 }, { rotation: (Math.random() - 0.5) * 0.4, scale: 0.85, duration: 300 });
        };

        view.addChild(table, deck, discard, hand);

        let busy = false;
        const guard = (fn: () => Promise<void>) => async () => {
            if (busy) return;
            busy = true;
            try {
                await fn();
            } finally {
                busy = false;
            }
        };

        action(
            'Раздай 8',
            guard(async () => {
                for (let k = 0; k < 8; k++) {
                    const card = deck.draw();
                    if (!card) break;
                    hand.add(card, { flip: true });
                    await wait(90);
                }
                log(`в ръката: ${hand.cards.length}, в тестето: ${deck.count}`);
            }),
        );
        action('Изиграй избраната', () => {
            const sel = hand.selected[0];
            if (!sel) return log('първо избери карта');
            hand.remove(sel);
            playToTable(sel);
        });
        action(
            'Събери',
            guard(async () => {
                if (!played.length) return;
                const cards = played.splice(0);
                // gather in the middle, then into the discard pile
                await gather(cards, table, { x: 0, y: 0 }, { duration: 200, stagger: 40, rotation: 0 });
                await Promise.all(cards.map((c, i) => discard.receive(c, { delay: i * 50 })));
                tableHint.visible = true;
                log(`изиграни: ${discard.count}`);
            }),
        );
        action(
            'Нова игра',
            guard(async () => {
                const back = [...hand.cards];
                for (const c of back) hand.remove(c);
                await Promise.all([...back, ...played.splice(0)].map((c, i) => deck.receive(c, { delay: i * 30 })));
                deck.setCards(CardPile.shuffledDeck(BELOT_RANKS));
                discard.setCards([]);
                tableHint.visible = true;
                log('ново тесте (32 карти)');
            }),
        );

        return {
            view,
            layout(w, h) {
                const handW = Math.min(420, w - 16);
                hand.setMaxWidth(handW);
                hand.position.set(Math.round((w - handW) / 2), h - hand.layoutHeight - 8);
                const topY = 24 + deck.cardHeight / 2;
                deck.position.set(Math.round(w / 2 - 70), topY);
                discard.position.set(Math.round(w / 2 + 70), topY);
                const tableY = (topY + deck.cardHeight / 2 + 30 + hand.y) / 2;
                table.position.set(Math.round(w / 2), Math.round(tableY));
                const tw = Math.min(300, w - 40);
                const th = Math.max(80, hand.y - (topY + deck.cardHeight / 2 + 40) - 10);
                tableBg.clear().roundRect(-tw / 2, -th / 2, tw, th, 16).fill({ color: 0x1b5e3a, alpha: 0.35 }).stroke({ width: 1.5, color: 0x2e7d4f, alpha: 0.6 });
            },
        };
    },
};
