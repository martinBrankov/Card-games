/**
 * What the bot-players of the online games do on their turn (bots/decide.mjs): always a legal move, after a human time.
 * Bundled (the bots use the app's rules), so it runs with the app's unit tests: `node app/tools/check/unit.mjs decide`.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deckCards, shuffle } from '../../../app/src/components/base/decks';
import { squareName } from '../../../app/src/game/chess/rules';
import { findMove, initialPosition, legalMoves, makeMove, outcome, positionKey, type Position } from '../../../app/src/game/chess/rules';
import { legalCards, type Contract } from '../../../app/src/game/belot/rules';
import { belotTurn, chessTurn } from '../bots/decide.mjs';
import { makePersona, seeded } from '../bots/personas.mjs';

const personas = Array.from({ length: 4 }, (_, i) => makePersona('test', i));
/** An empty board with these pieces (`wKe1`). */
function board(turn: 'w' | 'b', ...pieces: string[]): Position {
    const start = initialPosition();
    const names = start.board.map((_, square) => squareName(square));
    return { ...start, turn, fullmove: 30, castling: Object.fromEntries(Object.keys(start.castling).map((k) => [k, false])) as never, board: names.map((name) => (pieces.find((p) => p.slice(2) === name)?.slice(0, 2) ?? null) as never) };
}

test('chess: two bot-players play on legal moves, each in 0–20 seconds', () => {
    const random = seeded('chess');
    for (const [white, black] of [[personas[0], personas[1]], [personas[2], personas[3]]]) {
        let position = initialPosition();
        const history = [positionKey(position)];
        let lastMove: unknown = null;
        for (let ply = 0; ply < 10 && !outcome(position, history); ply++) {
            const color = position.turn;
            const answer = chessTurn({ position, color, offer: null, clock: 60_000, lastMove }, color === 'w' ? white : black, random);
            assert.ok(answer.think >= 0 && answer.think <= 20_000, `${answer.think} ms`);
            if (answer.action === 'resign') break;
            const move = findMove(position, answer.from, answer.to);
            assert.ok(move, `${answer.from} → ${answer.to} at ply ${ply}`);
            position = makeMove(position, move);
            history.push(positionKey(position));
            lastMove = move;
        }
        assert.ok(history.length > 5);
    }
});

test('chess: not its turn, a draw offered, a lost game, a game that is over', () => {
    const start = initialPosition();
    const persona = { ...personas[0], draws: 1, resign: 1 };
    const never = () => 0.999;
    const always = () => 0;
    assert.deepEqual(chessTurn({ position: start, color: 'b', offer: null, clock: 60_000 }, persona, never), {});
    assert.notEqual(chessTurn({ position: start, color: 'w', offer: 'w', clock: 60_000 }, persona, always).action, 'draw', 'its own offer');
    const lost = board('b', 'wKe1', 'wQd1', 'wRa1', 'bKe8');
    assert.equal(chessTurn({ position: lost, color: 'b', offer: null, clock: 60_000 }, persona, always).action, 'resign');
    assert.equal(chessTurn({ position: lost, color: 'b', offer: 'w', clock: 60_000 }, persona, always).action, 'draw', 'glad to take a draw');
    assert.notEqual(chessTurn({ position: board('w', 'wKe1', 'wQd1', 'wRa1', 'bKe8'), color: 'w', offer: 'b', clock: 60_000 }, persona, always).action, 'draw', 'winning');
    const mate = board('b', 'wKg6', 'wQg7', 'bKg8');
    assert.equal(legalMoves(mate).length, 0);
    assert.deepEqual(chessTurn({ position: mate, color: 'b', offer: null, clock: 60_000 }, persona, never), {});
});

test('belot: calls only what is allowed, plays only cards that may be played', () => {
    const random = seeded('belot');
    const contract: Contract = { bid: 'H', bidder: 'south', multiplier: 1 };
    for (let deal = 0; deal < 60; deal++) {
        const deck = shuffle(deckCards('7-A'), random);
        const hands = { south: deck.slice(0, 8), east: deck.slice(8, 16) };
        const persona = personas[deal % personas.length];
        const bids = deal % 2 ? (['PASS', 'S', 'NT', 'AT'] as const) : (['PASS'] as const);
        const call = belotTurn({ phase: 'bidding', hand: hands.south.slice(0, 5), bids, contract: null, calls: [] }, persona, random);
        assert.ok(call.action === 'bid' && (bids as readonly string[]).includes(call.call), call.call);
        const trick = deal % 3 ? [{ seat: 'east' as const, card: hands.east[0] }] : [];
        const playable = legalCards(hands.south, trick, contract, 'south');
        const play = belotTurn({ phase: 'playing', hand: hands.south, playable, trick, contract, played: trick.map((p) => p.card) }, persona, random);
        assert.ok(play.action === 'play' && playable.includes(play.card));
        assert.ok(play.think >= 0 && play.think <= 20_000);
    }
    assert.deepEqual(belotTurn({ phase: 'playing', playable: [] }, personas[0], random), {});
    assert.deepEqual(belotTurn({ phase: 'dealing' }, personas[0], random), {});
});
