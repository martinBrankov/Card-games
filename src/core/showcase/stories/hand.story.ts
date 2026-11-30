import { Container } from 'pixi.js';
import { CardPile, CardTable, Hand, shuffledDeck } from '../../../components';
import { wait, type CardData, type Rank } from '../../../elements';
import type { Story } from '../types';

const BELOT: Rank[] = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const code = (c: CardData) => `${c.rank}${c.suit}`;

/**
 * Four components that never touch each other. The story (core) wires their signals:
 * deck `drawn` → hand `add` · hand `play` → table `place` · table `collected` → discard `receive`.
 */
export const handStory: Story = {
    id: 'hand',
    name: 'Hand · Deck · анимации',
    group: 'Карти',
    create({ create, log, action }) {
        const view = new Container();
        const deck = create(CardPile, { id: 'deck', cards: shuffledDeck(BELOT), cardWidth: 70, texts: { label: 'Тесте' } });
        const discard = create(CardPile, { id: 'discard', faceUp: true, cardWidth: 70, texts: { label: 'Изиграни' } });
        const table = create(CardTable, { id: 'table', cardWidth: 80, texts: { hint: 'Плъзни карта нагоре, за да я изиграеш' } });
        const hand = create(Hand, { id: 'hand', cardWidth: 80 });
        view.addChild(table, deck, discard, hand);

        // ---- wiring (signals only)
        deck.output.on('drawn').subscribe(({ card, from }) => hand.commands.emit('add', { card, from, flip: true }));
        deck.output.on('empty').subscribe(() => log('тестето е празно'));
        hand.output.on('play').subscribe(({ card, from, rotation }) => {
            table.commands.emit('place', { card, from, rotation });
            log(`изигра ${code(card)}`);
        });
        hand.output.on('select').subscribe((cards) => log(cards.length ? `избрана: ${cards.map(code).join(' ')}` : 'няма избрана'));
        hand.output.on('reorder').subscribe((cards) => log(`подредба: ${cards.map(code).join(' ')}`));
        table.output.on('collected').subscribe((cards) =>
            cards.forEach(({ card, from }, i) => discard.commands.emit('receive', { card, from, delay: i * 50 })),
        );

        let busy = false;
        const once = (fn: () => Promise<void>) => async () => {
            if (busy) return;
            busy = true;
            try {
                await fn();
            } finally {
                busy = false;
            }
        };
        action('Раздай 8', once(async () => {
            for (let k = 0; k < 8 && deck.count > 0; k++) {
                deck.commands.emit('draw');
                await wait(90);
            }
        }));
        action('Изиграй избраната', () => hand.commands.emit('playSelected'));
        action('Събери', () => table.commands.emit('collect'));
        action('Нова игра', () => {
            hand.commands.emit('setCards', []);
            table.commands.emit('clear');
            discard.commands.emit('setCards', []);
            deck.commands.emit('setCards', shuffledDeck(BELOT));
            log('ново тесте (32 карти)');
        });

        return {
            view,
            layout(w, h) {
                const handW = Math.min(420, w - 16);
                hand.commands.emit('setMaxWidth', handW);
                hand.position.set(Math.round((w - handW) / 2), h - hand.layoutHeight - 8);
                const topY = 24 + deck.cardHeight / 2;
                deck.position.set(Math.round(w / 2 - 70), topY);
                discard.position.set(Math.round(w / 2 + 70), topY);
                const tableTop = topY + deck.cardHeight / 2 + 40;
                const th = Math.max(80, hand.y - tableTop - 10);
                table.commands.emit('setSize', { width: Math.min(300, w - 40), height: th });
                table.position.set(Math.round(w / 2), Math.round(tableTop + th / 2));
            },
        };
    },
};
