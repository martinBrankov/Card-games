import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Hand, deckCards, defaultComponentContext } from '../../../src/components';

test('3-5-8 exposes more of each card as the fan empties without clipping the ends', () => {
    const ctx = defaultComponentContext();
    const theme = { ...ctx.theme, look: { ...ctx.theme.look, tableLayout: true } };
    let previous = 0;
    for (const count of [16, 12, 8]) {
        const hand = new Hand({ maxWidth: 390, cardWidth: 60, fanLimit: 72, fan: 12, arc: 12,
            fullFan: { count: 16, spread: 0.33 } }, { ...ctx, theme });
        try {
            hand.commands.emit('setCards', deckCards('full').slice(0, count));
            const [first, second] = hand.children;
            const width = 60 * first.scale.x;
            const exposed = (second.x - first.x) / width;
            assert.ok(width >= 60 && exposed > previous);
            assert.ok(hand.getLocalBounds().minX >= 0 && hand.getLocalBounds().maxX <= hand.layoutWidth);
            previous = exposed;
        } finally {
            hand.destroy({ children: true });
        }
    }
});
