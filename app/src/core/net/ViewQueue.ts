import type { TableView } from '../../game/online/TableGame';

/** The next change waits for the game's own animation at most this long (`TableView.until`), ms. */
const HOLD_MS = 6_000;

/** A change of the game, and when the time of its turn is over: counted from its arrival, not from when it is shown. */
export interface Arrived {
    view: TableView;
    until: number;
}

export const arrive = (view: TableView): Arrived => ({ view, until: Date.now() + (view.clock ?? 0) });

/** The changes of a table in the game's own tempo: one that waits for an animation holds those after it. */
export class ViewQueue {
    private waiting: Arrived[] = [];
    private until: string | null = null;
    private holding?: ReturnType<typeof setTimeout>;

    constructor(private readonly show: (arrived: Arrived) => void) {}

    take(arrived: Arrived): void {
        const { view } = arrived;
        if (this.until && !view.pass) {
            this.waiting.push(arrived);
            return;
        }
        const held = this.until;
        this.show(arrived);
        if (held || !view.until) return;
        this.until = view.until;
        this.holding = setTimeout(() => this.release(), view.hold ?? HOLD_MS);
    }

    /** The game sent this event; true: it was the one that was waited for. */
    done(event: string): boolean {
        if (event !== this.until) return false;
        this.release();
        return true;
    }

    /** What waits is not needed any more (the whole table comes again). */
    clear(): void {
        clearTimeout(this.holding);
        this.until = null;
        this.waiting = [];
    }

    private release(): void {
        const { waiting } = this;
        this.clear();
        for (const arrived of waiting) this.take(arrived);
    }
}
