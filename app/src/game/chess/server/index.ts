import type { LocalServer, ServerPeer, ServerSession, WireMessage } from '../../base/GameNetwork';
import { agreeDraw, applyMove, createContext, end, timeout, timeLeft } from '../moves';
import { findMove, other, type Color, type EndReason } from '../rules';
import type { ChessContext } from '../types';

interface Match {
    seats: Record<Color, string>;
    context: ChessContext;
    revision: number;
    /** A draw offered by this side. */
    offer?: Color;
    /** A new game (rematch) asked by this side; it starts when the other side asks too. */
    rematch?: Color;
    /** This side left the table: the match is over for good, the other side looks for a new opponent. */
    left?: Color;
    deadline?: ReturnType<typeof setTimeout>;
    /** The end of the current game was reported (`onResult`). */
    reported?: boolean;
}
/** A finished game, for the ratings: the seats' ids and the winner (null: a draw). */
export interface ChessResult {
    white: string;
    black: string;
    winner: Color | null;
    reason: EndReason;
}
/** Who sits down: the gateway's identity of a player (or a bot), with the name and rating others see. */
export interface ChessIdentity {
    operator: string;
    player: string;
    botName?: string;
    name?: string;
    rating?: number;
    /** The player's id on the site, for a request for friendship; none for players of other operators. */
    contact?: string;
}
export interface OnlineView {
    opponentBot?: string;
    context: ChessContext;
    revision: number;
    now: number;
    offer?: Color;
    /** The side that asked for a new game with the same opponent. */
    rematch?: Color;
    /** The opponent left the table. */
    opponentLeft?: boolean;
    /** The opponent's name on the site (its lobby username), if the ticket carried one. */
    opponentName?: string;
    /** The opponent's id on the site, if it can be asked for friendship. */
    opponentContact?: string;
    /** The ratings of the player and of the opponent at this game, where the platform rates them. */
    rating?: number;
    opponentRating?: number;
}

/**
 * One instance per operator pool. Only the authenticated gateway supplies player identities.
 * A player waits for an opponent (`chess:join`); a bot takes the seat only after the player agreed (`chess:botOffer` →
 * `chess:bot`, or `chess:wait` to keep waiting). A finished game stays at the table: `chess:rematch` from both sides
 * starts a new one with the colours swapped; `chess:leave` leaves the table (an unfinished game is lost) and waits
 * for a new opponent.
 */
export class ChessServer implements LocalServer {
    private readonly peers = new Map<string, ServerPeer>();
    private readonly matches = new Map<string, Match>();
    /** The players' names from their tickets (`identity.name`), by seat id. */
    private readonly names = new Map<string, string>();
    private readonly contacts = new Map<string, string>();
    /** The players' ratings (`identity.rating`, then `setRating`), by seat id. */
    private readonly ratings = new Map<string, number>();
    /** Told once when a game ends (the platform rates it). */
    onResult?: (result: ChessResult) => void;
    private waiting: string | null = null;
    /** The waiting player was asked about a bot / agreed to one. */
    private botOffered = false;
    private botAccepted = false;
    /** When the waiting player started waiting, or last said „keep waiting“: the bots' delay counts from here. */
    waitingSince = 0;

    get waitingIds(): string[] {
        return this.waiting ? [this.waiting] : [];
    }

    /** The waiting player agreed to play a bot (the matchmaker seats one only then). */
    get botWanted(): boolean {
        return this.waiting !== null && this.botAccepted;
    }

    /** Asks the waiting player whether a bot may take the seat; true if the question went out now. */
    offerBot(): boolean {
        const peer = this.waiting ? this.peers.get(this.waiting) : undefined;
        if (!peer || this.botOffered) return false;
        this.botOffered = true;
        peer.send({ type: 'chess:botOffer', ts: Date.now() });
        return true;
    }

    get roomCount(): number {
        return this.matches.size / 2;
    }

    /** A player's rating, if known (the matchmaker seats opponents near it). */
    ratingOf(id: string): number | undefined {
        return this.ratings.get(id);
    }

    /** A player's new rating after a game; both sides see it from the next view on. */
    setRating(id: string, rating: number): void {
        this.ratings.set(id, rating);
    }

    connect(peer: ServerPeer, identity?: ChessIdentity): ServerSession {
        if (!identity) throw Error('Identity required');
        const id = JSON.stringify([identity.operator, identity.player, identity.botName]);
        if (identity.name) this.names.set(id, identity.name);
        if (identity.contact) this.contacts.set(id, identity.contact);
        if (Number.isFinite(identity.rating)) this.ratings.set(id, identity.rating as number);
        return {
            receive: (message) => {
                const error = this.handle(id, peer, message);
                if (message.id) peer.send({ type: message.type, replyTo: message.id, ts: Date.now(), error });
            },
            close: () => {
                if (this.peers.get(id) !== peer) return;
                this.peers.delete(id);
                if (this.waiting === id) this.wait(null);
                this.closeTable(id);
                this.forget(id);
                if (!this.matches.has(id)) {
                    this.names.delete(id);
                    this.contacts.delete(id);
                    this.ratings.delete(id);
                }
            },
        };
    }

    /** Sets the waiting player (null: nobody), with a fresh bot question. */
    private wait(id: string | null): void {
        this.waiting = id;
        this.botOffered = this.botAccepted = false;
        this.waitingSince = Date.now();
    }

    /**
     * A player gone after a finished game left the table: the other side is told (a new game with them cannot start).
     * An unfinished game waits for them (their clock runs).
     */
    private closeTable(id: string): void {
        const match = this.matches.get(id);
        if (!match?.context.result || match.left) return;
        match.left = match.seats.w === id ? 'w' : 'b';
        match.revision++;
        this.push(match);
    }

    /** A finished match nobody sits at any more is dropped. */
    private forget(id: string): void {
        const match = this.matches.get(id);
        if (!match || !match.context.result) return;
        if (Object.values(match.seats).some((seat) => this.peers.has(seat) && this.matches.get(seat) === match)) return;
        for (const seat of Object.values(match.seats)) if (this.matches.get(seat) === match) this.matches.delete(seat);
    }

    private join(id: string, peer: ServerPeer): void {
        this.peers.set(id, peer);
        const existing = this.matches.get(id);
        if (existing) return this.push(existing);
        if (!this.waiting || this.waiting === id) {
            if (this.waiting !== id) this.wait(id);
            peer.send({ type: 'chess:waiting', ts: Date.now() });
            return;
        }
        const match: Match = { seats: { w: this.waiting, b: id }, context: createContext(), revision: 0 };
        this.wait(null);
        this.matches.set(match.seats.w, match);
        this.matches.set(id, match);
        this.push(match);
    }

    /** Leaves the table: an unfinished game is lost, the opponent is told; then the player waits for a new one. */
    private leave(id: string, peer: ServerPeer): void {
        const match = this.matches.get(id);
        if (match) {
            const color = match.seats.w === id ? 'w' : 'b';
            if (!match.context.result) match.context = end(match.context, other(color), 'resign', Date.now()).context;
            match.left = color;
            match.revision++;
            this.matches.delete(id);
            this.push(match);
            this.forget(match.seats[other(color)]);
        }
        this.join(id, peer);
    }

    private handle(id: string, peer: ServerPeer, message: WireMessage): string | undefined {
        if (message.type === 'chess:join') {
            this.join(id, peer);
            return;
        }
        if (message.type === 'chess:leave') {
            if (this.peers.get(id) !== peer) return 'join';
            this.leave(id, peer);
            return;
        }
        if (message.type === 'chess:bot' || message.type === 'chess:wait') {
            if (this.waiting !== id || this.peers.get(id) !== peer) return 'join';
            if (message.type === 'chess:bot') this.botAccepted = this.botOffered;
            else this.wait(id);
            return;
        }
        const match = this.matches.get(id);
        if (!match || this.peers.get(id) !== peer) return 'join';
        const now = Date.now();
        const ctx = match.context;
        const color = match.seats.w === id ? 'w' : 'b';
        const input = message.payload as { from: number; to: number; revision: number };
        if (input?.revision !== match.revision) return 'stale';
        if (message.type === 'chess:rematch') return this.rematch(match, color, id, peer);
        if (ctx.result) return 'over';
        if (timeLeft(ctx, now) <= 0) match.context = timeout(ctx, now).context;
        else if (message.type === 'chess:resign') match.context = end(ctx, other(color), 'resign', now).context;
        else if (message.type === 'chess:draw') {
            if (match.offer === other(color)) match.context = agreeDraw(ctx, now).context;
            else match.offer = color;
        } else if (message.type === 'chess:move') {
            if (ctx.position.turn !== color) return 'turn';
            if (!Number.isInteger(input.from) || !Number.isInteger(input.to)) return 'move';
            const move = findMove(ctx.position, input.from, input.to);
            if (!move) return 'move';
            match.context = applyMove(ctx, move, 'player', now).context;
            match.offer = undefined;
        } else return 'command';
        match.revision++;
        this.push(match);
        return;
    }

    /**
     * A new game with the same opponent: asked by one side, started when the other asks too (colours swapped). If the
     * opponent has left, the player leaves the table too and waits for a new one.
     */
    private rematch(match: Match, color: Color, id: string, peer: ServerPeer): string | undefined {
        if (match.left) {
            this.leave(id, peer);
            return;
        }
        if (match.rematch === other(color)) {
            clearTimeout(match.deadline);
            match.seats = { w: match.seats.b, b: match.seats.w };
            match.context = createContext();
            match.offer = match.rematch = undefined;
            match.reported = false;
        } else match.rematch = color;
        match.revision++;
        this.push(match);
        return;
    }

    private push(match: Match): void {
        clearTimeout(match.deadline);
        const now = Date.now();
        for (const playerColor of ['w', 'b'] as const) {
            const id = match.seats[playerColor];
            if (this.matches.get(id) !== match) continue; // this side has left the table
            const ctx = match.context;
            // Keep the full movement history on the server.
            const context = { ...ctx, history: [], moves: [], rules: { ...ctx.rules, playerColor } };
            const payload: OnlineView = { context, revision: match.revision, offer: match.offer, now, rematch: match.rematch,
                opponentLeft: match.left === other(playerColor) || undefined,
                opponentName: this.names.get(match.seats[other(playerColor)]),
                opponentContact: this.contacts.get(match.seats[other(playerColor)]),
                opponentBot: JSON.parse(match.seats[other(playerColor)])[2] ?? undefined,
                rating: this.ratings.get(id), opponentRating: this.ratings.get(match.seats[other(playerColor)]) };
            this.peers.get(id)?.send({ type: 'chess:view', payload, ts: now });
        }
        if (match.context.result && !match.reported) {
            match.reported = true;
            const { winner, reason } = match.context.result;
            this.onResult?.({ white: match.seats.w, black: match.seats.b, winner, reason });
        }
        if (match.context.result) for (const seat of Object.values(match.seats)) this.forget(seat);
        if (!match.context.result)
            match.deadline = setTimeout(
                () => {
                    match.context = timeout(match.context, Date.now()).context;
                    match.revision++;
                    this.push(match);
                },
                timeLeft(match.context, now)
            );
    }

    dispose(): void {
        for (const match of this.matches.values()) clearTimeout(match.deadline);
        this.peers.clear();
        this.matches.clear();
        this.waiting = null;
    }
}
