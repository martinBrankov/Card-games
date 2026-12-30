import type { TableView } from '../../game/online/TableGame';

/** The next change waits for the game's own animation at most this long (`TableView.until`), ms. */
const HOLD_MS = 6_000;

/** The changes of a table in the game's own tempo: one that waits for an animation holds those after it. */
export class ViewQueue {
    private waiting: TableView[] = [];
    private until: string | null = null;
    private holding?: ReturnType<typeof setTimeout>;

    constructor(private readonly show: (view: TableView) => void) {}

    take(view: TableView): void {
        if (this.until && !view.pass) {
            this.waiting.push(view);
            return;
        }
        const held = this.until;
        this.show(view);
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
        for (const view of waiting) this.take(view);
    }
}
