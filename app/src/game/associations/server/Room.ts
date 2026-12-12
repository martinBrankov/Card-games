import { DEFAULT_RULES, cleanClue, cleanName, dealTables, scoreRound, standings, validPair, type AssociationsRules, type Pair } from '../rules';
import { BOT_NAMES, botClues, botGuess } from './bots';
import type { ErrorCode, Phase, PlayerView, RevealView, RoomInfo, View } from './protocol';

/** Time and timers, injected so the simulations can run a whole game instantly. */
export interface Clock {
    now(): number;
    /** Run `fn` after `ms`; returns a function that cancels it. */
    after(ms: number, fn: () => void): () => void;
}

export const realClock: Clock = {
    now: () => Date.now(),
    after(ms, fn) {
        const timer = setTimeout(fn, ms);
        return () => clearTimeout(timer);
    },
};

/** A refused request; `code` goes back to the client as the reply's error. */
export class RoomError extends Error {
    constructor(readonly code: ErrorCode) {
        super(code);
        this.name = 'RoomError';
    }
}

interface Player {
    id: string;
    name: string;
    token: string;
    bot: boolean;
    connected: boolean;
    score: number;
}

export interface RoomOptions {
    code: string;
    name: string;
    clock: Clock;
    random: () => number;
    /** New session tokens (unguessable on the real server). */
    token: () => string;
    rules?: Partial<AssociationsRules>;
    /** Bots think for this long (ms) before they act. */
    botDelay?: [number, number];
    /** Called after every change (the server sends everyone a new view). */
    onChange: (room: Room) => void;
}

/**
 * One game room, authoritative: it alone decides phases, deadlines and points.
 *
 *   lobby ─start (3–6)→ clue ─leader confirms→ guess ─all answered / 45 s→ reveal ─8 s→ clue (next leader) … → over
 *                        └─60 s without clues → reveal (no points)
 *
 * Every player leads once, in the order they joined. Points are added exactly once per round
 * (in `finishRound`), so a repeated message can't change them: a second confirmation is refused.
 */
export class Room {
    readonly code: string;
    readonly name: string;
    readonly rules: AssociationsRules;
    private readonly clock: Clock;
    private readonly random: () => number;
    private readonly token: () => string;
    private readonly botDelay: [number, number];
    private readonly onChange: (room: Room) => void;

    private players: Player[] = [];
    private hostId = '';
    private nextId = 1;
    private _phase: Phase = 'lobby';
    private round = 0;
    private tables: string[][] = [];
    private target: Pair | null = null;
    private clues: [string, string] | null = null;
    private guesses = new Map<string, Pair>();
    private deadline: number | null = null;
    private reveal: RevealView | null = null;
    private history: Record<string, number>[] = [];
    private cancelTimer: (() => void) | null = null;
    private readonly botTimers = new Set<() => void>();
    /** Last time somebody human was connected (for expiring empty rooms). */
    lastActive: number;

    constructor(options: RoomOptions) {
        this.code = options.code;
        this.name = options.name;
        this.rules = { ...DEFAULT_RULES, ...options.rules };
        this.clock = options.clock;
        this.random = options.random;
        this.token = options.token;
        this.botDelay = options.botDelay ?? [1200, 3500];
        this.onChange = options.onChange;
        this.lastActive = this.clock.now();
    }

    get phase(): Phase {
        return this._phase;
    }

    get info(): RoomInfo {
        return { code: this.code, name: this.name, players: this.players.length, maxPlayers: this.rules.maxPlayers };
    }

    /** Somebody (not a bot) is connected. */
    get hasPeople(): boolean {
        return this.players.some((p) => p.connected && !p.bot);
    }

    playerByToken(token: unknown): string | null {
        if (typeof token !== 'string') return null;
        return this.players.find((p) => p.token === token && !p.bot)?.id ?? null;
    }

    tokenOf(id: string): string {
        return this.player(id).token;
    }

    // ---------------------------------------------------------------- lobby

    /** A new player (lobby only); the first one is the host. */
    join(name: unknown, bot = false): string {
        if (this._phase !== 'lobby') throw new RoomError('started');
        if (this.players.length >= this.rules.maxPlayers) throw new RoomError('full');
        const clean = cleanName(name, this.rules);
        if (!clean) throw new RoomError('badName');
        const player: Player = { id: `p${this.nextId++}`, name: this.uniqueName(clean), token: this.token(), bot, connected: true, score: 0 };
        this.players.push(player);
        if (!this.hostId) this.hostId = player.id;
        this.changed();
        return player.id;
    }

    fillLobby(by: string): void {
        if (this.phase !== 'lobby' || this.hostId !== by || !this.hasPeople) return;
        while (this.players.length < this.rules.minPlayers) this.addBot(by);
    }

    addBot(by: string): void {
        this.mustBeHost(by);
        const used = new Set(this.players.map((p) => p.name));
        this.join(BOT_NAMES.find((n) => !used.has(n)) ?? `Бот ${this.players.length + 1}`, true);
    }

    /** Leaves the room: in the lobby the seat is freed, in a game it stays (the player only goes offline). */
    leave(id: string): void {
        if (this._phase === 'lobby') {
            this.players = this.players.filter((p) => p.id !== id);
            if (this.hostId === id) this.hostId = this.players.find((p) => !p.bot)?.id ?? '';
            if (!this.players.some((p) => !p.bot)) this.players = [];
            this.changed();
        } else this.setConnected(id, false);
    }

    setConnected(id: string, connected: boolean): void {
        const player = this.players.find((p) => p.id === id);
        if (!player || player.connected === connected) return;
        player.connected = connected;
        this.lastActive = this.clock.now();
        this.changed();
    }

    start(by: string): void {
        this.mustBeHost(by);
        if (this._phase !== 'lobby') throw new RoomError('phase');
        if (this.players.length < this.rules.minPlayers) throw new RoomError('tooFew');
        this.tables = dealTables(this.players.length, this.random, undefined, this.rules.tableSize);
        this.round = 0;
        this.history = [];
        this.nextRound();
    }

    // ---------------------------------------------------------------- moves

    /** The leader's two cards and two clues. */
    submitClues(by: string, round: unknown, cards: unknown, clues: unknown): void {
        this.checkMove(by, round, 'clue');
        if (by !== this.leader) throw new RoomError('notYourTurn');
        if (this.target) throw new RoomError('already');
        const pair = validPair(cards, this.table);
        if (!pair) throw new RoomError('badCards');
        const list = Array.isArray(clues) && clues.length === 2 ? clues.map((c) => cleanClue(c, this.rules)) : [];
        if (list.length !== 2 || list.some((c) => c === null)) throw new RoomError('badClue');
        this.target = pair;
        this.clues = [list[0]!, list[1]!];
        this.enter('guess', this.rules.guessTime);
        for (const p of this.players) if (p.bot && p.id !== this.leader) this.botAct(() => this.botAnswers(p.id));
    }

    /** One answer: a card for each clue, confirmed once. */
    submitGuess(by: string, round: unknown, cards: unknown): void {
        this.checkMove(by, round, 'guess');
        if (by === this.leader) throw new RoomError('notYourTurn');
        if (this.guesses.has(by)) throw new RoomError('already');
        const pair = validPair(cards, this.table);
        if (!pair) throw new RoomError('badCards');
        this.guesses.set(by, pair);
        if (this.players.every((p) => p.id === this.leader || this.guesses.has(p.id))) this.finishRound();
        else this.changed();
    }

    // ---------------------------------------------------------------- views

    view(id: string): View {
        const now = this.clock.now();
        const isLeader = id === this.leader;
        const mine = this._phase === 'clue' || this._phase === 'guess' ? (isLeader ? this.target : (this.guesses.get(id) ?? null)) : null;
        const confirmed = this._phase === 'clue' ? (this.target ? [this.leader!] : []) : this._phase === 'guess' ? [...this.guesses.keys()] : [];
        return {
            code: this.code,
            name: this.name,
            phase: this._phase,
            you: id,
            host: this.hostId,
            players: this.players.map((p): PlayerView => ({ id: p.id, name: p.name, score: p.score, connected: p.connected, bot: p.bot })),
            round: this.round,
            rounds: this._phase === 'lobby' ? this.players.length : this.tables.length,
            leader: this.leader,
            table: this._phase === 'lobby' ? [] : [...this.table],
            clues: this._phase === 'guess' || this._phase === 'reveal' ? (this.clues ?? this.reveal?.clues ?? null) : null,
            mine,
            confirmed,
            remaining: this.deadline === null ? null : Math.max(0, this.deadline - now),
            reveal: this._phase === 'reveal' || this._phase === 'over' ? this.reveal : null,
            history: this.history.map((h) => ({ ...h })),
            standings: this._phase === 'over' ? standings(this.players) : null,
            now,
        };
    }

    /** Every player id (the server sends each one their own view). */
    get playerIds(): string[] {
        return this.players.map((p) => p.id);
    }

    isBot(id: string): boolean {
        return this.players.find((p) => p.id === id)?.bot ?? false;
    }

    dispose(): void {
        this.cancelTimer?.();
        for (const cancel of this.botTimers) cancel();
        this.botTimers.clear();
    }

    // ---------------------------------------------------------------- internals

    private get leader(): string | null {
        return this.round > 0 ? (this.players[this.round - 1]?.id ?? null) : null;
    }

    private get table(): string[] {
        return this.tables[this.round - 1] ?? [];
    }

    private player(id: string): Player {
        const player = this.players.find((p) => p.id === id);
        if (!player) throw new RoomError('notInRoom');
        return player;
    }

    private mustBeHost(id: string): void {
        this.player(id);
        if (id !== this.hostId) throw new RoomError('notHost');
    }

    /** Same room, same round, the phase the move belongs to. */
    private checkMove(by: string, round: unknown, phase: Phase): void {
        this.player(by);
        if (round !== this.round) throw new RoomError('stale');
        if (this._phase !== phase) throw new RoomError(this._phase === 'reveal' || this._phase === 'over' ? 'stale' : 'phase');
    }

    private uniqueName(name: string): string {
        const used = new Set(this.players.map((p) => p.name));
        if (!used.has(name)) return name;
        for (let n = 2; ; n++) if (!used.has(`${name} ${n}`)) return `${name} ${n}`;
    }

    private nextRound(): void {
        this.round++;
        this.target = null;
        this.clues = null;
        this.guesses = new Map();
        this.reveal = null;
        this.enter('clue', this.rules.clueTime);
        const leader = this.player(this.leader!);
        if (leader.bot) this.botAct(() => this.botLeads(leader.id));
    }

    /** A new phase with its own deadline (or none). */
    private enter(phase: Phase, time: number | null): void {
        this.cancelTimer?.();
        this.cancelTimer = null;
        this._phase = phase;
        this.deadline = time === null ? null : this.clock.now() + time;
        if (time !== null) this.cancelTimer = this.clock.after(time, () => this.onDeadline(phase));
        this.changed();
    }

    private onDeadline(phase: Phase): void {
        if (this._phase !== phase) return;
        this.cancelTimer = null;
        if (phase === 'clue' || phase === 'guess') this.finishRound();
        else if (phase === 'reveal') {
            if (this.round >= this.tables.length) this.enter('over', null);
            else this.nextRound();
        }
    }

    /** Points of the round, added once, then the reveal screen. */
    private finishRound(): void {
        const leader = this.leader!;
        const guesses = new Map<string, Pair | null>();
        for (const p of this.players) if (p.id !== leader) guesses.set(p.id, this.guesses.get(p.id) ?? null);
        const gains = this.target ? scoreRound(leader, this.target, guesses) : Object.fromEntries(this.players.map((p) => [p.id, 0]));
        for (const p of this.players) p.score += gains[p.id] ?? 0;
        this.history.push({ ...gains });
        this.reveal = {
            round: this.round,
            leader,
            target: this.target,
            clues: this.clues,
            guesses: Object.fromEntries(guesses),
            gains,
        };
        for (const cancel of this.botTimers) cancel();
        this.botTimers.clear();
        this.enter('reveal', this.rules.revealTime);
    }

    private botAct(act: () => void): void {
        const [min, max] = this.botDelay;
        const cancel = this.clock.after(min + this.random() * (max - min), () => {
            this.botTimers.delete(cancel);
            try {
                act();
            } catch {
                // the phase moved on meanwhile – nothing to do
            }
        });
        this.botTimers.add(cancel);
    }

    private botLeads(id: string): void {
        const move = botClues(this.table, this.random);
        this.submitClues(id, this.round, move.cards, move.clues);
    }

    private botAnswers(id: string): void {
        if (!this.clues) return;
        this.submitGuess(id, this.round, botGuess(this.table, this.clues, this.random));
    }

    private changed(): void {
        this.onChange(this);
    }
}
