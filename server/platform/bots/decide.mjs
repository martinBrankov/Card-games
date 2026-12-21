// What a persona does on its turn, and after how long: the game's own bot finds the moves, the persona's skill picks
// among them like a person would (think.mjs `chooseLikePerson`), its habits give the thinking time. Bundled with the
// bots' service (it imports the app's rules).
import { acceptsDraw, rankMoves } from '../../../app/src/game/chess/bot.ts';
import { inCheck } from '../../../app/src/game/chess/rules.ts';
import { chooseCall, chooseCard } from '../../../app/src/game/belot/bot.ts';
import { gameOf } from './personas.mjs';
import { belotThink, chessThink, chooseLikePerson, pause } from './think.mjs';

/** Search depth by skill: weak players see one move ahead, strong ones three. */
const depthFor = (skill) => (skill < 0.35 ? 1 : skill < 0.75 ? 2 : 3);

/**
 * A persona's answer at chess. `view`: `position`, `color` (its side), `offer` (a draw offered by), `clock` (ms left of this move),
 * `lastMove`. Returns `{ action, from, to, think }`, `{ action: 'draw' | 'resign', think }` or `{}` (nothing to do).
 */
export function chessTurn(view, persona, random = Math.random) {
    const { position, color, offer, clock, lastMove } = view;
    const skill = gameOf(persona, 'chess')?.skill ?? 0.5;
    if (offer && offer !== color && acceptsDraw(position, color) && random() < (persona.draws ?? 0.6)) {
        return { action: 'draw', think: pause(random, 1500, 5000) };
    }
    if (position.turn !== color) return {};
    const ranked = rankMoves(position, depthFor(skill));
    if (!ranked.length) return {};
    const best = ranked[0].score;
    // A lost game (a queen down or worse, past the opening): some people resign rather than play on.
    if (best < -800 && position.fullmove > 12 && random() < (persona.resign ?? 0.5) * 0.3) return { action: 'resign', think: pause(random, 2000, 7000) };
    const { move } = chooseLikePerson(ranked, skill, random);
    const think = chessThink({
        legal: ranked.length,
        captures: ranked.filter((m) => m.move.captured).length,
        check: inCheck(position),
        close: ranked.filter((m) => m.score >= best - 40).length,
        spread: ranked.length > 1 ? best - ranked[1].score : 1000,
        fullmove: position.fullmove,
        clock,
        recapture: !!lastMove?.captured && ranked[0].move.to === lastMove.to,
    }, persona, random);
    return { action: 'move', from: move.from, to: move.to, think };
}

/**
 * A persona's answer at Belot (the table seen from its seat, `south`): a call or a card, after its thinking time.
 * Weaker players now and then play another legal card.
 */
export function belotTurn(view, persona, random = Math.random) {
    const skill = gameOf(persona, 'belot')?.skill ?? 0.5;
    const state = { ...view, seat: 'south' };
    if (view.phase === 'bidding') {
        return { action: 'bid', call: chooseCall({ ...state, legal: view.bids }), think: belotThink({ options: view.bids.length, bidding: true }, persona, random) };
    }
    if (view.phase !== 'playing' || !view.playable?.length) return {};
    const slip = view.playable.length > 1 && random() < (1 - skill) * 0.22;
    const card = slip ? view.playable[Math.floor(random() * view.playable.length)] : chooseCard({ ...state, legal: view.playable });
    return { action: 'play', card, think: belotThink({ options: view.playable.length, leads: !view.trick?.length }, persona, random) };
}
