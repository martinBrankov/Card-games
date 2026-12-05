import { Container } from 'pixi.js';
import { CommunityCards, shuffledDeck } from '../../../components';
import type { Story } from '../types';

/** The shared cards of a poker table: five places that fill up street by street. */
export const communityCardsStory: Story = {
    id: 'community-cards',
    name: 'CommunityCards · общи карти',
    group: 'Карти',
    create({ create, log, action }) {
        const view = new Container();
        const board = create(CommunityCards, { id: 'board', cardWidth: 56 });
        view.addChild(board);
        const deck = shuffledDeck();
        board.output.on('count').subscribe((n) => log(`на масата: ${n}`));
        action('Флоп', () => board.commands.emit('setCards', deck.slice(0, 3)));
        action('Търн', () => board.commands.emit('setCards', deck.slice(0, 4)));
        action('Ривър', () => board.commands.emit('setCards', deck.slice(0, 5)));
        action('Изчисти', () => board.commands.emit('clear'));
        return {
            view,
            layout(w, h) {
                board.position.set(Math.round(w / 2), Math.round(h * 0.4));
            },
        };
    },
};
