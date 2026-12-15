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
import { multiplierAt, payout } from './rules';
import { FlightServer, type FlightJoined, type FlightView } from './server';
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
    }

    private onView(view: FlightView): void {
        const before = this.view;
        this.view = view;
        this.viewAt = performance.now();
        const sky = this.p.sky;
        const mine = view.seats.find((s) => s.id === this.you);
        // the server cashed us out (by hand or the auto target) – before the round moves on
        if (mine?.cashedAt != null && view.round === this.logic.snapshot?.context.round) this.logic.send({ type: 'CASHED', multiplier: mine.cashedAt });
        const newRound = view.round !== before?.round;
        const phaseChanged = newRound || view.phase !== before?.phase;
        this.logic.send({ type: 'ROUND', round: view.round, phase: view.phase });
        if (phaseChanged && view.phase === 'flying') {
            sky.commands.emit('setFormation', this.formation(view));
            sky.commands.emit('takeOff');
            this.notify('takeOff');
        }
        if (view.phase === 'betting') sky.commands.emit('setFormation', this.formation(view));
        // the others who got out since the last view peel off
        if (view.phase !== 'betting' && !newRound) {
            for (const seat of view.seats) {
                const was = before?.seats.find((s) => s.id === seat.id);
                if (seat.cashedAt !== null && was?.cashedAt == null && seat.bet !== null) sky.commands.emit('cashOut', { id: seat.id, text: `${this.nameOf(seat.id, seat.name)} ×${times(seat.cashedAt)}` });
            }
        }
        if (phaseChanged && view.phase === 'crashed') sky.commands.emit('crash');
        this.showRoster();
        this.showState();
    }

    /** The planes of the round: whoever has bet, the player first. */
    private formation(view: FlightView): FlightPlane[] {
        const seats = view.seats.filter((s) => s.bet !== null && (view.phase !== 'flying' || s.cashedAt === null));
        seats.sort((a, b) => Number(b.id === this.you) - Number(a.id === this.you));
        let rival = 0;
        return seats.map((s) => ({ id: s.id, plane: s.id === this.you ? 0 : 1 + (rival++ % 2), name: s.name }));
    }

    private nameOf(id: string, name: string): string {
        return id === this.you ? this.config.texts.you : name;
    }

    /** Every frame: the flight's multiplier and the captions. */
    private frame(): void {
        const view = this.view;
        if (!view) return;
        const t = this.config.texts;
        const ctx = this.logic.snapshot?.context;
        const since = performance.now() - this.viewAt;
        const sky = this.p.sky;
        if (view.phase === 'betting') {
            const seconds = Math.max(0, Math.ceil((view.ms - since) / 1000));
            sky.commands.emit('setCaption', { big: t.countdown.replace('{seconds}', String(seconds)), small: ctx?.stake == null ? t.betNow : `${t.placed} ${chips(ctx.stake)}` });
        } else if (view.phase === 'flying') {
            const elapsed = view.ms + since;
            const m = multiplierAt(elapsed);
            sky.commands.emit('fly', { elapsed: elapsed / 1000, multiplier: m });
            const small = ctx?.cashedAt != null ? t.cashedOut.replace('{multiplier}', times(ctx.cashedAt)).replace('{win}', chips(ctx.lastWin ?? 0)) : ctx?.stake != null ? t.inFlight : '';
            sky.commands.emit('setCaption', { big: `×${times(m)}`, small, color: ctx?.cashedAt != null ? GREEN : 0xfff4d6 });
            if (ctx?.stake != null && ctx.cashedAt === null) this.p.actions.commands.emit('setLabel', { id: 'CASH', label: t.cash.replace('{win}', chips(payout(ctx.stake, m))) });
        } else {
            const result = ctx?.cashedAt != null ? t.youWon.replace('{win}', chips(ctx.lastWin ?? 0)) : ctx?.stake != null ? t.youLost.replace('{stake}', chips(ctx.stake)) : '';
            sky.commands.emit('setCaption', { big: t.flewAway.replace('{multiplier}', times(view.crash ?? 1)), small: result, color: RED });
        }
    }

    private showRoster(): void {
        const view = this.view;
        if (!view) return;
        const t = this.config.texts;
        const seats = [...view.seats].sort((a, b) => Number(b.id === this.you) - Number(a.id === this.you) || Number(b.bet !== null) - Number(a.bet !== null));
        const rows: RosterRow[] = seats
            .filter((s) => s.bet !== null || s.id === this.you)
            .map((s) => {
                const name = this.nameOf(s.id, s.name);
                const bet = s.bet === null ? '—' : chips(s.bet);
                if (s.bet === null) return { cells: [name, bet, ''], strong: s.id === this.you };
                if (s.cashedAt !== null) return { cells: [name, bet, `×${times(s.cashedAt)} +${chips(payout(s.bet, s.cashedAt))}`], color: GREEN, strong: s.id === this.you };
                if (view.phase === 'crashed') return { cells: [name, bet, t.status.lost], color: RED, strong: s.id === this.you };
                return { cells: [name, bet, view.phase === 'flying' ? `✈ ${t.status.flying}` : s.auto ? `авто ×${times(s.auto)}` : t.status.bet], strong: s.id === this.you };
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
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'PLACE') this.logic.send({ type: 'PLACE' });
            if (id === 'CASH') this.logic.send({ type: 'CASHOUT' });
            if (id === 'REFILL') this.logic.send({ type: 'REFILL' });
        });
        const on = <T extends FlightEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('placing', (e) => {
            this.showWager(e.amount);
            if (!this.wallet) saveBank(BANK_KEY, e.balance);
            this.notify('placed');
            this.net?.request('flight:bet', { amount: e.amount, auto: e.auto }).catch(() => this.logic.send({ type: 'REFUSED' }));
        });
        on('refunded', (e) => { if (!this.wallet) saveBank(BANK_KEY, e.balance); });
        on('cashing', () => {
            this.net
                ?.request<{ multiplier: number }>('flight:cashout')
                .then(({ multiplier }) => this.logic.send({ type: 'CASHED', multiplier }))
                .catch(() => this.logic.send({ type: 'LATE' }));
        });
        on('cashed', (e) => {
            if (!this.wallet) saveBank(BANK_KEY, e.balance);
            p.win.commands.emit('setText', `${t.win} ${chips(e.win)}`);
            this.notify('cashed', { win: e.win });
        });
        on('lost', () => {
            p.win.commands.emit('setText', `${t.win} 0`);
            this.notify('lost');
        });
        on('denied', () => this.notify('denied'));
        on('broke', () => {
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
        if (ctx.lastWin === null && ctx.stake === null) this.p.win.commands.emit('setText', `${t.win} —`);
        this.p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${ctx.bet}` });
        this.p.autos.commands.emit('setLabel', { id: 'AUTO', label: ctx.auto ? t.auto.replace('{auto}', times(ctx.auto)) : t.autoOff });
        const canChoose = ctx.stake === null || phase !== 'betting';
        for (const id of ['BET_DOWN', 'BET_UP']) this.p.bets.commands.emit('setEnabled', { id, enabled: canChoose });
        for (const id of ['AUTO_DOWN', 'AUTO_UP']) this.p.autos.commands.emit('setEnabled', { id, enabled: canChoose });
        const broke = ctx.balance < ctx.bet && ctx.stake === null && ctx.balance < 10;
        const flyingMine = phase === 'flying' && ctx.stake !== null && ctx.cashedAt === null;
        const show = broke && !this.wallet ? 'REFILL' : flyingMine ? 'CASH' : phase === 'betting' && ctx.stake === null ? 'PLACE' : 'WAIT';
        this.p.actions.commands.emit('showOnly', [show]);
        this.p.actions.commands.emit('setLabel', { id: 'WAIT', label: phase === 'betting' && ctx.stake !== null ? `${t.placed} ${chips(ctx.stake)}` : t.wait });
        this.p.actions.commands.emit('setEnabled', { id: 'WAIT', enabled: false });
        this.p.actions.commands.emit('setEnabled', { id: 'PLACE', enabled: (this.wallet?.enabled ?? true) && (this.wallet?.balance ?? ctx.balance) >= ctx.bet });
        this.p.actions.commands.emit('setEnabled', { id: 'CASH', enabled: !ctx.cashing });
    }
}
