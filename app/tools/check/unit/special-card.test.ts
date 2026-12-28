import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Container, Sprite, Texture } from 'pixi.js';
import { defaultContext, PlayingCard } from '../../../src/elements';
import type { CardTheme } from '../../../src/elements/base/look';

test('Black Peter keeps its own face while an ordinary two of spades uses the table deck', () => {
    const context = defaultContext();
    const table = { deck: new Map<string, Texture>([['2S', Texture.WHITE]]) } as CardTheme;
    const theme = { ...context.theme, look: { ...context.theme.look, table } };
    const textures = (node: Container): Texture[] => node instanceof Sprite ? [node.texture] : node.children.flatMap(textures);
    for (const special of [true, false]) {
        const card = new PlayingCard({
            card: { rank: '2', suit: 'S' },
            assets: special ? { specialFaces: { '2S': Texture.EMPTY } } : {},
        }, { ...context, theme });
        assert.deepEqual(textures(card), [special ? Texture.EMPTY : Texture.WHITE]);
        card.destroy({ children: true });
    }
});
