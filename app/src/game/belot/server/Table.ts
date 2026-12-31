import type { CardData } from '../../../components';
import type { DeclarationKind } from '../declarations';
import {
    biddingOver,
    botCall,
    botPlay,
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
    type Step,
} from '../moves';
import { SEATS, newBelotDeck, otherTeam, sameCard, seatsFrom, teamOf, type Call, type Contract, type Play, type Seat, type Team } from '../rules';
import type { HandScore } from '../scoring';
import type { BelotContext, BelotPhase } from '../types';

/** What a player says with a card: the announcements of the first card, „Белот“. */
export interface Said {
    seat: Seat;
    declarations: DeclarationKind[];
    belot: boolean;
}

/**
 * The table as one player gets it: the seats turned so that the player is `south`, the player's own cards and what
 * everybody at the table sees. Never the deck, another hand or who is a bot-player.
 */
export interface TableView {
    /** The plain bots („Бот …“) by seat; they sit only where the players agreed. */
    bots: Partial<Record<Seat, string>>;
    /** The other players' names from the lobby, and everyone's ratings where the platform keeps them. */
    names?: Partial<Record<Seat, string>>;
    /** The other players' ids on the site, of those who can be asked for friendship. */
    contacts?: Partial<Record<Seat, string>>;
    ratings?: Partial<Record<Seat, number>>;
    /** Seats the server plays for: they left or their time ran out. */
    away?: Seat[];
    /** The time of this turn, or for reading the score (ms): what is left of it when this was sent. */
    clock?: { left: number; total: number };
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
    said?: Said;
    /** For somebody who watches (`online/watching.ts`): how many cards the hand of `south` has; `hand` is empty. */
    watched?: number;
    /** The score of the hand that has just ended. */
    score?: HandScore | null;
}

/** A finished match, for the ratings: the seats' ids of each team and which team won. */
export interface BelotResult {
    teams: [string[], string[]];
    winner: 0 | 1;
}

/** How long things take at an online table (ms). */
export interface TablePace {
    /** A player's time for a call or a card; whoever lets it run out loses and leaves the table, unless the others give them more. */
    turn: number;
    /** The server's move for a player who is away. */
    away: number;
    /** A full trick stays on the table. */
    trick: number;
    /** Reading the score before the next deal, at most (it comes at once when everybody has read it). */
    score: number;
    /** A table where no person is connected any more waits this long for one to come back. */
    empty: number;
}
export const TABLE_PACE: TablePace = { turn: 30_000, away: 1_200, trick: 950, score: 20_000, empty: 180_000 };

/** What a table asks of the server: who is there, what the others see of them, and who gets what. */
export interface TableHost {
    connected(id: string): boolean;
    name(id: string): string | undefined;
    contact(id: string): string | undefined;
    rating(id: string): number | undefined;
    send(id: string, view: TableView): void;
    /** The players have got their views: now those who watch. */
    shown(table: Table): void;
    /** The player's time ran out: the others give them more (`resume`), or the server takes them from the table (`leave`). */
    late(id: string): void;
    /** The match is over and the table is free. `result`: null if nobody won; `brokenOff`: it ended without its last view. */
    over(table: Table, result: BelotResult | null, brokenOff: boolean): void;
}

/** A seat's id is `[operator, player, botName]` as JSON; the platform's own seats have no operator. */
const parts = (id: string): [string, string, string?] => JSON.parse(id);
/** The name of a plain bot („Бот …“), or undefined for anybody else. */
export const botName = (id: string): string | undefined => parts(id)[2] ?? undefined;
/** A person: not a plain bot and not one of the platform's bot-players. */
export const isPerson = (id: string): boolean => parts(id)[0] !== '';

/**
 * One online match for four. The rules are the pure steps of `moves.ts`; this class decides when they happen: every
 * turn has a clock, and whoever lets it run out or leaves has lost: the server plays their cards, so the other three can
 * finish their match. A lost connection keeps the seat, only the clock goes on.
 */
export class Table {
    private revision = 0;
    private phase: BelotPhase = 'bidding';
    private ctx: BelotContext;
    private readonly left = new Set<string>();
    /** Who has read the score of the last hand. */
    private readonly ready = new Set<string>();
    /** Said with the card just played; it goes out once. */
    private said?: Said;
    private timer?: ReturnType<typeof setTimeout>;
    private paused = false;
    /** The result is known already (the opponents left): the rest of the match changes no ratings. */
    settled = false;
    private emptyTimer?: ReturnType<typeof setTimeout>;
    /** The running clock of a turn or of the score: when it ends and how long it is. */
    private clock: { end: number; total: number } | null = null;

    constructor(
        /** The seats' ids: the first is `south`, then in play order; the first and the third are partners. */
        readonly players: readonly string[],
        private readonly host: TableHost,
        private readonly pace: TablePace = TABLE_PACE,
        random?: () => number,
    ) {
        this.ctx = startHand(createContext({ shuffle: () => newBelotDeck(random) })).context;
    }

    start(): void {
        this.publish();
    }

    dispose(): void {
        clearTimeout(this.timer);
        clearTimeout(this.emptyTimer);
    }

    // ---------------------------------------------------------------- players

    /** A player's command; the error code if it cannot be done now. */
    command(id: string, type: string, input: { revision?: number; call?: Call; card?: CardData } = {}): string | undefined {
        if (this.paused || input?.revision !== this.revision) return 'stale';
        const seat = this.seatOf(id);
        if (this.phase === 'handOver' && type === 'belot:next') {
            this.ready.add(id);
            this.dealWhenRead();
            return;
        }
        if (this.ctx.turn !== seat || this.ctx.trick.length === 4) return 'turn';
        if (this.phase === 'bidding' && type === 'belot:bid') {
            if (!legalCalls(this.ctx, seat).includes(input.call as Call)) return 'bid';
            this.called(makeCall(this.ctx, seat, input.call as Call));
        } else if (this.phase === 'playing' && type === 'belot:play') {
            const card = playableCards(this.ctx, seat).find((c) => input.card && sameCard(c, input.card));
            if (!card) return 'card';
            this.played(playCard(this.ctx, seat, card));
        } else return 'command';
        this.publish();
        return;
    }

    /** The player is connected (again): the table as it is, their cards in their own hands. */
    sit(id: string): void {
        clearTimeout(this.emptyTimer);
        this.show(id);
    }

    /** The player's connection is gone; the clock of their turn goes on. */
    disconnected(): void {
        if (this.people().some((id) => this.host.connected(id))) return;
        clearTimeout(this.emptyTimer);
        this.emptyTimer = setTimeout(() => this.breakOff(), this.pace.empty);
    }

    /** The player leaves for good: the server plays their cards to the end of the match. */
    leave(id: string): void {
        this.left.add(id);
        if (!this.people().length) return this.breakOff();
        if (this.paused) return;
        if (this.phase === 'handOver') this.dealWhenRead();
        if (this.turnId === id) this.publish(); // the server plays at once
        else this.showAll();
    }

    /** The clocks stop: the players are asked whether the match goes on, or whether a late one gets more time. */
    pause(): void {
        this.paused = true;
        clearTimeout(this.timer);
    }

    /** On with the match; whoever is on turn has the whole time of a move again. */
    resume(): void {
        this.paused = false;
        this.publish();
    }

    get over(): boolean {
        return this.phase === 'matchOver';
    }

    /** The time left for this player's move, ms; null: it is not their turn. */
    timeLeft(id: string): number | null {
        return this.turnId === id && this.clock ? Math.max(0, this.clock.end - Date.now()) : null;
    }

    /** Everybody still at the table except the plain bots. */
    playing(): string[] {
        return this.players.filter((id) => !botName(id) && !this.left.has(id));
    }

    team(id: string): Team {
        return teamOf(this.seatOf(id));
    }


    /** The people still at the table (not those who left). */
    private people(): string[] {
        return this.players.filter((id) => isPerson(id) && !this.left.has(id));
    }

    private seatOf(id: string): Seat {
        return SEATS[this.players.indexOf(id)];
    }

    /** Whose move it is, or null between the moves. */
    private get turnId(): string | null {
        const moving = (this.phase === 'bidding' || this.phase === 'playing') && this.ctx.trick.length < 4;
        return moving ? this.players[SEATS.indexOf(this.ctx.turn)] : null;
    }

    // ---------------------------------------------------------------- the match

    private called(step: Step): void {
        this.ctx = step.context;
        if (everyonePassed(this.ctx)) this.ctx = startHand(passTheDeal(this.ctx).context).context;
        else if (biddingOver(this.ctx)) {
            this.ctx = findAllDeclarations(dealRest(this.ctx).context).context;
            this.phase = 'playing';
        }
    }

    private played({ context, events }: Step): void {
        const seat = this.ctx.turn;
        this.ctx = context;
        const declared = events.find((e) => e.type === 'declared');
        const belot = events.some((e) => e.type === 'belot');
        if (declared || belot) this.said = { seat, declarations: declared?.declarations.map((d) => d.kind) ?? [], belot };
    }

    /** The server's move for a player who has left. */
    private playFor(): void {
        if (this.phase === 'bidding') this.called(botCall(this.ctx));
        else this.played(botPlay(this.ctx));
        this.publish();
    }

    private takeTrick(): void {
        this.ctx = takeTrick(this.ctx).context;
        if (handsEmpty(this.ctx)) {
            this.ctx = finishHand(this.ctx).context;
            this.phase = matchWinner(this.ctx) ? 'matchOver' : 'handOver';
            this.ready.clear();
        }
        this.publish();
    }

    /** The next deal, once everybody who sits here has read the score (plain bots do not read). */
    private dealWhenRead(): void {
        const reads = (id: string) => !botName(id) && !this.left.has(id) && this.host.connected(id);
        if (this.players.every((id) => !reads(id) || this.ready.has(id))) this.nextHand();
    }

    private nextHand(): void {
        this.ctx = startHand(clearTable(this.ctx).context).context;
        this.phase = 'bidding';
        this.publish();
    }

    /** Nobody of the people is left: a loss for them if they were one team, else a match without a winner. */
    private breakOff(): void {
        const teams = new Set(this.players.filter(isPerson).map((id) => teamOf(this.seatOf(id))));
        this.finish(teams.size === 1 ? otherTeam([...teams][0]) : null, true);
    }

    private finish(winner: Team | null, brokenOff = false): void {
        this.dispose();
        // Who left has lost already, whatever the server did with their cards.
        const team = (side: Team) => this.players.filter((id) => teamOf(this.seatOf(id)) === side && !this.left.has(id));
        const teams: [string[], string[]] = [team('us'), team('them')];
        this.host.over(this, winner && !this.settled && teams.every((side) => side.length) ? { teams, winner: winner === 'us' ? 0 : 1 } : null, brokenOff);
    }

    // ---------------------------------------------------------------- time and views

    /** Something happened at the table: everybody gets it and the next step gets its time. */
    private publish(): void {
        clearTimeout(this.timer);
        this.revision++;
        this.plan();
        this.showAll();
        this.said = undefined;
        if (this.phase === 'matchOver') this.finish(matchWinner(this.ctx));
    }

    private plan(): void {
        this.clock = null;
        const id = this.turnId;
        if (this.phase === 'matchOver') return;
        if (this.phase === 'handOver') return this.countDown(this.pace.score, () => this.nextHand());
        if (!id) this.timer = setTimeout(() => this.takeTrick(), this.pace.trick);
        else if (this.left.has(id)) this.timer = setTimeout(() => this.playFor(), this.pace.away);
        else
            this.countDown(this.pace.turn, () => this.host.late(id));
    }

    private countDown(total: number, then: () => void): void {
        this.clock = { end: Date.now() + total, total };
        this.timer = setTimeout(then, total);
    }

    private showAll(): void {
        for (const id of this.players) if (!this.left.has(id)) this.show(id);
        this.host.shown(this);
    }

    /** The table from the side of a player with only what everybody at it sees. */
    watchView(id: string): TableView {
        const seat = this.seatOf(id);
        const view = this.view(seat);
        const name = botName(id) ? undefined : this.host.name(id);
        return { ...view, hand: [], playable: [], bids: [], contacts: undefined, names: { ...view.names, ...(name ? { south: name } : {}) }, watched: view.hand.length };
    }

    private show(id: string): void {
        this.host.send(id, this.view(this.seatOf(id)));
    }

    private view(seat: Seat): TableView {
        const { ctx, phase } = this;
        const order = seatsFrom(seat);
        const local = (s: Seat) => SEATS[order.indexOf(s)];
        const ours = teamOf(seat) === 'us';
        const perTeam = <T>(value: Record<Team, T>): Record<Team, T> => (ours ? value : { us: value.them, them: value.us });
        const bySeat = <T>(read: (id: string) => T | undefined) =>
            Object.fromEntries(this.players.flatMap((id, i) => ((v) => (v === undefined ? [] : [[local(SEATS[i]), v]]))(read(id)))) as Partial<Record<Seat, T>>;
        const contract = (c: Contract): Contract => ({ ...c, bidder: local(c.bidder) });
        const last = ctx.calls.at(-1);
        const turn = this.turnId === null ? null : local(ctx.turn);
        return {
            bots: bySeat(botName),
            names: bySeat((id) => (this.seatOf(id) === seat ? undefined : this.host.name(id))),
            contacts: bySeat((id) => (this.seatOf(id) === seat ? undefined : this.host.contact(id))),
            ratings: bySeat((id) => this.host.rating(id)),
            away: this.players.filter((id) => this.left.has(id)).map((id) => local(this.seatOf(id))),
            clock: this.clock ? { left: Math.max(0, this.clock.end - Date.now()), total: this.clock.total } : undefined,
            played: [...ctx.won.us, ...ctx.won.them],
            revision: this.revision,
            phase,
            turn,
            dealer: local(ctx.dealer),
            hand: ctx.hands[seat],
            playable: phase === 'playing' && turn === 'south' ? playableCards(ctx, seat) : [],
            bids: phase === 'bidding' ? legalCalls(ctx, seat) : [],
            trick: ctx.trick.map((p) => ({ seat: local(p.seat), card: p.card })),
            contract: ctx.contract && contract(ctx.contract),
            points: perTeam(ctx.matchPoints),
            lastCall: phase === 'bidding' && last ? { seat: local(last.seat), call: last.call } : undefined,
            said: this.said && { ...this.said, seat: local(this.said.seat) },
            score: ctx.score && {
                ...ctx.score,
                contract: contract(ctx.score.contract),
                cards: perTeam(ctx.score.cards),
                declarations: perTeam(ctx.score.declarations),
                belot: perTeam(ctx.score.belot),
                total: perTeam(ctx.score.total),
                awarded: perTeam(ctx.score.awarded),
                gamePoints: perTeam(ctx.score.gamePoints),
                capot: ctx.score.capot && (ours ? ctx.score.capot : otherTeam(ctx.score.capot)),
            },
        };
    }
}
