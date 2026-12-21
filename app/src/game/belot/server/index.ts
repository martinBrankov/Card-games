import type { CardData } from '../../../components';
import type { LocalServer, ServerPeer, ServerSession, WireMessage } from '../../base/GameNetwork';
import {
    biddingOver,
    clearTable,
    createContext,
    dealRest,
    everyonePassed,
    findAllDeclarations,
    finishHand,
    handsEmpty,
    legalCalls,
    makeCall,
    matchWinner,
    passTheDeal,
    playCard,
    playableCards,
    startHand,
    takeTrick,
} from '../moves';
import { SEATS, newBelotDeck, seatsFrom, teamOf, type Call, type Contract, type Play, type Seat, type Team } from '../rules';
import type { BelotContext, BelotPhase } from '../types';

export interface TableView {
    bots: Partial<Record<Seat, string>>;
    played: CardData[];
    revision: number;
    phase: BelotPhase;
    turn: Seat | null;
    dealer: Seat;
    hand: CardData[];
    playable: CardData[];
    bids: Call[];
    trick: Play[];
    contract: Contract | null;
    points: Record<Team, number>;
    lastCall?: { seat: Seat; call: Call };
}
interface Table {
    players: string[];
    revision: number;
    ctx: BelotContext;
    phase: BelotPhase;
    timer?: ReturnType<typeof setTimeout>;
}

// Rotate all public seats so each recipient sits at the bottom. Never serialize the deck or other hands.
function project(table: Table, seat: Seat): TableView {
    const { ctx, phase, revision } = table;
    const order = seatsFrom(seat);
    const local = (s: Seat) => SEATS[order.indexOf(s)];
    const last = ctx.calls.at(-1);
    const turn = (phase === 'playing' || phase === 'bidding') && ctx.trick.length < 4 ? local(ctx.turn) : null;
    return {
        bots: Object.fromEntries(table.players.flatMap((id, i) => {
            const name = JSON.parse(id)[2];
            return name ? [[local(SEATS[i]), name]] : [];
        })),
        played: [...ctx.won.us, ...ctx.won.them],
        revision,
        phase,
        turn,
        dealer: local(ctx.dealer),
        hand: ctx.hands[seat],
        playable: phase === 'playing' && turn === 'south' ? playableCards(ctx, seat) : [],
        bids: phase === 'bidding' ? legalCalls(ctx, seat) : [],
        trick: ctx.trick.map((p) => ({ seat: local(p.seat), card: p.card })),
        contract: ctx.contract ? { ...ctx.contract, bidder: local(ctx.contract.bidder) } : null,
        points: teamOf(seat) === 'us' ? ctx.matchPoints : { us: ctx.matchPoints.them, them: ctx.matchPoints.us },
        lastCall: phase === 'bidding' && last ? { seat: local(last.seat), call: last.call } : undefined,
    };
}

/** A finished match, for the ratings: the seats' ids of each team and which team won. */
export interface BelotResult {
    teams: [string[], string[]];
    winner: 0 | 1;
}

export class BelotServer implements LocalServer {
    private readonly peers = new Map<string, ServerPeer>();
    private readonly waiting = new Set<string>();
    private readonly tables = new Map<string, Table>();
    /** The players' ratings (`identity.rating`), by seat id: the matchmaker seats bots near them. */
    private readonly ratings = new Map<string, number>();
    /** Told once when a match ends (the platform rates it). */
    onResult?: (result: BelotResult) => void;
    constructor(private readonly options: { random?: () => number } = {}) {}

    ratingOf(id: string): number | undefined {
        return this.ratings.get(id);
    }
    get waitingIds(): string[] {
        return [...this.waiting];
    }

    get roomCount(): number {
        return this.tables.size / 4;
    }

    connect(peer: ServerPeer, identity?: { operator: string; player: string; botName?: string; rating?: number }): ServerSession {
        if (!identity) throw Error('Identity required');
        const id = JSON.stringify([identity.operator, identity.player, identity.botName]);
        if (Number.isFinite(identity.rating)) this.ratings.set(id, identity.rating as number);
        return {
            receive: (frame) => {
                const error = this.handle(id, peer, frame);
                if (frame.id) peer.send({ type: frame.type, replyTo: frame.id, error, ts: Date.now() });
            },
            close: () => {
                if (this.peers.get(id) !== peer) return;
                this.peers.delete(id);
                this.waiting.delete(id);
                if (!this.tables.has(id)) this.ratings.delete(id);
                this.updateWaiting();
            },
        };
    }

    private updateWaiting(): void {
        for (const id of this.waiting)
            this.peers.get(id)?.send({ type: 'belot:waiting', payload: { count: this.waiting.size }, ts: Date.now() });
    }

    private join(id: string, peer: ServerPeer): void {
        this.peers.set(id, peer);
        const existing = this.tables.get(id);
        if (existing) return this.show(existing, id);
        this.waiting.add(id);
        if (this.waiting.size < 4) return this.updateWaiting();
        const players = [...this.waiting];
        this.waiting.clear();
        const ctx = startHand(createContext({ shuffle: () => newBelotDeck(this.options.random) })).context;
        const table: Table = { players, ctx, phase: 'bidding', revision: 0 };
        for (const player of players) this.tables.set(player, table);
        this.publish(table);
    }

    private handle(id: string, peer: ServerPeer, frame: WireMessage): string | undefined {
        if (frame.type === 'belot:join') {
            this.join(id, peer);
            return;
        }
        const table = this.tables.get(id);
        if (!table || this.peers.get(id) !== peer) return 'join';
        const { ctx, phase } = table;
        const input = frame.payload as { revision: number; call: Call; card: CardData };
        if (input?.revision !== table.revision) return 'stale';
        const seat = SEATS[table.players.indexOf(id)];
        if (phase === 'handOver' && frame.type === 'belot:next') {
            table.ctx = startHand(clearTable(ctx).context).context;
            table.phase = 'bidding';
        } else if (ctx.turn !== seat || ctx.trick.length === 4) return 'turn';
        else if (phase === 'bidding' && frame.type === 'belot:bid') {
            if (!legalCalls(ctx, seat).includes(input.call)) return 'bid';
            table.ctx = makeCall(ctx, seat, input.call).context;
            if (everyonePassed(table.ctx)) table.ctx = startHand(passTheDeal(table.ctx).context).context;
            else if (biddingOver(table.ctx)) {
                table.ctx = findAllDeclarations(dealRest(table.ctx).context).context;
                table.phase = 'playing';
            }
        } else if (phase === 'playing' && frame.type === 'belot:play') {
            const card = playableCards(ctx, seat).find((c) => c.rank === input.card?.rank && c.suit === input.card?.suit);
            if (!card) return 'card';
            table.ctx = playCard(ctx, seat, card).context;
        } else return 'command';
        this.publish(table);
        return;
    }

    private show(table: Table, id: string): void {
        const seat = SEATS[table.players.indexOf(id)];
        this.peers.get(id)?.send({ type: 'belot:view', payload: project(table, seat), ts: Date.now() });
    }

    private publish(table: Table): void {
        clearTimeout(table.timer);
        table.revision++;
        for (const id of table.players) this.show(table, id);
        if (table.phase === 'matchOver') {
            const team = (side: Team) => table.players.filter((_, i) => teamOf(SEATS[i]) === side);
            this.onResult?.({ teams: [team('us'), team('them')], winner: matchWinner(table.ctx) === 'us' ? 0 : 1 });
            return this.remove(table);
        }
        if (table.ctx.trick.length === 4) {
            table.timer = setTimeout(() => {
                table.ctx = takeTrick(table.ctx).context;
                if (handsEmpty(table.ctx)) {
                    table.ctx = finishHand(table.ctx).context;
                    table.phase = matchWinner(table.ctx) ? 'matchOver' : 'handOver';
                }
                this.publish(table);
            }, table.ctx.rules.trickDelay);
        } else
            table.timer = setTimeout(() => {
                this.remove(table);
                for (const id of table.players) this.peers.get(id)?.send({ type: 'belot:expired', ts: Date.now() });
            }, 15 * 60_000);
    }

    private remove(table: Table): void {
        clearTimeout(table.timer);
        for (const id of table.players) this.tables.delete(id);
    }
    dispose(): void {
        for (const table of this.tables.values()) this.remove(table);
        this.waiting.clear();
        this.peers.clear();
    }
}
