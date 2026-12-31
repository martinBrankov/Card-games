import { START_AGAIN } from './MachineTable';
import { winnersOf } from './winners';
import type { TableCore, TableGame, TableHost, TableView } from './TableGame';

/** A game that never stops between moves (air hockey, table tennis), for two people: one small object per game. */
export interface ArcadeRules<S> {
    id: string;
    names: TableGame['names'];
    create(random: () => number): S;
    /** The same game from the other side. */
    turn(state: S): S;
    turnEvents(events: any[]): any[];
    /** What the person of a side did (0 = the state's own side, 1 = the other). */
    input(state: S, event: any, side: 0 | 1): { state: S; events: any[] };
    /** Moves the game on; `rival`: the other side is a person too, not the bot. */
    tick(state: S, dt: number, rival: boolean): { state: S; events: any[] };
    /** What a screen gets; `turned`: from the other side. */
    view(state: S, turned: boolean): { state: string; context: any };
    over(state: S): boolean;
    /** The side whose action the game waits for (a serve), if any: too slow, and `serveFor` does it. */
    waitsFor?(state: S): 0 | 1 | null;
    serveFor?(state: S, side: 0 | 1): { state: S; events: any[] };
    /** Announcements that may not be lost when a connection breaks. */
    loud: readonly string[];
}

const TICK_MS = 16;
const FRAME_MS = 33;
const MAX_TICK_S = 0.05;
const SERVE_MS = 12_000;
const REMATCH_MS = 30_000;
const IDLE_MS = 180_000;
/** Whoever does not touch the screen sees the time left once so much of it is gone. */
const STILL_SHOWN = 0.5;

/**
 * One table of a game in real time: the server plays it, the players send where their fingers are and get 30 pictures
 * a second, each from their own side.
 */
export class ArcadeTable<S> implements TableCore {
    private state!: S;
    /** The seat whose side the state has; always a person while there is one. */
    private frame = 0;
    private loop?: ReturnType<typeof setInterval>;
    private last = 0;
    private shown = 0;
    private readonly touched = [0, 0];
    private waitingSince = 0;
    /** The game has ended. */
    over = false;
    private paused = false;
    private left = false;
    private ending?: ReturnType<typeof setTimeout>;
    private rematch?: ReturnType<typeof setTimeout>;
    private readonly votes = new Set<number>();

    constructor(private readonly rules: ArcadeRules<S>, private readonly host: TableHost) {}

    start(): void {
        this.frame = this.host.random() < 0.5 ? 0 : 1;
        this.begin();
    }

    private begin(): void {
        this.stop();
        this.votes.clear();
        if (this.over) this.host.begin();
        this.over = false;
        if (!this.host.isHuman(this.frame)) this.frame = 1 - this.frame;
        this.state = this.rules.create(this.host.random);
        this.last = this.shown = Date.now();
        this.touched.fill(this.last);
        this.waitingSince = this.last;
        this.publish([{ type: 'started', level: 'medium' }]);
        this.loop = setInterval(() => this.tick(), TICK_MS);
    }

    pause(): void {
        this.paused = true;
        this.stop();
    }

    resume(): void {
        if (!this.paused) return;
        this.paused = false;
        this.last = Date.now();
        this.touched.fill(this.last);
        this.waitingSince = this.last;
        this.loop = setInterval(() => this.tick(), TICK_MS);
    }

    show(seat: number): void {
        this.send(seat, [], true);
    }

    /** Both play all the time: whoever does not touch the screen for the time of a move loses. */
    clock(seat: number): number | null {
        return this.over || this.paused ? null : Math.max(0, this.touched[seat] + this.stillMs - Date.now());
    }

    turnLeft(): number | null {
        return null;
    }

    private get stillMs(): number {
        return this.host.turnMs * this.host.pace;
    }

    private stop(): void {
        clearInterval(this.loop);
        clearTimeout(this.ending);
        clearTimeout(this.rematch);
        this.rematch = undefined;
    }

    dispose(): void {
        this.stop();
    }

    message(seat: number, type: string, payload: any): void {
        if (this.paused) return;
        const event = payload?.event;
        if (type !== 'table:event' || !event || typeof event.type !== 'string') return;
        this.touched[seat] = Date.now();
        if (event.type === START_AGAIN || event.type === 'NEW_GAME') return this.vote(seat);
        if (!this.over) this.apply(this.rules.input(this.state, event, seat === this.frame ? 0 : 1));
    }

    private vote(seat: number): void {
        if (!this.over) return this.host.send(seat, 'table:playing', {});
        const people = this.people();
        if (this.left && this.host.people > 1 && people.length === 1) return this.host.send(seat, 'table:search', {});
        this.votes.add(seat);
        const here = people.filter((s) => this.host.isPresent(s));
        if (here.every((s) => this.votes.has(s))) return this.again();
        for (const s of here) if (!this.votes.has(s)) this.host.send(s, 'table:hurry', { restart: true, ms: REMATCH_MS * this.host.pace });
        this.rematch ??= setTimeout(() => {
            for (const s of this.people()) if (!this.votes.has(s)) this.host.dismiss(s);
            if (this.people().length) this.again();
        }, REMATCH_MS * this.host.pace);
    }

    private again(): void {
        this.frame = 1 - this.frame;
        this.begin();
    }

    private people(): number[] {
        return [0, 1].filter((s) => this.host.isHuman(s));
    }

    private tick(): void {
        const now = Date.now();
        const dt = Math.min(MAX_TICK_S, (now - this.last) / 1000);
        this.last = now;
        for (const seat of this.people()) if (!this.over && !this.paused && now - this.touched[seat] > this.stillMs) this.host.forfeit(seat);
        if (this.paused || !this.people().length || this.over || dt <= 0) return;
        const waits = this.rules.waitsFor?.(this.state) ?? null;
        if (waits === null) this.waitingSince = now;
        else if (now - this.waitingSince > SERVE_MS) {
            this.waitingSince = now;
            this.apply(this.rules.serveFor!(this.state, waits));
        }
        this.apply(this.rules.tick(this.state, dt, this.people().length > 1));
        if (!this.over && now - this.shown >= FRAME_MS) this.publish([]);
    }

    private apply({ state, events }: { state: S; events: any[] }): void {
        this.state = state;
        const ended = !this.over && this.rules.over(state);
        if (ended) {
            this.over = true;
            clearInterval(this.loop);
            this.ending = setTimeout(() => {
                for (const s of this.people()) this.host.dismiss(s);
            }, IDLE_MS * this.host.pace);
        }
        if (events.length) this.publish(events);
        if (!ended) return;
        const winners = winnersOf(this.rules.id, this.rules.view(state, false).context);
        this.host.finish(winners?.map((side) => (side ? 1 - this.frame : this.frame)) ?? null);
    }

    seatLeft(): void {
        this.left = true;
        const people = this.people();
        if (!people.length) return;
        if (!people.includes(this.frame)) {
            this.state = this.rules.turn(this.state);
            this.frame = people[0];
        }
        this.resume();
        if (this.votes.size && people.every((s) => this.votes.has(s))) this.again();
    }

    private publish(events: any[]): void {
        this.shown = Date.now();
        const kept = events.some((e) => e.type === 'started' || this.rules.loud.includes(e.type));
        for (const seat of this.people()) this.send(seat, events, kept);
        for (const seat of this.host.watched()) this.host.showWatchers(seat, 'table:view', this.viewOf(seat, events));
    }

    /** Nothing is hidden in these games: whoever watches sees what the players do. */
    watchView(seat: number): TableView {
        return this.viewOf(seat, []);
    }

    private viewOf(seat: number, events: any[]): TableView {
        const own = seat === this.frame;
        const { state, context } = this.rules.view(this.state, !own);
        return { state, context, events: own ? events : this.rules.turnEvents(events), turn: null, side: seat };
    }

    private send(seat: number, events: any[], kept: boolean): void {
        const view = this.viewOf(seat, events);
        const left = this.clock(seat);
        if (left !== null && left < this.stillMs * STILL_SHOWN) Object.assign(view, { clock: left, idle: true });
        if (kept) this.host.send(seat, 'table:view', view);
        else this.host.stream(seat, 'table:view', view);
    }
}

export function arcadeTable<S>(rules: ArcadeRules<S>): TableGame & { readonly arcade: ArcadeRules<S> } {
    return { id: rules.id, seats: 2, names: rules.names, arcade: rules, create: (host) => new ArcadeTable(rules, host) };
}
