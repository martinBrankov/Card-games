import { Subscription } from 'rxjs';
import type { GameNetwork } from '../base/GameNetwork';
import type { BelotConfig } from './config';
import type { TableView } from './server';

/** A question to the player: a dialog of the game, or of the HTML view that shows it (answered with `answer`). */
export interface BelotQuestion {
    title: string;
    message: string;
    buttons: { label: string; value: string; gold?: boolean }[];
}

/** What the game shows of the online side. */
export interface OnlineEvents {
    /** The table as it is now; `previous`: as it was before (null: a new table). */
    table(view: TableView, previous: TableView | null): void;
    /** One line that stays until the next table: the search, the connection. `clear`: there is no table any more. */
    standby(text: string, clear: boolean): void;
    /** A question, or null when it is answered by itself. */
    question(question: BelotQuestion | null): void;
    /** A short line: a command that was refused, little time left. */
    notice(text: string): void;
}

/** The player is told when this much of a turn is left (ms). */
const HURRY_MS = 10_000;

/**
 * Belot through our server (`server/`, BelotServer): looks for a table, sends the player's commands and tells the game
 * what to show. It asks the player whether bots may take the free seats.
 */
export class BelotOnline {
    /** The last table from the server; null while there is none. */
    table: TableView | null = null;
    /** The open question, and the line shown while there is no table. */
    question: BelotQuestion | null = null;
    status = '';
    private asked: 'bots' | null = null;
    /** The server took the player from the table: only a new page looks for another one. */
    private ended = false;
    private hurry?: ReturnType<typeof setTimeout>;
    private readonly subscriptions = new Subscription();

    constructor(
        private readonly network: GameNetwork,
        private readonly texts: BelotConfig['texts']['online'],
        private readonly on: OnlineEvents,
    ) {}

    start(): void {
        const listen = <T>(type: string, handler: (payload: T) => void) => this.subscriptions.add(this.network.messages<T>(type).subscribe(handler));
        listen<TableView>('belot:view', (view) => this.show(view));
        listen<{ count: number }>('belot:waiting', ({ count }) => this.search(count));
        listen('belot:botOffer', () => this.ask('bots'));
        listen('belot:expired', () => this.join());
        listen('match:end', () => { this.ended = true; clearTimeout(this.hurry); this.dismiss(); });
        this.subscriptions.add(this.network.state$.subscribe((state) => {
            // Back from a lost connection the table goes on; after a match only the player asks for another one.
            if (state === 'open' && !this.ended && this.table?.phase !== 'matchOver') this.join();
            if (state === 'reconnecting') this.standby(this.texts.reconnecting);
        }));
        void this.network.connect().catch(() => this.offline());
    }

    destroy(): void {
        clearTimeout(this.hurry);
        this.subscriptions.unsubscribe();
        this.network.destroy();
    }

    /** A new match: our server looks for a table (or gives the player's own back). */
    join(): void {
        if (!this.table || this.table.phase === 'matchOver') this.search(0);
        void this.network.request('belot:join').catch(() => this.offline());
    }

    /** „Напусни масата“: the server plays the player's cards on, and the search starts again. */
    leave(): void {
        this.search(0);
        void this.network.request('belot:leave').catch(() => this.offline());
    }

    send(action: 'bid' | 'play' | 'next', payload: Record<string, unknown> = {}): void {
        if (!this.table) return;
        if (action === 'next') this.standby(this.texts.others);
        void this.network
            .request('belot:' + action, { ...payload, revision: this.table.revision })
            .catch(() => this.on.notice(this.texts.refused));
    }

    /** The answer to the open question (closed without one: keep waiting, or play on). */
    answer(value: string): void {
        const asked = this.asked;
        this.asked = this.question = null;
        if (!asked) return;
        const command = value === 'bots' ? 'belot:bot' : 'belot:wait';
        void this.network.request(command).catch(() => undefined);
    }

    private show(view: TableView): void {
        const previous = this.table;
        this.table = view;
        this.dismiss();
        this.on.table(view, previous);
        clearTimeout(this.hurry);
        const left = view.turn === 'south' ? (view.clock?.left ?? 0) : 0;
        if (left > HURRY_MS) this.hurry = setTimeout(() => this.on.notice(this.texts.hurry.replace('{n}', String(HURRY_MS / 1000))), left - HURRY_MS);
    }

    /** No table: `count` players wait so far (0: not known yet). */
    private search(count: number): void {
        this.table = null;
        clearTimeout(this.hurry);
        if (!count) this.dismiss();
        this.standby(this.texts.searching + (count ? ' · ' + this.texts.found.replace('{n}', String(count)) : '…'), true);
    }

    private offline(): void {
        this.standby(this.texts.offline);
    }

    private standby(text: string, clear = false): void {
        this.status = text;
        this.on.standby(text, clear);
    }

    private ask(about: 'bots'): void {
        if (this.asked) return;
        this.asked = about;
        const { title, message, yes, no } = this.texts.questions[about];
        const buttons = [{ label: yes, value: about, gold: true }, ...(no ? [{ label: no, value: 'no' }] : [])];
        this.question = { title, message, buttons };
        this.on.question(this.question);
    }

    private dismiss(): void {
        if (!this.asked) return;
        this.asked = this.question = null;
        this.on.question(null);
    }
}
