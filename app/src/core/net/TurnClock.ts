import type { TableStart, TableView } from '../../game/online/TableGame';

/** The bar is full at this much (the usual time for a move, `game/online/meeting.ts`), ms. */
const FULL_MS = 30_000;
/** The clock turns red and beats when so little is left, ms. */
const HURRY_MS = 10_000;
const TICK_MS = 200;

/** Whose time runs, as the player reads it, and when it is over (`Date.now()`). */
export interface RunningTurn {
    label: string;
    /** It is this player's own time. */
    own: boolean;
    until: number;
}

/**
 * The time for a move in an online game, always on the screen: a small plate under the title with the seconds left and
 * a bar that empties, golden on the player's own turn and quiet on somebody else's. The server decides when the time is
 * over; this only shows it. Plain DOM, the same over every game (`.turn-clock` in play.css).
 */
export class TurnClock {
    private readonly node = document.createElement('div');
    private readonly label = document.createElement('span');
    private readonly seconds = document.createElement('b');
    private turn: RunningTurn | null = null;
    private total = FULL_MS;
    private ticking?: ReturnType<typeof setInterval>;

    constructor() {
        this.node.className = 'turn-clock';
        this.node.setAttribute('role', 'timer');
        const plate = document.createElement('div');
        plate.append(this.label, this.seconds);
        this.node.append(plate);
    }

    /** `null`: nobody's time runs. */
    show(turn: RunningTurn | null): void {
        clearInterval(this.ticking);
        this.turn = turn;
        if (!turn) return this.node.remove();
        // some phases have more time than a move (placing the fleet)
        this.total = Math.max(FULL_MS, turn.until - Date.now());
        this.label.textContent = turn.label;
        this.node.classList.toggle('own', turn.own);
        this.step();
        if (!this.node.isConnected) document.body.append(this.node);
        this.ticking = setInterval(() => this.step(), TICK_MS);
    }

    private step(): void {
        const left = Math.max(0, this.turn!.until - Date.now());
        this.seconds.textContent = `${Math.ceil(left / 1000)} сек.`;
        this.node.style.setProperty('--left', String(left / this.total));
        this.node.classList.toggle('hurry', this.turn!.own && left <= HURRY_MS);
    }
}

/** The label for a move of another player. */
export const turnOf = (name?: string): string => (name ? `Ход на ${name}` : 'Ход на съперника');
export const OWN_TURN = 'Твой ход';

/**
 * Whose time runs at a common table; null: nobody's, the player has already answered, or a plain bot plays (it takes no
 * time). `watching`: for somebody who only watches, every turn is somebody else's.
 */
export function tableTurn({ clock, waiting, idle, turn }: TableView, until: number, players: TableStart['players'], watching = false): RunningTurn | null {
    if (clock === undefined || waiting) return null;
    if (idle) return { own: true, label: 'Докосни екрана', until };
    // everybody at the same time: placing the fleet, passing cards
    if (turn === null) return { own: !watching, label: 'Остават', until };
    if (turn === 0 && !watching) return { own: true, label: OWN_TURN, until };
    const player = players[turn];
    return !player || player.bot ? null : { own: false, label: turnOf(player.name), until };
}

/** Whose time runs in the games with a server of their own (`chess:view`, `belot:view`); undefined: another message. A viewer (`online/watching.ts`) reads names. */
export function readTurn(type: string, view: Record<string, any>): RunningTurn | null | undefined {
    if (type === 'chess:view') {
        const { position, result, rules, clocks, turnStartedAt } = view.context;
        const bottom = position.turn === rules.playerColor;
        const own = bottom && view.watching === undefined;
        if (result || (!bottom && view.opponentBot)) return null;
        return { own, label: own ? OWN_TURN : turnOf(bottom ? view.watching : view.opponentName), until: Date.now() + clocks[position.turn] - (view.now - turnStartedAt) };
    }
    if (type === 'belot:view') {
        const { turn, clock } = view;
        // without a turn the clock is for reading the score; plain bots and seats that were left play at once
        if (!turn || !clock || view.bots[turn] || view.away?.includes(turn)) return null;
        const own = turn === 'south' && view.watched === undefined;
        return { own, label: own ? OWN_TURN : turnOf(view.names?.[turn]), until: Date.now() + clock.left };
    }
    return undefined;
}
