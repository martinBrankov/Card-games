import type { Pair, Standing } from '../rules';

/**
 * Messages of „Съзвучия“ (client → server requests, server → client pushes).
 *
 *   room:list                         → RoomInfo[]           (rooms waiting for players)
 *   room:create  { name }             → Joined               (you are the host)
 *   room:join    { code, name }       → Joined
 *   room:resume  { token }            → Joined               (after a reload / lost connection)
 *   room:leave                        → {}
 *   room:bot                          → {}                   (host: add a bot player)
 *   room:start                        → {}                   (host, 3–6 players)
 *   game:clues   { round, cards, clues } → {}               (leader: two cards and two clues)
 *   game:guess   { round, cards }     → {}                   (everyone else: one card per clue)
 *   ping                              → { now }
 *
 *   push game:view  View              after every change, built for the receiver
 *
 * Failed requests reply with `error` = one of ErrorCode.
 */
export type ErrorCode =
    | 'badRequest'
    | 'badName'
    | 'notFound'
    | 'full'
    | 'started'
    | 'expired'
    | 'notInRoom'
    | 'notHost'
    | 'tooFew'
    | 'phase'
    | 'stale'
    | 'notYourTurn'
    | 'badCards'
    | 'badClue'
    | 'already';

export type Phase = 'lobby' | 'clue' | 'guess' | 'reveal' | 'over';

export interface RoomInfo {
    code: string;
    name: string;
    players: number;
    maxPlayers: number;
}

export interface Joined {
    code: string;
    /** Keep it to get the seat back after a reload (`room:resume`). */
    token: string;
    player: string;
}

export interface PlayerView {
    id: string;
    name: string;
    score: number;
    connected: boolean;
    bot: boolean;
}

/** What was shown at the end of a round. */
export interface RevealView {
    round: number;
    leader: string;
    /** null = the leader gave no clues in time (no points). */
    target: Pair | null;
    clues: readonly [string, string] | null;
    /** Every answer (null = none in time). */
    guesses: Record<string, Pair | null>;
    gains: Record<string, number>;
}

/**
 * The game as one player may see it. The target pair and the other players' answers are
 * only in `reveal`; before that `mine` is only the receiver's own confirmed choice.
 */
export interface View {
    code: string;
    name: string;
    phase: Phase;
    you: string;
    host: string;
    players: PlayerView[];
    round: number;
    rounds: number;
    leader: string | null;
    /** The 6 cards of the round (lobby: empty). */
    table: string[];
    /** Visible to everyone once the leader confirmed. */
    clues: readonly [string, string] | null;
    /** Your own confirmed pair (leader: the target, others: the answer), or null. */
    mine: Pair | null;
    /** Players who confirmed in this phase (no picks). */
    confirmed: string[];
    /** ms left in the phase when the view was sent; null = no limit. */
    remaining: number | null;
    reveal: RevealView | null;
    /** Points of every finished round, in order (so a reloaded page can rebuild the score table). */
    history: Record<string, number>[];
    /** Final ranking (phase over). */
    standings: Standing[] | null;
    /** Server time of this view (ms). */
    now: number;
}

export interface CluesRequest {
    round: number;
    cards: Pair;
    clues: [string, string];
}

export interface GuessRequest {
    round: number;
    cards: Pair;
}
