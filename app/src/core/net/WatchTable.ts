import { NEVER, ReplaySubject, Subscription } from 'rxjs';
import type { GameNetwork } from '../../game/base/GameNetwork';
import type { GameTable } from '../../game/base/GameTable';
import type { TableStart, TableView } from '../../game/online/TableGame';
import { ViewQueue } from './ViewQueue';

/**
 * A table somebody watches, for the games of `game/online`: the same changes the players get, from the side of the one
 * who shared it. The game shows them as its own; what it wants to do goes nowhere.
 */
export class WatchTable implements GameTable {
    names: [string, string][] = [];
    /** The player at the bottom of the screen. */
    watching = '';
    readonly messages$ = NEVER;
    private readonly views = new ReplaySubject<TableView>();
    readonly views$ = this.views.asObservable();
    private readonly queue = new ViewQueue((view) => {
        this.views.next(view);
        this.ready();
    });
    private readonly listening = new Subscription();
    private ready!: () => void;
    /** The names and the first picture of the game are here. */
    readonly joined = new Promise<void>((resolve) => (this.ready = resolve));

    constructor(network: GameNetwork) {
        this.listening.add(
            network.messages<TableStart>('table:start').subscribe(({ players, names }) => {
                // also after a lost connection: the whole table comes again
                this.queue.clear();
                this.names = names;
                this.watching = players[0].name;
            })
        );
        this.listening.add(network.messages<TableView>('table:view').subscribe((view) => this.queue.take(view)));
        void network.connect().catch(() => undefined); // it tries again by itself
    }

    send(event: { type: string }): void {
        this.queue.done(event.type);
    }

    restart(): void {
        // the players decide
    }

    tell(): void {
        // nothing to say
    }

    destroy(): void {
        this.listening.unsubscribe();
        this.queue.clear();
        this.views.complete();
    }
}
