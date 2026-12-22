import { animationFrames, type Subscription } from 'rxjs';
import type { FlightPlane, Modal, Settings } from '../../components';
import { isTopRowTitle, type Placeable } from '../base/FrameLayout';
import type { GameHost, SceneSize } from '../base/GameHost';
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

/** One pilot controls up to five aircraft on a private round clock. */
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
        const canRestart = this.view?.phase === 'crashed' || this.view?.waitingForBet;
        const buttons = settings.buttons.filter((button) => button.value !== 'new' || canRestart);
        return this.factory.dialog({ ...settings, buttons });
    }

    protected startLogic(): void {
        this.logic.start({ balance: loadBank(this.host.storage, BANK_KEY) });
        this.p.sky.commands.emit('setCaption', { big: '', small: this.config.texts.connecting });
        void this.connectRoom();
        this.loop = animationFrames().subscribe(() => this.frame());
    }

    /** Do not cancel a live stake. A finished private round may skip the results pause. */
    protected newGame(): void {
        const view = this.view;
        if (!view || this.netState !== 'open') return;
        if (view.phase === 'crashed') {
            void this.net?.request('flight:next', { round: view.round }).catch(() => {
                // Older servers advance automatically after the results pause.
                if (this.view === view) this.setShown(this.p.replay, false);
            });
        } else if (view.waitingForBet) {
            this.logic.send({ type: 'RESET_SETTINGS' });
        }
    }

    protected stopLogic(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        if (this.net && this.you) this.net.send('flight:leave');
        this.net?.destroy();
        this.net = null;
        this.logic?.destroy();
    }

    /** Keep the cockpit at the edges. Use the full remaining rectangle for the flight. */
    protected override layout(size: SceneSize): void {
        super.layout(size);
        const p = this.p;
        const wide = size.width >= size.height * 1.15;
        const scale = wide
            ? Math.min(size.width / 800, size.height / 376, 1.35)
            : Math.min(size.width / 400, size.height / 510, 1.45);
        const width = size.width / scale;
        const height = size.height / scale;
        const place = (part: Placeable, x: number, y: number) => {
            part.scale.set(scale);
            part.position.set(x * scale, y * scale);
        };
        const gap = 7;
        const inset = 9;
        const header = (wide ? inset : (width - 386) / 2) - (size.topInset ? (wide ? 52 : 26) : 0);
        place(p.menu, header, 6);
        const summaryX = wide ? header + 52 : (width - p.summary.layoutWidth) / 2;
        place(p.summary, summaryX, 8);
        place(p.bank, summaryX, 8);
        place(p.win, summaryX + p.bank.layoutWidth, 8);
        const row = height - inset - p.planes[0].layoutHeight;
        const stepY = wide ? 6 : row - gap - p.bets.layoutHeight;
        const stepX = wide ? width - inset - 384 : (width - 384) / 2;
        place(p.bets, stepX, stepY);
        place(p.autos, stepX + 196, stepY);
        const controlsWidth = Math.min(width - 2 * inset, wide ? 1280 : 490);
        p.planes.forEach((bar, slot) => {
            const count = MAX_PLANES;
            const buttonWidth = Math.floor((controlsWidth - gap * (count - 1)) / count);
            bar.commands.emit('setMaxWidth', buttonWidth);
            place(bar, (width - controlsWidth) / 2 + slot * (buttonWidth + gap), row);
        });
        const skyTop = 66;
        const skyBottom = wide || !p.bets.visible ? row : stepY;
        const skyHeight = skyBottom - skyTop - 3;
        place(p.sky, 0, skyTop);
        p.sky.commands.emit('setSize', { width, height: skyHeight });
        place(p.replay, (width - p.replay.layoutWidth) / 2, skyBottom - gap - p.replay.layoutHeight);
        if (!size.topInset) place(p.title, (width - p.title.layoutWidth) / 2, skyTop + 4);
        place(p.banner, width / 2, skyTop + skyHeight / 2);
    }

    // ---------------------------------------------------------------- the room

    private async connectRoom(): Promise<void> {
        const t = this.config.texts;
        if (!this.host.network) return this.p.sky.commands.emit('setCaption', { big: '', small: t.offline });
        const net = this.host.network({ url: this.config.serverUrl, localServer: this.config.serverUrl ? undefined : new FlightServer({ bots: 0, people: 1 }), requestTimeout: 8000 });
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
        const joined = await this.net.request<FlightJoined>('flight:join', { name: 'Играч', solo: true });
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
            if (seat.bet === null || newRound || !this.mine(seat)) continue;
            const was = before?.seats.find((s) => s.id === seat.id);
            const slot = seat.slot ?? 0;
            if (seat.cashedAt !== null && was?.cashedAt == null) {
                this.logic.send({ type: 'CASHED', slot, round: view.round, multiplier: seat.cashedAt });
                sky.commands.emit('cashOut', { id: seat.id, text: `×${times(seat.cashedAt)}` });
            } else if (seat.crashedAt != null && was?.crashedAt == null) {
                this.logic.send({ type: 'FELL', slot, round: view.round, multiplier: seat.crashedAt });
                sky.commands.emit('fall', seat.id);
            }
        }
        this.logic.send({ type: 'ROUND', round: view.round, phase: view.phase });
        if (phaseChanged && view.phase === 'crashed') sky.commands.emit('crash');
        this.p.title.visible = isTopRowTitle(this.p.title) || Boolean(view.waitingForBet);
        this.setShown(this.p.replay, view.phase === 'crashed');
        // the stakes show only while bets are taken; in flight the sky takes their room
        const choosing = view.phase === 'betting';
        this.setShown(this.p.bets, choosing);
        this.setShown(this.p.autos, choosing);
    }

    private mine(seat: FlightSeat): boolean {
        return (seat.owner ?? seat.id) === this.you;
    }

    private formation(view: FlightView): FlightPlane[] {
        return view.seats
            .filter((s) => this.mine(s) && s.bet !== null && s.cashedAt === null && s.crashedAt == null)
            .sort((a, b) => a.slot - b.slot)
            .map((s) => ({ id: s.id, plane: 0, name: s.name, number: (s.slot ?? 0) + 1 }));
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
            sky.commands.emit('setCaption', { big: view.waitingForBet ? '' : t.countdown.replace('{seconds}', String(seconds)), small: staked ? `${t.placed} ${chips(staked)}` : t.betNow });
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
                this.p.planes[slot].commands.emit('setLabel', { id: 'CASH', label: `✈︎ №${slot + 1}\n${label}` });
            });
        } else {
            const result = ctx.lastWin ? t.youWon.replace('{win}', chips(ctx.lastWin)) : staked ? t.youLost.replace('{stake}', chips(staked)) : '';
            sky.commands.emit('setCaption', { big: t.flewAway, small: result, color: ctx.lastWin ? GREEN : RED });
        }
    }

    // ---------------------------------------------------------------- the player

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.replay.output.on('action'), () => this.newGame());
        this.listen(p.bets.output.on('action'), (id) => {
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.autos.output.on('action'), (id) => {
            if (id === 'AUTO_DOWN' || id === 'AUTO_UP') this.logic.send({ type: 'AUTO_STEP', step: id === 'AUTO_UP' ? 1 : -1 });
        });
        p.planes.forEach((bar, slot) => this.listen(bar.output.on('action'), (id) => {
            if (id === 'CANCEL' && this.view?.phase === 'betting') {
                const round = this.view.round;
                this.net?.request('flight:cancel', { round, slot })
                    .then(() => this.logic.send({ type: 'REFUSED', slot, round }))
                    .catch(() => this.showState());
            }
            if (id === 'PLACE' && slot < this.capacity) this.logic.send({ type: 'PLACE', slot });
            if (id === 'CASH') this.logic.send({ type: 'CASHOUT', slot });
            if (id === 'REFILL' && !this.wallet) this.logic.send({ type: 'REFILL' });
        }));
        const on = <T extends FlightEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('placing', (e) => {
            this.showWager(e.amount);
            if (!this.wallet) saveBank(this.host.storage, BANK_KEY, e.balance);
            this.notify('placed');
            this.net?.request('flight:bet', { amount: e.amount, auto: e.auto, slot: e.slot, round: e.round })
                .catch(() => this.logic.send({ type: 'REFUSED', slot: e.slot, round: e.round }));
        });
        on('refunded', (e) => { if (!this.wallet) saveBank(this.host.storage, BANK_KEY, e.balance); });
        on('cashing', ({ slot, round }) => {
            this.net
                ?.request<{ multiplier: number }>('flight:cashout', { slot, round })
                .then(({ multiplier }) => this.logic.send({ type: 'CASHED', slot, round, multiplier }))
                .catch(() => this.logic.send({ type: 'LATE', slot, round }));
        });
        on('cashed', (e) => {
            if (!this.wallet) saveBank(this.host.storage, BANK_KEY, e.balance);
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
            if (!this.wallet) saveBank(this.host.storage, BANK_KEY, e.balance);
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
        this.p.bank.commands.emit('setText', chips(this.wallet?.balance ?? ctx.balance));
        this.p.win.commands.emit('setText', ctx.lastWin === null ? '—' : chips(ctx.lastWin));
        this.p.bets.commands.emit('setLabel', { id: 'BET', label: chips(ctx.bet) });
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
            const show = broke && slot === 0 ? 'REFILL' : cash ? 'CASH' : place ? 'PLACE' : active && phase === 'betting' ? 'CANCEL' : 'WAIT';
            bar.commands.emit('showOnly', [show]);
            if (cash && plane) {
                const due = payout(plane.stake, Math.max(1, this.lastMultiplier));
                const label = t.cash.replace('{win}', chips(due));
                bar.commands.emit('setLabel', { id: 'CASH', label: `✈︎ №${slot + 1}\n${label}` });
            }
            const prefix = `✈︎ №${slot + 1}\n`;
            const label = plane?.cashedAt != null ? `×${times(plane.cashedAt)}  +${chips(payout(plane.stake, plane.cashedAt))}`
                : plane?.crashedAt != null ? `×${times(plane.crashedAt)}  −${chips(plane.stake)}`
                : plane ? `${chips(plane.stake)} ${plane.auto ? '· ×' + times(plane.auto) : '· ' + t.placed}` : t.wait;
            bar.commands.emit('setLabel', { id: 'CANCEL', label: prefix + t.cancel + ' ' + chips(plane?.stake ?? 0) });
            bar.commands.emit('setLabel', { id: 'WAIT', label: prefix + label });
            bar.commands.emit('setLabel', { id: 'PLACE', label: prefix + t.place + ' ' + chips(ctx.bet) });
            bar.commands.emit('setEnabled', { id: 'PLACE', enabled: (this.wallet?.enabled ?? true) && ctx.balance >= ctx.bet && this.netState === 'open' });
            bar.commands.emit('setEnabled', { id: 'CASH', enabled: !plane?.cashing && this.netState === 'open' });
        });
    }
}
