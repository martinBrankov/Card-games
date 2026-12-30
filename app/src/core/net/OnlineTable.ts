import { ReplaySubject, Subject, Subscription } from 'rxjs';
import type { GameNetwork } from '../../game/base/GameNetwork';
import type { GameTable } from '../../game/base/GameTable';
import type { TableStart, TableView } from '../../game/online/TableGame';
import { TablePanel } from './TablePanel';
import { OWN_TURN, TurnClock, turnOf, type RunningTurn } from './TurnClock';

/** The next change waits for the game's own animation at most this long (`TableView.until`), ms. */
const HOLD_MS = 6_000;
/** No connection for this long: the player hears about it. */
const CONNECT_MS = 12_000;

/** A change of the game, and when the time of its turn is over: counted from its arrival, not from when it is shown. */
interface Arrived {
    view: TableView;
    until: number;
}

/** What the page does for a table: where „new game“ and „leave“ lead. */
export interface TablePage {
    /** Looks for a new table (the same address again). */
    again(): void;
    /** Back to the choice „against people / against the computer“. */
    leave(): void;
}

/**
 * The player's end of a table on our server (`game/online/TableServer`): looks for players, asks about bots, resolves
 * once everybody has a seat, brings the changes to the game in its own tempo and tells the player what happens at the
 * table (somebody left, the others wait, the connection broke).
 */
export class OnlineTable implements GameTable {
    names: [string, string][] = [];
    private readonly views = new ReplaySubject<TableView>();
    readonly views$ = this.views.asObservable();
    private readonly others = new Subject<{ type: string; payload: unknown }>();
    readonly messages$ = this.others.asObservable();
    private readonly panel = new TablePanel();
    private readonly clock = new TurnClock();
    private readonly listening = new Subscription();
    /** The last numbered message (`resume` after a lost connection). */
    private last = 0;
    private playing = false;
    private closed = false;
    /** Changes that wait for an animation of the game, and what releases them. */
    private queue: Arrived[] = [];
    /** The newest change, shown or waiting. */
    private newest: Arrived | null = null;
    private shown: Arrived | null = null;
    private until: string | null = null;
    private holding?: ReturnType<typeof setTimeout>;
    private readonly latest = new Map<string, { at: number; event: { type: string } | null; timer?: ReturnType<typeof setTimeout> }>();
    private players: TableStart['players'] = [];
    private ready!: () => void;
    /** Everybody has a seat and the first picture of the game is here. */
    readonly joined = new Promise<void>((resolve) => (this.ready = resolve));

    constructor(private readonly network: GameNetwork, private readonly page: TablePage, private readonly seats: number) {
        const lost = setTimeout(() => this.noConnection(), CONNECT_MS);
        this.listening.add(() => clearTimeout(lost));
        this.listening.add(
            network.state$.subscribe((state) => {
                if (this.closed) return;
                if (state === 'open') {
                    clearTimeout(lost);
                    this.panel.note(null, 'line');
                    network.send('table:join', this.playing ? { resume: this.last } : {});
                } else if (state === 'reconnecting' && this.playing) this.panel.note('Връзката прекъсна. Свързваме те отново…', 'line');
            })
        );
        this.listening.add(network.received$.subscribe(({ type, payload, replyTo }) => !replyTo && type.startsWith('table:') && this.receive(type, payload as Record<string, any>)));
        // the opponents are gone: nobody's time runs until the player has decided
        this.listening.add(network.messages('match:left').subscribe(() => this.clock.show(null)));
        this.search(1);
        void network.connect().catch(() => undefined); // it tries again by itself
    }

    // ---------------------------------------------------------------- the game's side

    send(event: { type: string }, every?: number): void {
        if (event.type === this.until) return this.release();
        if (every === undefined) {
            this.flush();
            return this.network.send('table:event', { event });
        }
        const entry = this.latest.get(event.type) ?? { at: 0, event: null };
        this.latest.set(event.type, entry);
        const wait = entry.at + every - Date.now();
        entry.event = event;
        if (wait <= 0) this.flush(event.type);
        else entry.timer ??= setTimeout(() => this.flush(event.type), wait);
    }

    /** Sends what the finger did last, before anything that depends on it. */
    private flush(only?: string): void {
        for (const [type, entry] of this.latest) {
            if (only && only !== type) continue;
            clearTimeout(entry.timer);
            entry.timer = undefined;
            if (!entry.event) continue;
            this.network.send('table:event', { event: entry.event });
            entry.at = Date.now();
            entry.event = null;
        }
    }

    restart(): void {
        this.send({ type: '@start' });
    }

    tell(type: string, payload: unknown): void {
        this.network.send(type, payload);
    }

    destroy(): void {
        if (!this.closed) this.network.send('table:leave');
        this.closed = true;
        this.listening.unsubscribe();
        this.clock.show(null);
        clearTimeout(this.holding);
        for (const { timer } of this.latest.values()) clearTimeout(timer);
        this.panel.destroy();
        this.views.complete();
        this.others.complete();
    }

    // ---------------------------------------------------------------- the server's side

    private receive(type: string, payload: Record<string, any> = {}): void {
        if (this.closed) return;
        if (Number.isInteger(payload.n)) {
            if (payload.n <= this.last) return;
            this.last = payload.n;
        }
        if (type === 'table:waiting') return this.search(payload.here);
        if (type === 'table:botOffer') return this.offerBots(payload.here);
        if (type === 'table:start') {
            const start = payload as TableStart;
            this.playing = true;
            this.players = start.players;
            this.names = start.names;
            return this.panel.close();
        }
        if (type === 'table:view') {
            const view = payload as TableView;
            this.newest = { view, until: Date.now() + (view.clock ?? 0) };
            return this.take(this.newest);
        }
        if (type === 'table:clock') return this.setClock(payload.left);
        if (type === 'table:left') return this.panel.note(`${payload.name} ${payload.why === 'time' ? 'не игра навреме' : 'напусна'} и губи.`, 'line', 5_000);
        if (type === 'table:ask') return this.panel.ask('Предложение', 'Другият играч предлага реми. Приемаш ли?', [
            { text: 'Приемам', primary: true, work: () => this.network.send('table:answer', { yes: true }) },
            { text: 'Играем нататък', work: () => this.network.send('table:answer', { yes: false }) },
        ]);
        if (type === 'table:hurry') return this.panel.countdown(payload.restart ? 'Другите искат нова игра. Чакат те още' : 'Другите чакат теб още', payload.ms, 'line');
        if (type === 'table:playing') return this.panel.ask('Играта още върви', 'Ако търсиш нова игра, напускаш тази маса и губиш.', [
            { text: 'Оставам', primary: true, work: () => undefined },
            { text: 'Напускам', work: () => this.goodbye(() => this.page.again()) },
        ]);
        if (type === 'table:search') return this.goodbye(() => this.page.again());
        if (type === 'table:closed') return this.over(payload.reason);
        this.others.next({ type, payload });
    }

    /** After a lost connection the missed changes come with the time they had then; this is what is left now. */
    private setClock(left: number): void {
        if (!this.newest) return;
        this.newest.until = Date.now() + left;
        if (this.shown === this.newest) this.showClock(this.newest);
    }

    private take(arrived: Arrived): void {
        const { view } = arrived;
        if (view.pass && this.until) return this.show(arrived);
        if (this.until) {
            this.queue.push(arrived);
            return;
        }
        this.show(arrived);
        if (view.until) {
            this.until = view.until;
            this.holding = setTimeout(() => this.release(), view.hold ?? HOLD_MS);
        }
    }

    private release(): void {
        clearTimeout(this.holding);
        this.until = null;
        const waiting = this.queue;
        this.queue = [];
        for (const arrived of waiting) this.take(arrived);
    }

    private show(arrived: Arrived): void {
        const { view } = arrived;
        this.shown = arrived;
        this.views.next(view);
        this.ready();
        if (view.waiting) this.panel.note(this.seats === 2 ? 'Чакаме другия играч…' : 'Чакаме другите…', 'line');
        else if (view.events.length || view.turn === 0) this.panel.note(null, 'line');
        this.showClock(arrived);
    }

    private showClock(arrived: Arrived): void {
        this.clock.show(this.turnIn(arrived));
    }

    /** Whose time runs; null: nobody's, the player has already answered, or a plain bot plays (it takes no time). */
    private turnIn({ view, until }: Arrived): RunningTurn | null {
        if (view.clock === undefined || view.waiting) return null;
        if (view.idle) return { own: true, label: 'Докосни екрана', until };
        // everybody at the same time: placing the fleet, passing cards
        if (view.turn === null) return { own: true, label: 'Остават', until };
        if (view.turn === 0) return { own: true, label: OWN_TURN, until };
        const player = this.players[view.turn];
        return !player || player.bot ? null : { own: false, label: turnOf(player.name), until };
    }

    // ---------------------------------------------------------------- what the player sees around the game

    private search(here: number): void {
        const missing = this.seats - here;
        const text = this.seats === 2 ? 'Търсим ти съперник…' : `На масата: ${here} от ${this.seats}. ${missing === 1 ? 'Чакаме още един играч' : `Чакаме още ${missing} играчи`}…`;
        this.panel.ask(this.seats === 2 ? 'Съперник' : 'Маса', text, [{ text: 'Отказ', work: () => this.goodbye(() => this.page.leave()) }], { busy: true });
    }

    private offerBots(here: number): void {
        this.panel.ask('Още няма играчи', this.seats === 2 ? 'Искаш ли да играеш срещу бот?' : `На масата: ${here} от ${this.seats}. Да заемат ли ботове празните места?`, [
            { text: this.seats === 2 ? 'Игра с бот' : 'Игра с ботове', primary: true, work: () => this.answerBots(true, here) },
            { text: 'Чакам още', work: () => this.answerBots(false, here) },
        ]);
    }

    private answerBots(yes: boolean, here: number): void {
        this.search(here);
        this.network.send('table:bots', { yes });
    }

    private over(reason: string): void {
        this.closed = true;
        this.clock.show(null);
        const text =
            reason === 'elsewhere' ? 'Влезе в играта от друго място.'
            : reason === 'time' ? 'Времето за хода ти изтече. Губиш играта.'
            : reason === 'won' ? 'Съперникът напусна. Печелиш автоматично.'
            : reason === 'lost' ? 'Връзката прекъсна за дълго и масата продължи без теб.'
            : 'Масата приключи.';
        this.network.destroy();
        this.panel.ask(reason === 'won' ? 'Печелиш!' : 'Край на масата', text, [
            { text: 'Нова маса', primary: true, work: () => this.page.again() },
            { text: 'Изход', work: () => this.page.leave() },
        ]);
    }

    private noConnection(): void {
        this.panel.ask('Няма връзка', 'Сървърът не отговаря. Провери интернета си и опитай пак.', [
            { text: 'Опитай пак', primary: true, work: () => this.page.leave() },
        ]);
    }

    /** Leaves the table at once, then the page goes on. */
    private goodbye(then: () => void): void {
        this.closed = true;
        this.network.send('table:leave');
        setTimeout(then, 60); // the message leaves first
    }

    /** The players at the table, this one first. */
    get people(): readonly TableStart['players'][number][] {
        return this.players;
    }
}
