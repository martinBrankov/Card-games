import type { Container } from 'pixi.js';
import { Avatar, turnColour } from '../../elements';
import type { TableStart, TableView } from '../../game/online/TableGame';
import { inviteOpponent } from './tableFriends';

/** The ring is full at this much (the usual time for a move, `game/online/meeting.ts`), ms. */
const FULL_MS = 30_000;
const TICK_MS = 200;
/** How a game calls the player on their own portrait. */
const OWN_NAMES = ['ТИ', 'ВИЕ'];
/** At a table for four whose portraits have no names (bridge: „Запад“): the picture by seat, clockwise. */
const PLACES = ['', 'avatarLeft', 'avatarPartner', 'avatarRight'];

/** Whose time runs, as the player reads it, and when it is over (`Date.now()`). */
export interface RunningTurn {
    label: string;
    /** It is this player's own time. */
    own: boolean;
    until: number;
    /** The seat from this side of the table (0: the bottom one), and who sits there. */
    seat: number;
    name: string;
    /** Not shown before this (`Date.now()`): the table still shows what the player before did. */
    from?: number;
}

/**
 * The time for a move in an online game: the seconds over the portrait of whoever plays and a ring round it, green at
 * first and bright red at the end (`Avatar`, `setClock`). A player without a portrait in the game gets a small round one
 * beside the title (`.turn-seats` in play.css). The server decides when the time is over; this only shows it.
 */
export class TurnClock {
    /** Where the game draws its parts (`ContainerGameHost`). */
    static scene: Container | null = null;
    private readonly node = document.createElement('div');
    private readonly discs = new Map<number, HTMLElement>();
    private people: TableStart['players'] = [];
    /** Seats that have a portrait, also while the game hides it (a flying torpedo). */
    private readonly pictured = new Set<number>();
    private turn: RunningTurn | null = null;
    private total = FULL_MS;
    private shown: Avatar | null = null;
    private ticking?: ReturnType<typeof setInterval>;

    constructor() {
        this.node.className = 'turn-seats';
    }

    /** Who sits at the table, by seat: whoever has no portrait stays beside the title for the whole game. */
    seats(people: TableStart['players']): void {
        this.people = people;
        this.pictured.clear();
        for (const disc of this.discs.values()) disc.remove();
        this.discs.clear();
    }

    /** `null`: nobody's time runs. */
    show(turn: RunningTurn | null): void {
        clearInterval(this.ticking);
        this.turn = turn;
        // some phases have more time than a move (placing the fleet)
        if (turn) this.total = Math.max(FULL_MS, turn.until - Date.now());
        this.step();
        if (turn || this.people.length) this.ticking = setInterval(() => this.step(), TICK_MS);
    }

    /** The game is over or the page leaves it. */
    clear(): void {
        this.seats([]);
        this.show(null);
        this.node.remove();
    }

    private step(): void {
        const { total } = this;
        const turn = this.turn && Date.now() >= (this.turn.from ?? 0) ? this.turn : null;
        const left = turn ? Math.max(0, turn.until - Date.now()) : 0;
        const { scene } = TurnClock;
        // the parts of the game are not there yet: nobody has a portrait, and the loader is no place for the seats
        if (document.body.classList.contains('game-loading')) return this.node.remove();
        // Belot's Emerald table hides the scene and shows the time by itself (core/belotEmerald)
        if (scene && !drawn(scene)) return this.node.remove();
        const avatars = scene ? portraits(scene) : [];
        const target = turn ? this.portrait(avatars, turn.seat, turn.name) : null;
        if (this.shown && this.shown !== target && !this.shown.destroyed) this.shown.commands.emit('setClock', null);
        this.shown = target;
        target?.commands.emit('setClock', { left, total });

        this.people.forEach(({ name }, seat) => this.portrait(avatars, seat, name) && this.pictured.add(seat));
        const without = this.people.flatMap(({ empty }, seat) => (empty || this.pictured.has(seat) ? [] : [seat]));
        if (turn && !target && !without.includes(turn.seat)) without.push(turn.seat);
        for (const [seat, disc] of this.discs) if (!without.includes(seat)) disc.remove(), this.discs.delete(seat);
        for (const seat of without) this.drawDisc(seat, turn?.seat === seat ? turn : null, left);
        if (!without.length) this.node.remove();
        else if (!this.node.isConnected) document.body.append(this.node);
    }

    /** The visible portrait of a seat, or null. */
    private portrait(avatars: Avatar[], seat: number, name: string): Avatar | null {
        const own = (avatar: Avatar) => avatar.picture?.endsWith('avatarPlayer') || OWN_NAMES.includes(avatar.displayName.toUpperCase());
        if (seat === 0) return avatars.find(own) ?? avatars.find((avatar) => name && avatar.displayName === name) ?? null;
        const others = avatars.filter((avatar) => !own(avatar));
        const same = others.filter((avatar) => name && avatar.displayName.toUpperCase().includes(name.toUpperCase()));
        // two guests may have the same name: they are in the order of the seats
        const before = this.people.filter((one, i) => i > 0 && i < seat && one.name === name).length;
        if (same.length) return same[before] ?? null;
        if (this.people.length === PLACES.length && others.length === 3) return others.find((avatar) => avatar.picture?.endsWith(PLACES[seat])) ?? null;
        return others.length === 1 && this.people.length <= 2 ? others[0] : null;
    }

    private drawDisc(seat: number, turn: RunningTurn | null, left: number): void {
        let disc = this.discs.get(seat);
        const name = this.people[seat]?.name || turn?.name || '';
        if (!disc) {
            disc = document.createElement(seat ? 'button' : 'div');
            disc.className = seat ? 'turn-seat' : 'turn-seat mine';
            disc.title = name;
            disc.setAttribute('aria-label', name);
            if (seat) disc.onclick = () => inviteOpponent(name);
            disc.append(document.createElement('b'), document.createElement('small'));
            this.discs.set(seat, disc);
            this.node.append(disc);
        }
        const [text, caption] = Array.from(disc.children);
        disc.classList.toggle('active', turn !== null);
        text.textContent = turn ? String(Math.ceil(left / 1000)) : seat || !OWN_NAMES.includes(name.toUpperCase()) ? name.slice(0, 1).toUpperCase() : name;
        caption.textContent = turn?.label === TOUCH ? TOUCH : '';
        disc.style.setProperty('--left', String(turn ? left / this.total : 0));
        disc.style.setProperty('--colour', turnColour(left, this.total));
    }
}

const seen = (node: Container): boolean => node.visible && node.renderable && node.alpha > 0.01;

function drawn(node: Container): boolean {
    for (let at: Container | null = node; at; at = at.parent) if (!seen(at)) return false;
    return !node.destroyed;
}

/** The visible portraits of a scene, back to front. */
function portraits(node: Container, found: Avatar[] = []): Avatar[] {
    if (!seen(node)) return found;
    if (node instanceof Avatar) found.push(node);
    else for (const child of node.children) portraits(child, found);
    return found;
}

/** A game without turns: the player has not touched the screen for a while. */
const TOUCH = 'Докосни екрана';

/** The label for a move of another player. */
export const turnOf = (name?: string): string => (name ? `Ход на ${name}` : 'Ход на съперника');
export const OWN_TURN = 'Твой ход';

/**
 * Whose time runs at a common table; null: nobody's, the player has already answered, or a plain bot plays (it takes no
 * time). `watching`: for somebody who only watches, every turn is somebody else's.
 */
export function tableTurn(view: TableView, until: number, players: TableStart['players'], watching = false): RunningTurn | null {
    const running = whoseTurn(view, until, players, watching);
    // a game may say how long the last play is seen on its table (`shown`, „Не се сърди, човече“)
    const last = (view.context as { shown?: { player: number; ms: number } | null } | undefined)?.shown;
    return running && last && last.player !== view.turn ? { ...running, from: Date.now() + last.ms } : running;
}

function whoseTurn({ clock, waiting, idle, turn }: TableView, until: number, players: TableStart['players'], watching: boolean): RunningTurn | null {
    if (clock === undefined || waiting) return null;
    const me = { seat: 0, name: players[0]?.name ?? '' };
    if (idle) return { ...me, own: true, label: TOUCH, until };
    // everybody at the same time: placing the fleet, passing cards
    if (turn === null) return { ...me, own: !watching, label: 'Остават', until };
    if (turn === 0 && !watching) return { ...me, own: true, label: OWN_TURN, until };
    const player = players[turn];
    return !player || player.bot ? null : { seat: turn, name: player.name, own: false, label: turnOf(player.name), until };
}

/** Whose time runs in the games with a server of their own (`chess:view`, `belot:view`); undefined: another message. A viewer (`online/watching.ts`) reads names. */
export function readTurn(type: string, view: Record<string, any>): RunningTurn | null | undefined {
    if (type === 'chess:view') {
        const { position, result, rules, clocks, turnStartedAt } = view.context;
        const bottom = position.turn === rules.playerColor;
        const own = bottom && view.watching === undefined;
        if (result || (!bottom && view.opponentBot)) return null;
        const name = (bottom ? view.watching : view.opponentName) ?? '';
        return { seat: bottom ? 0 : 1, name, own, label: own ? OWN_TURN : turnOf(name), until: Date.now() + clocks[position.turn] - (view.now - turnStartedAt) };
    }
    if (type === 'belot:view') {
        const { turn, clock } = view;
        // without a turn the clock is for reading the score; plain bots and seats that were left play at once
        if (!turn || !clock || view.bots[turn] || view.away?.includes(turn)) return null;
        const own = turn === 'south' && view.watched === undefined;
        return { seat: ['south', 'east', 'north', 'west'].indexOf(turn), name: view.names?.[turn] ?? '', own, label: own ? OWN_TURN : turnOf(view.names?.[turn]), until: Date.now() + clock.left };
    }
    return undefined;
}
