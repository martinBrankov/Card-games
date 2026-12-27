import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overlappingSlots } from '../../../src/components';
import { PlayingCard } from '../../../src/elements';

test('rotated central cards fit between the seats, hints and scores', () => {
    for (const [width, seats, spread, halfWidth, halfHeight] of [
        [84, ['south', 'west', 'north', 'east'], 1, 115, 110],
        [84, ['south', 'west', 'east'], 1, 110, 100],
        [78, ['south', 'west', 'north', 'east'], 0.62, 112, 80],
    ] as const) {
        const height = Math.round(width * PlayingCard.RATIO);
        for (const { x, y, rotation = 0 } of Object.values(overlappingSlots(width, seats, spread))) {
            const cos = Math.abs(Math.cos(rotation)), sin = Math.abs(Math.sin(rotation));
            assert.ok(Math.abs(x) + (width * cos + height * sin) / 2 < halfWidth);
            assert.ok(Math.abs(y) + (height * cos + width * sin) / 2 < halfHeight);
        }
    }
});
