import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TrickHistory, deckCards } from '../../../src/components';
import { PlayingCard } from '../../../src/elements';

test('Santase keeps pairs across openings, updates while open and clears on a new deal', () => {
    const view = new TrickHistory();
    const deck = deckCards('9-A');
    const faces = () => view.children.flatMap(child => child.children.filter(item => item instanceof PlayingCard));
    try {
        view.commands.emit('open');
        assert.equal(faces().length, 0);
        view.commands.emit('add', { cards: deck.slice(0, 2), points: 11 });
        assert.equal(faces().length, 2);
        view.visible = false;
        view.commands.emit('add', { cards: deck.slice(2, 4), points: 8 });
        view.commands.emit('open');
        assert.equal(faces().length, 4);
        view.commands.emit('reset');
        assert.equal(view.visible, false);
        view.commands.emit('open');
        assert.equal(faces().length, 0);
    } finally {
        view.destroy({ children: true });
    }
});
