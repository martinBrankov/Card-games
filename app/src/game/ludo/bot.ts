import { HOME, PLAYERS, YARD, legalMoves, onTrack, startField, trackField, type LudoMove } from './rules';

/** How many other players' pieces could reach this track field with one roll. */
export function threats(pieces: number[][], player: number, field: number): number {
    let n = 0;
    for (let p = 0; p < PLAYERS; p++) {
        if (p === player) continue;
        for (const progress of pieces[p]) {
            if (onTrack(progress)) {
                const distance = (field - trackField(p, progress) + 40) % 40;
                if (distance >= 1 && distance <= 6 && progress + distance < HOME) n++;
            } else if (progress === YARD && field === startField(p)) {
                n++; // they come out with a 6 right onto it
            }
        }
    }
    return n;
}

/** A move's value for the bot: take, come out, get home, run from danger, don't stop in danger, go forward. */
export function score(pieces: number[][], move: LudoMove): number {
    const { player, from, to } = move;
    let s = to * 0.5;
    if (move.captures) s += 60;
    if (from === YARD) s += 45;
    if (to >= HOME) s += 40;
    if (onTrack(from) && from !== YARD && threats(pieces, player, trackField(player, from)) > 0) s += 25;
    if (onTrack(to)) s -= threats(pieces, player, trackField(player, to)) * 20;
    if (from === 0 && pieces[player].includes(YARD)) s += 10; // free the start field for the next piece
    return s;
}

/** The bot's move for a roll (ties broken at random). */
export function chooseMove(pieces: number[][], player: number, value: number, random: () => number = Math.random): LudoMove | null {
    const moves = legalMoves(pieces, player, value);
    if (!moves.length) return null;
    const scored = moves.map((m) => ({ m, s: score(pieces, m) }));
    const best = Math.max(...scored.map((x) => x.s));
    const top = scored.filter((x) => x.s === best);
    return top[Math.floor(random() * top.length)].m;
}
