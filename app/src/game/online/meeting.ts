/**
 * What every online game does around its rules, the same at the common tables, in chess and in Belot: the players who
 * were found see each other's record and accept or look for somebody else, and whoever leaves or lets the time of a move
 * run out loses.
 *
 * To a player: `match:waiting` (`{ players, me, of }`: who waits with them so far, every time somebody comes or goes),
 * `match:found` (`{ players, me, ms }`), `match:accepted` (`{ count, of }`), `match:off` (`{ own, name }`:
 * the search goes on), `match:play` (`{ on, opponents }`), `match:away` / `match:back` (`{ name }`), `match:left`
 * (`{ name, why, won, ms }`: go on with a bot?), `match:end` (`{ won, why }`), and those of `moreTime.ts`.
 * From a player: `match:answer` (`{ yes }`), `match:bot` (`{ yes }`), `match:leave`.
 */

/** Time for a move; whoever lets it run out loses, unless all the others give them the same once more (`moreTime.ts`). */
export const TURN_MS = 30_000;
/** Time to accept the players who were found; no answer accepts them. */
export const MEET_MS = 60_000;
/** Time to say whether the game goes on with a bot after the opponent left, or whether a late player gets more time; no answer is a no. */
export const CHOICE_MS = 15_000;
/** A connection away for less than this is not counted as lost. */
export const DROP_MS = 5_000;
/** Whoever looked for somebody else does not get the same people for so long. */
const AVOID_MS = 60_000;

/** A player's games so far at one game. */
export interface PlayerRecord {
    rating: number;
    wins: number;
    losses: number;
    /** Games left before their end. */
    leaves: number;
    /** Connections lost during a game. */
    drops: number;
}

/** A player as the others see them before the game. `record`: none for guests. */
export interface MetPlayer {
    name: string;
    record?: PlayerRecord;
}

/** How a game ended for the people at it (their ids). `against`: the opponents of somebody who lost while the others play on. */
export interface Outcome {
    won: string[];
    lost: string[];
    drew: string[];
    against?: string[];
}

/** A player's table that still goes on, for the lobby. `left`: the time of their move if it is their turn, ms. */
export interface OpenTable {
    left: number | null;
    opponents: string[];
}

interface Rules {
    card(id: string): MetPlayer;
    tell(id: string, type: string, payload: unknown): void;
    /** Everybody accepted. */
    seat(people: string[]): void;
    /** Somebody looks for other players: `rest` wait again, before the others, then `by` too (not if they are `gone`). */
    back(rest: string[], by: string, gone: boolean): void;
    /** People who avoided each other may meet again. */
    again(): void;
}

interface Meeting {
    people: string[];
    accepted: Set<string>;
    timer: ReturnType<typeof setTimeout>;
}

/** The meetings of one waiting room. */
export class Matchmaking {
    private readonly meetings = new Map<string, Meeting>();
    /** Pairs that do not meet for now. */
    private readonly avoided = new Map<string, ReturnType<typeof setTimeout>>();

    constructor(private readonly rules: Rules, private readonly pace = 1) {}

    /** The first `size` of the waiting who may meet, or null. */
    gather(waiting: readonly string[], size: number): string[] | null {
        for (let first = 0; first + size <= waiting.length; first++) {
            const group: string[] = [];
            for (const id of waiting.slice(first)) {
                if (!group.some((other) => this.avoids(id, other))) group.push(id);
                if (group.length === size) return group;
            }
        }
        return null;
    }

    avoids(a: string, b: string): boolean {
        return this.avoided.has(this.pair(a, b));
    }

    /** Everybody who waits sees the others they may meet, of a table for `size`. */
    tellWaiting(waiting: readonly string[], size: number): void {
        for (const id of waiting) {
            const others = waiting.filter((other) => other !== id && !this.avoids(id, other)).slice(0, size - 1);
            this.rules.tell(id, 'match:waiting', { players: others.map((other) => this.rules.card(other)), me: this.rules.card(id), of: size });
        }
    }

    propose(people: string[]): void {
        const ms = MEET_MS * this.pace;
        const meeting: Meeting = { people, accepted: new Set(), timer: setTimeout(() => this.start(meeting), ms) };
        for (const id of people) this.meetings.set(id, meeting);
        for (const id of people) {
            const players = people.filter((other) => other !== id).map((other) => this.rules.card(other));
            this.rules.tell(id, 'match:found', { players, me: this.rules.card(id), ms });
        }
    }

    has(id: string): boolean {
        return this.meetings.has(id);
    }

    answer(id: string, yes: boolean): void {
        const meeting = this.meetings.get(id);
        if (!meeting) return;
        if (!yes) return this.off(meeting, id, false);
        meeting.accepted.add(id);
        if (meeting.accepted.size === meeting.people.length) return this.start(meeting);
        for (const other of meeting.people) this.rules.tell(other, 'match:accepted', { count: meeting.accepted.size, of: meeting.people.length });
    }

    /** The player is not there any more. */
    gone(id: string): void {
        const meeting = this.meetings.get(id);
        if (meeting) this.off(meeting, id, true);
    }

    dispose(): void {
        for (const { timer } of this.meetings.values()) clearTimeout(timer);
        for (const timer of this.avoided.values()) clearTimeout(timer);
        this.meetings.clear();
        this.avoided.clear();
    }

    private start(meeting: Meeting): void {
        this.close(meeting);
        this.rules.seat(meeting.people);
    }

    private off(meeting: Meeting, by: string, gone: boolean): void {
        this.close(meeting);
        const rest = meeting.people.filter((id) => id !== by);
        if (!gone) for (const id of rest) this.avoid(by, id);
        const { name } = this.rules.card(by);
        for (const id of rest) this.rules.tell(id, 'match:off', { own: false, name });
        if (!gone) this.rules.tell(by, 'match:off', { own: true });
        this.rules.back(rest, by, gone);
    }

    private close(meeting: Meeting): void {
        clearTimeout(meeting.timer);
        for (const id of meeting.people) this.meetings.delete(id);
    }

    private avoid(a: string, b: string): void {
        const pair = this.pair(a, b);
        clearTimeout(this.avoided.get(pair));
        const timer = setTimeout(() => {
            this.avoided.delete(pair);
            this.rules.again();
        }, AVOID_MS * this.pace);
        (timer as unknown as { unref?(): void }).unref?.();
        this.avoided.set(pair, timer);
    }

    private pair(a: string, b: string): string {
        return a < b ? a + '\n' + b : b + '\n' + a;
    }
}
