import type { LocalServer, ServerPeer, ServerSession, WireMessage } from '../../base/GameNetwork';
import { agreeDraw, applyMove, createContext, end, timeout, timeLeft } from '../moves';
import { findMove, other, type Color } from '../rules';
import type { ChessContext } from '../types';

interface Match {
    seats: Record<Color, string>;
    context: ChessContext;
    revision: number;
    offer?: Color;
    deadline?: ReturnType<typeof setTimeout>;
}
export interface OnlineView {
    opponentBot?: string;
    context: ChessContext;
    revision: number;
    now: number;
    offer?: Color;
}

/** One instance per operator pool. Only the authenticated gateway supplies player identities. */
export class ChessServer implements LocalServer {
    private readonly peers = new Map<string, ServerPeer>();
    private readonly matches = new Map<string, Match>();
    private waiting: string | null = null;

    get waitingIds(): string[] {
        return this.waiting ? [this.waiting] : [];
    }

    get roomCount(): number {
        return this.matches.size / 2;
    }

    connect(peer: ServerPeer, identity?: { operator: string; player: string; botName?: string }): ServerSession {
        if (!identity) throw Error('Identity required');
        const id = JSON.stringify([identity.operator, identity.player, identity.botName]);
        return {
            receive: (message) => {
                const error = this.handle(id, peer, message);
                if (message.id) peer.send({ type: message.type, replyTo: message.id, ts: Date.now(), error });
            },
            close: () => {
                if (this.peers.get(id) !== peer) return;
                this.peers.delete(id);
                if (this.waiting === id) this.waiting = null;
            },
        };
    }

    private join(id: string, peer: ServerPeer): void {
        this.peers.set(id, peer);
        const existing = this.matches.get(id);
        if (existing) return this.push(existing);
        if (!this.waiting || this.waiting === id) {
            this.waiting = id;
            peer.send({ type: 'chess:waiting', ts: Date.now() });
            return;
        }
        const match: Match = { seats: { w: this.waiting, b: id }, context: createContext(), revision: 0 };
        this.waiting = null;
        this.matches.set(match.seats.w, match);
        this.matches.set(id, match);
        this.push(match);
    }

    private handle(id: string, peer: ServerPeer, message: WireMessage): string | undefined {
        if (message.type === 'chess:join') {
            this.join(id, peer);
            return;
        }
        const match = this.matches.get(id);
        if (!match || this.peers.get(id) !== peer) return 'join';
        const now = Date.now();
        const ctx = match.context;
        const color = match.seats.w === id ? 'w' : 'b';
        const input = message.payload as { from: number; to: number; revision: number };
        if (input?.revision !== match.revision) return 'stale';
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

    private push(match: Match): void {
        clearTimeout(match.deadline);
        const now = Date.now();
        for (const playerColor of ['w', 'b'] as const) {
            const id = match.seats[playerColor];
            const ctx = match.context;
            // Keep the full movement history on the server.
            const context = { ...ctx, history: [], moves: [], rules: { ...ctx.rules, playerColor } };
            const payload: OnlineView = { context, revision: match.revision, offer: match.offer, now,
                opponentBot: JSON.parse(match.seats[other(playerColor)])[2] ?? undefined };
            this.peers.get(id)?.send({ type: 'chess:view', payload, ts: now });
            if (ctx.result) this.matches.delete(id);
        }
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
