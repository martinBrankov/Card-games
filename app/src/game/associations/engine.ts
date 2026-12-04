/**
 * „Съзвучия“ – the authoritative rules engine, shared by the WebSocket server (`server/associations`)
 * and the offline session of the game. It is plain, dependency-free, erasable TypeScript
 * (no enums, no imports) so that Node can load this very file next to the browser bundle.
 *
 * A room holds all secrets (the target pair, other players' answers). Clients only ever get
 * `viewFor(room, playerId, now)`, which hides everything the receiver must not know yet.
 * Time is passed in (`now`, ms) so tests and the server use the same code.
 */

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
export const DECK_SIZE = 12;
export const TABLE_SIZE = 6;
export const HINT_MAX = 60;
export const NAME_MAX = 20;
/** Phase lengths in ms. */
export const HINT_TIME = 60_000;
export const GUESS_TIME = 45_000;
export const REVEAL_TIME = 8_000;

export type Phase = 'lobby' | 'hints' | 'guess' | 'reveal' | 'final';
export type Pair = [number, number];
export type HintPair = [string, string];

export interface Player {
    id: string;
    name: string;
    /** Secret session token: the only proof of identity after a reload. */
    token: string;
    connected: boolean;
}

/** Why a round ended: everybody played / the timer ran out. */
export type RoundEnd = 'played' | 'hintTimeout' | 'guessTimeout';

export interface RoundResult {
    /** null when the leader missed the hint deadline. */
    target: Pair | null;
    hints: HintPair | null;
    answers: Record<string, Pair>;
    gains: Record<string, number>;
    end: RoundEnd;
}

export interface Room {
    code: string;
    hostId: string;
    players: Player[];
    phase: Phase;
    /** Index of the current round (0-based). */
    round: number;
    /** Leader ids by round = join order. Fixed at start. */
    order: string[];
    /** Shuffled deck of 12 card ids; two consecutive tables of 6 are taken from it. */
    deck: number[];
    deckPos: number;
    table: number[];
    hints: HintPair | null;
    target: Pair | null;
    answers: Record<string, Pair>;
    /** Absolute ms when the current phase ends (null in lobby / final). */
    deadline: number | null;
    scores: Record<string, number>;
    result: RoundResult | null;
    random: () => number;
    /** Bumped on every state change so clients can ignore stale views. */
    revision: number;
}

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export const ERRORS = {
    full: 'Стаята е пълна (най-много 6 играчи).',
    started: 'Партията вече е започнала.',
    notFound: 'Стаята не е намерена или е изтекла.',
    badName: 'Въведи име (1–20 знака).',
    badToken: 'Сесията е изгубена. Върни се в лобито.',
    notHost: 'Само домакинът започва партията.',
    tooFew: 'Трябват поне 3 свързани играчи.',
    wrongPhase: 'Невалидна фаза за този ход.',
    stale: 'Остарял ход: рундът е друг.',
    notLeader: 'Само водещият дава подсказки.',
    isLeader: 'Водещият не познава.',
    badCards: 'Изберете две различни карти от масата.',
    badHint: 'Подсказката е 1–60 знака.',
    already: 'Ходът вече е потвърден.',
    unknown: 'Непознат играч.',
} as const;

// ---------------------------------------------------------------- helpers

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
    const a = items.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

const cleanName = (name: unknown): string => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '');
const isCard = (n: unknown, table: number[]): n is number => typeof n === 'number' && Number.isInteger(n) && table.includes(n);

/** A valid pair: two different cards that are on the table. */
export function validPair(cards: unknown, table: number[]): cards is Pair {
    return Array.isArray(cards) && cards.length === 2 && isCard(cards[0], table) && isCard(cards[1], table) && cards[0] !== cards[1];
}

export const cleanHint = (text: unknown): string => (typeof text === 'string' ? text.trim() : '');

export function leaderOf(room: Room): string | null {
    return room.phase === 'lobby' || room.phase === 'final' ? null : (room.order[room.round] ?? null);
}

const touch = (room: Room): void => {
    room.revision++;
};

// ---------------------------------------------------------------- lifecycle

export function createRoom(code: string, hostName: string, token: string, random: () => number = Math.random): Result<{ room: Room; playerId: string }> {
    const name = cleanName(hostName);
    if (!name) return { ok: false, error: ERRORS.badName };
    const host: Player = { id: 'p1', name, token, connected: true };
    const room: Room = {
        code, hostId: host.id, players: [host], phase: 'lobby', round: 0, order: [], deck: [], deckPos: 0, table: [], hints: null, target: null,
        answers: {}, deadline: null, scores: {}, result: null, random, revision: 1,
    };
    return { ok: true, room, playerId: host.id };
}

/** New player, or (same token) a returning one – allowed in any phase. A new name after the start is refused. */
export function join(room: Room, name: unknown, token: string): Result<{ playerId: string }> {
    const existing = room.players.find((p) => p.token === token);
    if (existing) {
        existing.connected = true;
        touch(room);
        return { ok: true, playerId: existing.id };
    }
    if (room.phase !== 'lobby') return { ok: false, error: ERRORS.started };
    if (room.players.length >= MAX_PLAYERS) return { ok: false, error: ERRORS.full };
    const clean = cleanName(name);
    if (!clean) return { ok: false, error: ERRORS.badName };
    const id = `p${room.players.length + 1}`;
    room.players.push({ id, name: clean, token, connected: true });
    touch(room);
    return { ok: true, playerId: id };
}

/** A player left the lobby (lobby only: the roster is fixed after the start). */
export function leave(room: Room, playerId: string): void {
    const p = room.players.find((x) => x.id === playerId);
    if (!p) return;
    if (room.phase === 'lobby') {
        room.players = room.players.filter((x) => x.id !== playerId);
        if (room.hostId === playerId && room.players[0]) room.hostId = room.players[0].id;
    } else p.connected = false;
    touch(room);
}

export function setConnected(room: Room, playerId: string, connected: boolean): void {
    const p = room.players.find((x) => x.id === playerId);
    if (p && p.connected !== connected) {
        p.connected = connected;
        touch(room);
    }
}

export function start(room: Room, playerId: string, now: number): Result {
    if (playerId !== room.hostId) return { ok: false, error: ERRORS.notHost };
    if (room.phase !== 'lobby') return { ok: false, error: ERRORS.started };
    // Disconnected players are dropped from the roster at the start.
    room.players = room.players.filter((p) => p.connected);
    if (room.players.length < MIN_PLAYERS) return { ok: false, error: ERRORS.tooFew };
    if (!room.players.some((p) => p.id === room.hostId)) room.hostId = room.players[0].id;
    room.order = room.players.map((p) => p.id);
    room.scores = Object.fromEntries(room.players.map((p) => [p.id, 0]));
    room.round = 0;
    room.deck = [];
    room.deckPos = 0;
    beginRound(room, now);
    return { ok: true };
}

/** Takes the next 6 cards (reshuffling the deck of 12 after two tables) and opens the hint phase. */
function beginRound(room: Room, now: number): void {
    if (room.deckPos + TABLE_SIZE > DECK_SIZE || room.deck.length === 0) {
        room.deck = shuffled(Array.from({ length: DECK_SIZE }, (_, i) => i), room.random);
        room.deckPos = 0;
    }
    room.table = room.deck.slice(room.deckPos, room.deckPos + TABLE_SIZE);
    room.deckPos += TABLE_SIZE;
    room.hints = null;
    room.target = null;
    room.answers = {};
    room.result = null;
    room.phase = 'hints';
    room.deadline = now + HINT_TIME;
    touch(room);
}

// ---------------------------------------------------------------- moves

/** The leader confirms the two target cards with a hint each. `round` makes old messages harmless. */
export function submitHints(room: Room, playerId: string, round: unknown, cards: unknown, hints: unknown, now: number): Result {
    if (!room.players.some((p) => p.id === playerId)) return { ok: false, error: ERRORS.unknown };
    if (room.phase !== 'hints') return { ok: false, error: room.phase === 'lobby' ? ERRORS.wrongPhase : ERRORS.stale };
    if (round !== room.round) return { ok: false, error: ERRORS.stale };
    if (playerId !== leaderOf(room)) return { ok: false, error: ERRORS.notLeader };
    if (room.hints) return { ok: false, error: ERRORS.already };
    if (!validPair(cards, room.table)) return { ok: false, error: ERRORS.badCards };
    if (!Array.isArray(hints) || hints.length !== 2) return { ok: false, error: ERRORS.badHint };
    const texts: HintPair = [cleanHint(hints[0]), cleanHint(hints[1])];
    if (texts.some((t) => t.length < 1 || t.length > HINT_MAX)) return { ok: false, error: ERRORS.badHint };
    room.target = [cards[0], cards[1]];
    room.hints = texts;
    room.phase = 'guess';
    room.deadline = now + GUESS_TIME;
    touch(room);
    return { ok: true };
}

/** A guesser confirms an ordered pair (card for hint 1, card for hint 2). Only once. */
export function submitAnswer(room: Room, playerId: string, round: unknown, cards: unknown, now: number): Result {
    if (!room.players.some((p) => p.id === playerId)) return { ok: false, error: ERRORS.unknown };
    if (room.phase !== 'guess') return { ok: false, error: room.phase === 'lobby' ? ERRORS.wrongPhase : ERRORS.stale };
    if (round !== room.round) return { ok: false, error: ERRORS.stale };
    if (playerId === leaderOf(room)) return { ok: false, error: ERRORS.isLeader };
    if (room.answers[playerId]) return { ok: false, error: ERRORS.already };
    if (!validPair(cards, room.table)) return { ok: false, error: ERRORS.badCards };
    room.answers[playerId] = [cards[0], cards[1]];
    touch(room);
    if (guessers(room).every((p) => room.answers[p.id])) finishRound(room, 'played', now);
    return { ok: true };
}

export const guessers = (room: Room): Player[] => room.players.filter((p) => p.id !== leaderOf(room));

/**
 * Points of one round. Guessers: 1 per position they got right. Leader: 1 per hint that at least one
 * submitted answer got right and at least one got wrong (missing answers do not count).
 */
export function scoreRound(target: Pair, answers: Record<string, Pair>, leaderId: string): Record<string, number> {
    const gains: Record<string, number> = { [leaderId]: 0 };
    const right = [0, 0];
    const wrong = [0, 0];
    for (const [id, pair] of Object.entries(answers)) {
        gains[id] = 0;
        for (let i = 0; i < 2; i++) {
            if (pair[i] === target[i]) {
                gains[id]++;
                right[i]++;
            } else wrong[i]++;
        }
    }
    for (let i = 0; i < 2; i++) if (right[i] > 0 && wrong[i] > 0) gains[leaderId]++;
    return gains;
}

/** Closes the round once: adds the points and shows the reveal. Calling it again does nothing. */
function finishRound(room: Room, end: RoundEnd, now: number): void {
    if (room.phase !== 'hints' && room.phase !== 'guess') return;
    const leader = leaderOf(room) as string;
    const gains = room.target && room.hints ? scoreRound(room.target, room.answers, leader) : {};
    for (const [id, g] of Object.entries(gains)) room.scores[id] = (room.scores[id] ?? 0) + g;
    room.result = { target: room.target, hints: room.hints, answers: { ...room.answers }, gains, end };
    room.phase = 'reveal';
    room.deadline = now + REVEAL_TIME;
    touch(room);
}

/** Deadlines: call it from a timer and before building any view. Returns true if the state changed. */
export function tick(room: Room, now: number): boolean {
    let changed = false;
    // A loop: a server that slept past several deadlines catches up in one call.
    for (let guard = 0; guard < 40 && room.deadline !== null && now >= room.deadline; guard++) {
        const at = room.deadline;
        if (room.phase === 'hints') finishRound(room, 'hintTimeout', at);
        else if (room.phase === 'guess') finishRound(room, 'guessTimeout', at);
        else if (room.phase === 'reveal') {
            if (room.round + 1 >= room.order.length) {
                room.phase = 'final';
                room.deadline = null;
                touch(room);
            } else {
                room.round++;
                beginRound(room, at);
            }
        } else break;
        changed = true;
    }
    return changed;
}

// ---------------------------------------------------------------- views

export interface PlayerView {
    id: string;
    name: string;
    connected: boolean;
    score: number;
    leader: boolean;
    /** The player has confirmed (hints for the leader, answer for the others). */
    done: boolean;
    host: boolean;
}

/** What one client may know. Nothing about the target or other players' answers before the reveal. */
export interface RoomView {
    code: string;
    phase: Phase;
    revision: number;
    round: number;
    rounds: number;
    you: string;
    players: PlayerView[];
    table: number[];
    hints: HintPair | null;
    /** Milliseconds left in this phase (relative, so clocks need no sync). */
    remaining: number | null;
    /** Your own confirmed answer (the leader: the target pair). */
    mine: Pair | null;
    /** Reveal / final only. */
    result: RoundResult | null;
    /** Final only: ids by rank (ties share a rank). */
    standings: { id: string; name: string; score: number; rank: number }[] | null;
}

export function standings(room: Room): NonNullable<RoomView['standings']> {
    const sorted = room.players.slice().sort((a, b) => (room.scores[b.id] ?? 0) - (room.scores[a.id] ?? 0));
    let rank = 0;
    return sorted.map((p, i) => {
        if (i === 0 || (room.scores[p.id] ?? 0) < (room.scores[sorted[i - 1].id] ?? 0)) rank = i + 1;
        return { id: p.id, name: p.name, score: room.scores[p.id] ?? 0, rank };
    });
}

export function viewFor(room: Room, playerId: string, now: number): RoomView {
    tick(room, now);
    const leader = leaderOf(room);
    const showResult = room.phase === 'reveal' || room.phase === 'final';
    const iAmLeader = playerId === leader;
    let mine: Pair | null = null;
    if (iAmLeader && room.target) mine = room.target;
    else if (room.answers[playerId]) mine = room.answers[playerId];
    return {
        code: room.code,
        phase: room.phase,
        revision: room.revision,
        round: room.round,
        rounds: room.order.length || room.players.length,
        you: playerId,
        players: room.players.map((p) => ({
            id: p.id,
            name: p.name,
            connected: p.connected,
            score: room.scores[p.id] ?? 0,
            leader: p.id === leader,
            host: p.id === room.hostId,
            done: p.id === leader ? room.hints !== null : room.answers[p.id] !== undefined,
        })),
        table: room.phase === 'lobby' || room.phase === 'final' ? [] : room.table,
        hints: room.hints,
        remaining: room.deadline === null ? null : Math.max(0, room.deadline - now),
        mine,
        result: showResult ? room.result : null,
        standings: room.phase === 'final' ? standings(room) : null,
    };
}
