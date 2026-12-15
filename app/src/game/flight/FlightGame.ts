import { animationFrames, type Subscription } from 'rxjs';
import type { FlightPlane, Modal, RosterRow, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import type { GameNetwork, NetState } from '../base/GameNetwork';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank, times } from '../casino-kit/bank';
import { FlightFactory, type FlightComponents } from './FlightFactory';
import type { FlightLogic } from './FlightLogic';
import { DEFAULT_FLIGHT_CONFIG, type FlightConfig } from './config';
import { MAX_PLANES, multiplierAt, payout } from './rules';
import { FlightServer, type FlightJoined, type FlightSeat, type FlightView } from './server';
import type { FlightEmitted, FlightPhase } from './types';

export interface FlightCommands {
    restart: void;
}

export interface FlightOutput {
    phase: FlightPhase;
    placed: void;
    takeOff: void;
    cashed: { win: number };
    lost: void;
    denied: void;
    broke: void;
}

type Emitted<T extends FlightEmitted['type']> = Extract<FlightEmitted, { type: T }>;

const BANK_KEY = 'flight.bank';
const GREEN = 0x9be08a;
const RED = 0xf08070;

/**
 * „Полет“ (a crash game for several players): in every round the players bet, the planes take off and the
 * multiplier grows until the flight ends – at a point nobody knows in advance. Who cashes out before that
 * wins bet × the multiplier of that moment. The room (rounds, the end of each flight, everybody's bets and
 * cash-outs) is the server's – `FlightServer` in the page with bots, or the same class on a WebSocket
 * server; the player's bank and bet are the game's logic.
 */
export class FlightGame extends PuzzleGame<FlightConfig, FlightCommands, FlightOutput> {
    private readonly factory: FlightFactory;
    private logic!: FlightLogic;
    private net: GameNetwork | null = null;
    private you: string | null = null;
    private wallet: { balance: number; enabled: boolean } | null = null;
    private view: FlightView | null = null;
    private capacity = 1;
    private lastMultiplier = -1;
    /** When the last view came (performance.now()). */
    private viewAt = 0;
    private loop: Subscription | null = null;
    private netState: NetState = 'idle';

    constructor(settings: Settings<FlightConfig> | undefined, host: GameHost) {
        super('Flight', DEFAULT_FLIGHT_CONFIG, settings, host);
        this.factory = new FlightFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): FlightComponents {
        return this.parts as FlightComponents;
    }

    protected screen(): FlightComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ balance: loadBank(BANK_KEY) });
        this.p.sky.commands.emit('setCaption', { big: '', small: this.config.texts.connecting });
        void this.connectRoom();
        this.loop = animationFrames().subscribe(() => this.frame());
    }

    /** Nothing to start over: the room flies on. */
    protected newGame(): void {}

    protected stopLogic(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        if (this.net && this.you) this.net.send('flight:leave');
        this.net?.destroy();
        this.net = null;
        this.logic?.destroy();
    }

    // ---------------------------------------------------------------- the room

    private async connectRoom(): Promise<void> {
        const t = this.config.texts;
        if (!this.host.network) return this.p.sky.commands.emit('setCaption', { big: '', small: t.offline });
        const net = this.host.network({ url: this.config.serverUrl, localServer: this.config.serverUrl ? undefined : new FlightServer(), requestTimeout: 8000 });
        this.net = net;
        this.listen(net.state$, (state) => {
            const before = this.netState;
            this.netState = state;
            if (state === 'closed' || state === 'reconnecting') this.p.sky.commands.emit('setCaption', { big: '', small: t.offline });
            if (state === 'open' && before === 'reconnecting') void this.join();
            this.showState();
        });
        this.listen(net.messages<{ balance: number; enabled: boolean }>('wallet:balance'), (snapshot) => {
            this.wallet = snapshot;
            this.logic.send({ type: 'BALANCE', balance: snapshot.balance });
        });
        this.listen(net.messages<FlightView>('flight:view'), (view) => this.onView(view));
        try {
            await net.connect();
            await this.join();
        } catch {
            this.p.sky.commands.emit('setCaption', { big: '', small: t.offline });
        }
    }

    private async join(): Promise<void> {
        if (!this.net) return;
        const joined = await this.net.request<FlightJoined>('flight:join', { name: 'Играч' });
        this.you = joined.you;
        this.capacity = Math.min(MAX_PLANES, joined.maxPlanes ?? 1);
        if (this.view?.phase === 'betting') this.p.sky.commands.emit('setFormation', this.formation(this.view));
        this.showState();
    }

    private onView(view: FlightView): void {
        const before = this.view;
        this.view = view;
        this.viewAt = performance.now();
        const sky = this.p.sky;
        const newRound = view.round !== before?.round || view.room !== before?.room;
        const phaseChanged = newRound || view.phase !== before?.phase;
        if (phaseChanged) this.lastMultiplier = -1;
        if (newRound) sky.commands.emit('setFormation', []);
        if (view.phase === 'betting' || (phaseChanged && view.phase === 'flying')) {
            sky.commands.emit('setFormation', this.formation(view));
        }
        if (phaseChanged && view.phase === 'flying') {
            sky.commands.emit('takeOff');
            this.notify('takeOff');
        }
        for (const seat of view.seats) {
            if (seat.bet === null || newRound) continue;
            const was = before?.seats.find((s) => s.id === seat.id);
            const slot = seat.slot ?? 0;
            if (seat.cashedAt !== null && was?.cashedAt == null) {
                if (this.mine(seat)) this.logic.send({ type: 'CASHED', slot, round: view.round, multiplier: seat.cashedAt });
                sky.commands.emit('cashOut', { id: seat.id, text: `×${times(seat.cashedAt)}` });
            } else if (seat.crashedAt != null && was?.crashedAt == null) {
                if (this.mine(seat)) this.logic.send({ type: 'FELL', slot, round: view.round, multiplier: seat.crashedAt });
                sky.commands.emit('fall', seat.id);
            }
        }
        this.logic.send({ type: 'ROUND', round: view.round, phase: view.phase });
        if (phaseChanged && view.phase === 'crashed') sky.commands.emit('crash');
        this.showRoster();
    }

    private mine(seat: FlightSeat): boolean {
        return (seat.owner ?? seat.id) === this.you;
    }

    private formation(view: FlightView): FlightPlane[] {
        const seats = view.seats.filter((s) => s.bet !== null && s.cashedAt === null && s.crashedAt == null);
        seats.sort((a, b) => Number(this.mine(b)) - Number(this.mine(a)) || a.slot - b.slot);
        let rival = 0;
        return seats.map((s) => ({
            id: s.id, plane: this.mine(s) ? 0 : 1 + (rival++ % 2), name: s.name,
            number: this.mine(s) ? (s.slot ?? 0) + 1 : undefined,
        }));
    }

    private frame(): void {
        const view = this.view;
        const ctx = this.logic.snapshot?.context;
        if (!view || !ctx || this.netState !== 'open') return;
        const t = this.config.texts;
        const since = performance.now() - this.viewAt;
        const sky = this.p.sky;
        const staked = ctx.planes.reduce((n, plane) => n + (plane?.stake ?? 0), 0);
        if (view.phase === 'betting') {
            const seconds = Math.max(0, Math.ceil((view.ms - since) / 1000));
            sky.commands.emit('setCaption', { big: t.countdown.replace('{seconds}', String(seconds)), small: staked ? `${t.placed} ${chips(staked)}` : t.betNow });
        } else if (view.phase === 'flying') {
            const elapsed = view.ms + since;
            const m = multiplierAt(elapsed);
            sky.commands.emit('fly', { elapsed: elapsed / 1000, multiplier: m });
            if (this.lastMultiplier === m) return;
            this.lastMultiplier = m;
            const active = ctx.planes.some((p) => p && p.cashedAt === null && p.crashedAt === null);
            const small = active ? t.inFlight : ctx.lastWin ? t.youWon.replace('{win}', chips(ctx.lastWin)) : staked ? t.youLost.replace('{stake}', chips(staked)) : '';
            sky.commands.emit('setCaption', { big: `×${times(m)}`, small, color: active ? 0xfff4d6 : ctx.lastWin ? GREEN : staked ? RED : 0xfff4d6 });
            ctx.planes.forEach((plane, slot) => {
                if (!plane || plane.cashedAt !== null || plane.crashedAt !== null) return;
                const label = t.cash.replace('{win}', chips(payout(plane.stake, m)));
                this.p.planes[slot].commands.emit('setLabel', { id: 'CASH', label: `№${slot + 1}   ·   ${chips(plane.stake)}   ·   ${label}` });
            });
        } else {
            const result = ctx.lastWin ? t.youWon.replace('{win}', chips(ctx.lastWin)) : staked ? t.youLost.replace('{stake}', chips(staked)) : '';
            sky.commands.emit('setCaption', { big: t.flewAway, small: result, color: ctx.lastWin ? GREEN : RED });
        }
    }

    private showRoster(): void {
        if (!this.view) return;
        const t = this.config.texts;
        const rows: RosterRow[] = this.view.seats.filter((s) => s.bet !== null && !this.mine(s)).map((s) => {
            const bet = chips(s.bet!);
            if (s.cashedAt !== null) return { cells: [s.name, bet, `×${times(s.cashedAt)} +${chips(payout(s.bet!, s.cashedAt))}`], color: GREEN };
            if (s.crashedAt != null || this.view?.phase === 'crashed') return { cells: [s.name, bet, t.status.lost], color: RED };
            return { cells: [s.name, bet, this.view?.phase === 'flying' ? t.status.flying : t.status.bet] };
        });
        this.p.roster.commands.emit('setRows', rows);
    }

    // ---------------------------------------------------------------- the player

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.bets.output.on('action'), (id) => {
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.autos.output.on('action'), (id) => {
            if (id === 'AUTO_DOWN' || id === 'AUTO_UP') this.logic.send({ type: 'AUTO_STEP', step: id === 'AUTO_UP' ? 1 : -1 });
        });
        p.planes.forEach((bar, slot) => this.listen(bar.output.on('action'), (id) => {
            if (id === 'PLACE' && slot < this.capacity) this.logic.send({ type: 'PLACE', slot });
            if (id === 'CASH') this.logic.send({ type: 'CASHOUT', slot });
            if (id === 'REFILL' && !this.wallet) this.logic.send({ type: 'REFILL' });
        }));
        const on = <T extends FlightEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('placing', (e) => {
            this.showWager(e.amount);
            if (!this.wallet) saveBank(BANK_KEY, e.balance);
            this.notify('placed');
            this.net?.request('flight:bet', { amount: e.amount, auto: e.auto, slot: e.slot, round: e.round })
                .catch(() => this.logic.send({ type: 'REFUSED', slot: e.slot, round: e.round }));
        });
        on('refunded', (e) => { if (!this.wallet) saveBank(BANK_KEY, e.balance); });
        on('cashing', ({ slot, round }) => {
            this.net
                ?.request<{ multiplier: number }>('flight:cashout', { slot, round })
                .then(({ multiplier }) => this.logic.send({ type: 'CASHED', slot, round, multiplier }))
                .catch(() => this.logic.send({ type: 'LATE', slot, round }));
        });
        on('cashed', (e) => {
            if (!this.wallet) saveBank(BANK_KEY, e.balance);
            this.notify('cashed', { win: e.win });
        });
        on('lost', () => this.notify('lost'));
        on('denied', () => this.notify('denied'));
        on('broke', () => {
            if (this.wallet) return;
            this.showBanner({ title: t.broke, subtitle: t.brokeDetails, tone: 'warning' });
            this.notify('broke');
        });
        on('refilled', (e) => {
            if (!this.wallet) saveBank(BANK_KEY, e.balance);
            this.hideBanner();
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const t = this.config.texts;
        const phase: FlightPhase = ctx.phase;
        this.notify('phase', phase);
        this.p.bank.commands.emit('setBank', this.wallet?.balance ?? ctx.balance);
        this.p.bank.commands.emit('setText', `${t.bank} ${chips(this.wallet?.balance ?? ctx.balance)}`);
        this.p.win.commands.emit('setText', `${t.win} ${ctx.lastWin === null ? '—' : chips(ctx.lastWin)}`);
        this.p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${ctx.bet}` });
        this.p.autos.commands.emit('setLabel', { id: 'AUTO', label: ctx.auto ? t.auto.replace('{auto}', times(ctx.auto)) : t.autoOff });
        const canChoose = phase === 'betting' && ctx.planes.some((p, i) => !p && i < this.capacity);
        for (const id of ['BET_DOWN', 'BET_UP']) this.p.bets.commands.emit('setEnabled', { id, enabled: canChoose });
        for (const id of ['AUTO_DOWN', 'AUTO_UP']) this.p.autos.commands.emit('setEnabled', { id, enabled: canChoose });
        const broke = !this.wallet && ctx.balance < 10 && !ctx.planes.some((p) => p && p.cashedAt === null && p.crashedAt === null);
        this.p.planes.forEach((bar, slot) => {
            const plane = ctx.planes[slot];
            const active = plane && plane.cashedAt === null && plane.crashedAt === null;
            const cash = phase === 'flying' && active;
            const place = phase === 'betting' && !plane && slot < this.capacity && this.you !== null;
            const show = broke && slot === 0 ? 'REFILL' : cash ? 'CASH' : place ? 'PLACE' : 'WAIT';
            bar.commands.emit('showOnly', [show]);
            if (cash && plane) {
                const due = payout(plane.stake, Math.max(1, this.lastMultiplier));
                const label = t.cash.replace('{win}', chips(due));
                bar.commands.emit('setLabel', { id: 'CASH', label: `№${slot + 1}   ·   ${chips(plane.stake)}   ·   ${label}` });
            }
            const prefix = `№${slot + 1}   ·   `;
            const label = plane?.cashedAt != null ? `Взе ×${times(plane.cashedAt)}   ·   +${chips(payout(plane.stake, plane.cashedAt))}`
                : plane?.crashedAt != null ? `Падна ×${times(plane.crashedAt)}   ·   −${chips(plane.stake)}`
                : plane ? `${t.placed} ${chips(plane.stake)}${plane.auto ? '   ·   авто ×' + times(plane.auto) : ''}` : t.wait;
            bar.commands.emit('setLabel', { id: 'WAIT', label: prefix + label });
            bar.commands.emit('setLabel', { id: 'PLACE', label: prefix + t.place + ' ' + chips(ctx.bet) });
            bar.commands.emit('setEnabled', { id: 'PLACE', enabled: (this.wallet?.enabled ?? true) && ctx.balance >= ctx.bet && this.netState === 'open' });
            bar.commands.emit('setEnabled', { id: 'CASH', enabled: !plane?.cashing && this.netState === 'open' });
        });
    }
}
