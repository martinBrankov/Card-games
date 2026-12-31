import type { LocalServer, ServerPeer, ServerSession, WireMessage } from '../../base/GameNetwork';
import { agreeDraw, applyMove, createContext, end, timeout, timeLeft } from '../moves';
import { findMove, other, type Color, type EndReason } from '../rules';
import type { ChessContext } from '../types';
import { CHOICE_MS, DROP_MS, Matchmaking, TURN_MS, type MetPlayer, type OpenTable, type PlayerRecord } from '../../online/meeting';
import { MoreTime } from '../../online/moreTime';
import { Shows } from '../../online/watching';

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
    /** The opponent left: this side has won and is asked whether a bot plays on; nothing moves until the answer. */
    choice?: { winner: Color; name: string; until: number };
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
    /** Their games so far; none for a guest or a plain bot. */
    record?: PlayerRecord;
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
    /** For somebody who watches (`online/watching.ts`): the name of the player from whose side it is; no moves to make. */
    watching?: string;
}

export interface ChessOptions {
    /** A private room: its two people chose each other already. */
    private?: boolean;
    privateBots?: number;
    /** Multiplies every pause (tests). */
    pace?: number;
}

const parts = (id: string): [string, string, string?] => JSON.parse(id);
const botName = (id: string): string | undefined => parts(id)[2] ?? undefined;
/** Not a plain bot and not one of the platform's bot-players. */
const isPerson = (id: string): boolean => parts(id)[0] !== '';

/**
 * One instance per operator pool. Only the authenticated gateway supplies player identities.
 * A player waits for an opponent (`chess:join`); the two who are found meet first (`online/meeting.ts`); a bot takes
 * the seat only after the player agreed (`chess:botOffer` → `chess:bot`, or `chess:wait` to keep waiting). A finished
 * game stays at the table: `chess:rematch` from both sides starts a new one with the colours swapped. `chess:leave`
 * leaves the table (an unfinished game is lost, the opponent may go on with a bot) and waits for a new opponent;
 * `match:leave` leaves for good. A lost connection keeps the seat until the player's own move runs out of time.
 */
export class ChessServer implements LocalServer {
    private readonly peers = new Map<string, ServerPeer>();
    private readonly matches = new Map<string, Match>();
    /** The players' names from their tickets (`identity.name`), by seat id. */
    private readonly names = new Map<string, string>();
    private readonly contacts = new Map<string, string>();
    /** The players' ratings (`identity.rating`, then `setRating`), by seat id. */
    private readonly ratings = new Map<string, number>();
    private readonly records = new Map<string, PlayerRecord>();
    /** Lost connections that are not counted yet. */
    private readonly dropping = new Map<string, ReturnType<typeof setTimeout>>();
    /** Told once when a game ends (the platform rates it). */
    onResult?: (result: ChessResult) => void;
    /** Told when somebody leaves an unfinished game or loses the connection during it. */
    onQuit?: (id: string, how: 'leave' | 'drop') => void;
    /** Seats a plain bot with this identity at a table whose opponent left; without it nobody is asked. */
    onBotSeat?: (bot: { player: string; botName: string }) => void;
    private waiting: string[] = [];
    /** The waiting players who were asked about a bot / agreed to one. */
    private readonly offered = new Set<string>();
    private readonly agreed = new Set<string>();
    /** When the first waiting player started waiting, or last said „keep waiting“: the bots' delay counts from here. */
    waitingSince = 0;
    private readonly pace: number;
    private readonly matchmaking: Matchmaking;
    private readonly more: MoreTime<Match>;
    private readonly shows = new Shows<Match>(
        (match) => {
            for (const id of Object.values(match.seats)) if (this.matches.get(id) === match) this.tellShared(match, id);
        },
        ({ table, by }, peer) => peer.send({ type: 'chess:view', payload: this.watchView(table, by), ts: Date.now() })
    );

    constructor(private readonly options: ChessOptions = {}) {
        this.pace = options.pace ?? 1;
        this.more = new MoreTime((id, type, payload) => this.tell(id, type, payload), this.pace);
        this.matchmaking = new Matchmaking(
            {
                card: (id): MetPlayer => ({ name: this.names.get(id) ?? 'Играч', record: this.records.get(id) }),
                tell: (id, type, payload) => this.tell(id, type, payload),
                seat: ([white, black]) => this.seat(white, black),
                back: (rest, by, gone) => {
                    this.waiting = [...rest, ...this.waiting, ...(gone ? [] : [by])];
                    this.search();
                    this.pairUp();
                },
                again: () => this.pairUp(),
            },
            this.pace
        );
    }

    /** The one the matchmaker looks a bot for: who waits longest. */
    get waitingIds(): string[] {
        return this.waiting.slice(0, 1);
    }

    /** The waiting player agreed to play a bot (the matchmaker seats one only then). */
    get botWanted(): boolean {
        return this.waiting.length > 0 && this.agreed.has(this.waiting[0]);
    }

    /** Asks the waiting player whether a bot may take the seat; true if the question went out now. */
    offerBot(): boolean {
        const [id] = this.waiting;
        const peer = id && this.peers.get(id);
        if (!peer || this.offered.has(id)) return false;
        this.offered.add(id);
        peer.send({ type: 'chess:botOffer', ts: Date.now() });
        return true;
    }

    /** The two do not meet for now: one of them has just looked for somebody else. */
    avoids(a: string, b: string): boolean {
        return this.matchmaking.avoids(a, b);
    }

    /** The unfinished game of a player who may be away from it. */
    openTable({ operator, player }: Pick<ChessIdentity, 'operator' | 'player'>): OpenTable | null {
        const id = JSON.stringify([operator, player, undefined]);
        const match = this.matches.get(id);
        if (!match || match.context.result) return null;
        const color = match.seats.w === id ? 'w' : 'b';
        const turn = match.context.position.turn === color && !match.choice;
        return { left: turn ? timeLeft(match.context, Date.now()) : null, opponents: this.opponents(match, id) };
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

    setRecord(id: string, record: PlayerRecord): void {
        if (this.peers.has(id) || this.matches.has(id)) this.records.set(id, record);
    }

    /** Somebody with a link watches a game (`online/watching.ts`); null: no such link here. */
    watch(code: string, peer: ServerPeer): { close(): void } | null {
        return this.shows.watch(code, peer);
    }

    private tellShared(match: Match, id: string): void {
        this.tell(id, 'watch:shared', this.shows.stateFor(match, id));
    }

    /** Nobody sits at the table any more: nothing to watch either. */
    private endShows(match: Match): void {
        if (!Object.values(match.seats).some((id) => this.matches.get(id) === match)) this.shows.end(match);
    }

    connect(peer: ServerPeer, identity?: ChessIdentity): ServerSession {
        if (!identity) throw Error('Identity required');
        const id = JSON.stringify([identity.operator, identity.player, identity.botName]);
        if (identity.name) this.names.set(id, identity.name);
        if (identity.contact) this.contacts.set(id, identity.contact);
        if (Number.isFinite(identity.rating)) this.ratings.set(id, identity.rating as number);
        if (identity.record) this.records.set(id, identity.record);
        return {
            receive: (message) => {
                const error = this.handle(id, peer, message);
                if (message.id) peer.send({ type: message.type, replyTo: message.id, ts: Date.now(), error });
            },
            close: () => {
                if (this.peers.get(id) !== peer) return;
                this.peers.delete(id);
                this.matchmaking.gone(id);
                this.stopWaiting(id);
                this.away(id);
                this.closeTable(id);
                this.forget(id);
                this.forgetPlayer(id);
            },
        };
    }

    /** What is kept of a player who neither sits here nor is connected. */
    private forgetPlayer(id: string): void {
        if (this.peers.has(id) || this.matches.has(id)) return;
        for (const list of [this.names, this.contacts, this.ratings, this.records]) list.delete(id);
    }

    private tell(id: string, type: string, payload?: unknown): void {
        this.peers.get(id)?.send({ type, payload, ts: Date.now() });
    }

    private opponent(match: Match, id: string): string {
        return match.seats[match.seats.w === id ? 'b' : 'w'];
    }

    private opponents(match: Match, id: string): string[] {
        const other = this.opponent(match, id);
        return [botName(other) ?? this.names.get(other) ?? 'Съперник'];
    }

    private tellPlaying(match: Match): void {
        for (const id of Object.values(match.seats)) {
            if (this.matches.get(id) === match) this.tell(id, 'match:play', { on: !match.context.result, opponents: this.opponents(match, id) });
        }
    }

    /** The connection is lost during a game: the opponent hears about it, the player's clock goes on. */
    private away(id: string): void {
        const match = this.matches.get(id);
        if (!match || match.context.result || match.choice) return;
        const other = this.opponent(match, id);
        this.tell(other, 'match:away', { name: this.names.get(id) ?? 'Съперникът' });
        if (!botName(other)) this.dropping.set(id, setTimeout(() => (this.dropping.delete(id), this.onQuit?.(id, 'drop')), DROP_MS * this.pace));
    }

    // ---------------------------------------------------------------- waiting

    private stopWaiting(id: string): void {
        if (this.waiting[0] === id) this.waitingSince = Date.now();
        this.waiting = this.waiting.filter((other) => other !== id);
        this.offered.delete(id);
        this.agreed.delete(id);
    }

    private search(): void {
        if (!this.options.private && !this.options.privateBots) this.matchmaking.tellWaiting(this.waiting, 2);
        for (const id of this.waiting) this.tell(id, 'chess:waiting');
    }

    private pairUp(): void {
        const two = this.matchmaking.gather(this.waiting, 2);
        if (!two) return;
        for (const id of two) this.stopWaiting(id);
        if (this.options.private || this.options.privateBots || two.some(botName)) this.seat(two[0], two[1]);
        else this.matchmaking.propose(two);
        this.pairUp();
    }

    private seat(w: string, b: string): void {
        const match: Match = { seats: { w, b }, context: this.newContext(), revision: 0 };
        this.matches.set(w, match);
        this.matches.set(b, match);
        this.push(match);
        this.tellPlaying(match);
    }

    private newContext(): ChessContext {
        return createContext({ rules: { time: TURN_MS * this.pace } });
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
        for (const seat of Object.values(match.seats)) if (this.matches.get(seat) === match) {
            this.matches.delete(seat);
            this.forgetPlayer(seat);
        }
        this.endShows(match);
    }

    private join(id: string, peer: ServerPeer): void {
        const back = !this.peers.has(id);
        this.peers.set(id, peer);
        clearTimeout(this.dropping.get(id));
        this.dropping.delete(id);
        const match = this.matches.get(id);
        if (match) {
            this.push(match);
            this.tellPlaying(match);
            if (this.shows.of(match).length) this.tellShared(match, id);
            this.more.remind(match, id);
            if (match.choice) this.ask(match);
            else if (back) this.tell(this.opponent(match, id), 'match:back', { name: this.names.get(id) ?? 'Съперникът' });
            return;
        }
        if (this.matchmaking.has(id)) return;
        if (!this.waiting.includes(id)) {
            if (!this.waiting.length) this.waitingSince = Date.now();
            this.waiting.push(id);
        }
        this.search();
        this.pairUp();
    }

    /** Leaves the table: an unfinished game is lost, and the opponent is told or asked whether a bot plays on. */
    private leave(id: string): void {
        this.matchmaking.gone(id);
        this.stopWaiting(id);
        clearTimeout(this.dropping.get(id));
        this.dropping.delete(id);
        const match = this.matches.get(id);
        if (!match) return;
        const color = match.seats.w === id ? 'w' : 'b';
        const opponent = this.opponent(match, id);
        this.matches.delete(id);
        this.more.cancel(match);
        if (match.context.result || match.choice) {
            match.choice = undefined;
            return this.stop(match, color);
        }
        if (!botName(opponent)) this.onQuit?.(id, 'leave');
        this.report(match, other(color), 'resign');
        if (!isPerson(opponent) || !this.onBotSeat) return this.stop(match, color);
        clearTimeout(match.deadline);
        const ms = CHOICE_MS * this.pace;
        match.choice = { winner: other(color), name: this.names.get(id) ?? 'Съперникът', until: Date.now() + ms };
        match.deadline = setTimeout(() => this.choose(match, false), ms);
        this.ask(match);
    }

    private ask({ seats, choice }: Match): void {
        if (choice) this.tell(seats[choice.winner], 'match:left', { name: choice.name, why: 'left', won: true, ms: Math.max(0, choice.until - Date.now()) });
    }

    /** The answer of the one who stayed: on with a bot in the seat, or the game is over. */
    private choose(match: Match, bot: boolean): void {
        if (!match.choice) return;
        const left = other(match.choice.winner);
        match.choice = undefined;
        if (!bot) return this.stop(match, left);
        const player = 'seat-' + Math.random().toString(36).slice(2);
        const seat = JSON.stringify(['', player, 'Алекс']);
        for (const show of this.shows.of(match)) if (show.by === match.seats[left]) show.by = seat;
        match.seats[left] = seat;
        this.matches.set(seat, match);
        match.offer = undefined;
        match.context = { ...match.context, ...this.fullClocks(match.context) };
        match.revision++;
        this.push(match);
        this.tellPlaying(match);
        this.onBotSeat?.({ player, botName: 'Алекс' });
    }

    /** `left` has left for good: the game, if it still went on, is over. */
    private stop(match: Match, left: Color): void {
        if (!match.context.result) match.context = end(match.context, other(left), 'resign', Date.now()).context;
        match.left = left;
        match.revision++;
        this.push(match);
        this.tellPlaying(match);
        this.forget(match.seats[other(left)]);
        this.endShows(match);
    }

    private report(match: Match, winner: Color | null, reason: EndReason): void {
        if (match.reported) return;
        match.reported = true;
        this.onResult?.({ white: match.seats.w, black: match.seats.b, winner, reason });
    }

    private handle(id: string, peer: ServerPeer, message: WireMessage): string | undefined {
        if (message.type === 'chess:join') {
            this.join(id, peer);
            return;
        }
        if (this.peers.get(id) !== peer) return 'join';
        const yes = (message.payload as { yes?: unknown } | undefined)?.yes === true;
        if (message.type === 'chess:leave' || message.type === 'match:leave') {
            this.leave(id);
            if (message.type === 'chess:leave') this.join(id, peer);
            else {
                this.peers.delete(id);
                this.forgetPlayer(id);
            }
            return;
        }
        if (message.type === 'match:answer') {
            this.matchmaking.answer(id, yes);
            return;
        }
        if (message.type === 'chess:bot' || message.type === 'chess:wait') {
            if (!this.waiting.includes(id)) return 'join';
            if (message.type === 'chess:bot') {
                if (this.offered.has(id)) this.agreed.add(id);
            } else {
                this.offered.delete(id);
                this.agreed.delete(id);
                this.waitingSince = Date.now();
            }
            return;
        }
        if (message.type === 'match:bot') {
            const asked = this.matches.get(id);
            if (asked?.choice && asked.seats[asked.choice.winner] === id) this.choose(asked, yes);
            return;
        }
        const match = this.matches.get(id);
        if (!match) return 'join';
        if (match.choice) return 'over';
        if (message.type === 'match:more') return void this.more.answer(match, id, yes);
        if (message.type === 'watch:share') return void this.shows.open(match, id, 0);
        if (message.type === 'watch:stop') return void this.shows.end(match, id);
        const now = Date.now();
        const ctx = match.context;
        const color = match.seats.w === id ? 'w' : 'b';
        const input = message.payload as { from: number; to: number; revision: number };
        if (input?.revision !== match.revision) return 'stale';
        if (message.type === 'chess:rematch') return this.rematch(match, color, id, peer);
        if (ctx.result) return 'over';
        if (this.more.late(match) !== undefined) return 'over';
        if (timeLeft(ctx, now) <= 0) return void this.late(match);
        if (message.type === 'chess:resign') match.context = end(ctx, other(color), 'resign', now).context;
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
            this.leave(id);
            this.join(id, peer);
            return;
        }
        if (match.rematch === other(color)) {
            clearTimeout(match.deadline);
            match.seats = { w: match.seats.b, b: match.seats.w };
            match.context = this.newContext();
            match.offer = match.rematch = undefined;
            match.reported = false;
        } else match.rematch = color;
        match.revision++;
        this.push(match);
        if (!match.context.result) this.tellPlaying(match);
        return;
    }

    private view(match: Match, playerColor: Color, now: number): OnlineView {
        const ctx = match.context;
        const opponent = match.seats[other(playerColor)];
        // Keep the full movement history on the server.
        const context = { ...ctx, history: [], moves: [], rules: { ...ctx.rules, playerColor } };
        return {
            context, revision: match.revision, offer: match.offer, now, rematch: match.rematch,
            opponentLeft: match.left === other(playerColor) || undefined,
            opponentName: this.names.get(opponent), opponentContact: this.contacts.get(opponent), opponentBot: botName(opponent),
            rating: this.ratings.get(match.seats[playerColor]), opponentRating: this.ratings.get(opponent),
        };
    }

    /** The board as somebody sees it who watches from the side of `by`: no offers and nobody to ask for friendship. */
    private watchView(match: Match, by: string): OnlineView {
        const view = this.view(match, match.seats.b === by ? 'b' : 'w', Date.now());
        const bot = botName(by);
        return { ...view, offer: undefined, rematch: undefined, opponentContact: undefined, watching: bot ? 'Бот ' + bot : (this.names.get(by) ?? 'Играч') };
    }

    private push(match: Match): void {
        if (!match.choice) clearTimeout(match.deadline);
        const now = Date.now();
        for (const playerColor of ['w', 'b'] as const) {
            const id = match.seats[playerColor];
            if (this.matches.get(id) !== match) continue; // this side has left the table
            this.peers.get(id)?.send({ type: 'chess:view', payload: this.view(match, playerColor, now), ts: now });
        }
        for (const show of this.shows.of(match)) this.shows.send(show, 'chess:view', this.watchView(match, show.by));
        const { result } = match.context;
        if (result && !match.reported) this.report(match, result.winner, result.reason);
        if (result) this.tellPlaying(match);
        if (match.context.result) for (const seat of Object.values(match.seats)) this.forget(seat);
        if (!match.context.result && !match.choice && this.more.late(match) === undefined)
            match.deadline = setTimeout(() => this.late(match), timeLeft(match.context, now));
    }

    /** The time of the move is over: a loss, unless the opponent (not a plain bot) gives the same time once more. */
    private late(match: Match): void {
        const { turn } = match.context.position;
        const [late, opponent] = [match.seats[turn], match.seats[other(turn)]];
        const done = (yes: boolean) => {
            match.context = yes ? { ...match.context, ...this.fullClocks(match.context) } : timeout(match.context, Date.now()).context;
            match.revision++;
            this.push(match);
        };
        clearTimeout(match.deadline);
        const asked = botName(opponent) ? [] : [opponent];
        if (!this.more.ask(match, { id: late, name: this.names.get(late) ?? 'Съперникът' }, asked, done)) done(false);
    }

    private fullClocks({ rules }: ChessContext): Pick<ChessContext, 'clocks' | 'turnStartedAt'> {
        return { turnStartedAt: Date.now(), clocks: { w: rules.time, b: rules.time } };
    }

    dispose(): void {
        for (const match of this.matches.values()) clearTimeout(match.deadline);
        for (const timer of this.dropping.values()) clearTimeout(timer);
        this.matchmaking.dispose();
        this.more.dispose();
        this.peers.clear();
        this.matches.clear();
        this.waiting = [];
    }
}
