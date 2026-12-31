import { distinctUntilChanged, map } from 'rxjs';
import type { Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { showTaken } from '../base/emptySeats';
import { WIDE_FRAME, fitFrame, isWide, type FramePlacer } from '../base/FrameLayout';
import { ACTION_IDS, SvaraFactory, type ActionId, type SvaraComponents } from './SvaraFactory';
import type { SvaraLogic } from './SvaraLogic';
import { DEFAULT_SVARA_CONFIG, type SvaraConfig } from './config';
import { legalBets } from './moves';
import { SEATS, type Seat } from './rules';
import type { BetKind, SvaraEmitted, Stage } from './types';

export interface SvaraCommands {
    /** Start over with full chips. */
    restart: void;
}

export interface SvaraOutput {
    stage: Stage;
    handStarted: void;
    /** Equal points: a svara follows. */
    svara: void;
    /** Chips went to the pot. */
    chipsBet: number;
    handEnd: { win: boolean; chips: number; balance: number };
    gameOver: { win: boolean };
}

type Snapshot = NonNullable<SvaraLogic['snapshot']>;
type Opponent = Exclude<Seat, 'you'>;

const OPPONENTS: readonly Opponent[] = ['georgi', 'maria'];
const BET_ACTIONS: Record<BetKind, ActionId> = { check: 'CHECK', bet: 'BET', call: 'CALL', raise: 'RAISE', fold: 'FOLD' };

/** The table is laid out on this design frame, scaled to fit the scene. */
const FRAME = { width: 400, height: 680 };

/** What the player may do right now, read from the machine. */
type Mode = 'none' | 'bet' | 'next' | 'newGame';

/**
 * „Свара“ against Георги and Мария with virtual chips: three cards each, one betting round (bet, call, up to three
 * raises, fold), then the most points win; equal points are a svara – the tied seats play again for the pot.
 * The factory builds the components and the logic; this class only connects them:
 * - player input (action bar) → logic events
 * - logic announcements (hand dealt, bet made, showdown, svara…) → component commands
 */
export class SvaraGame extends Game<SvaraConfig, SvaraCommands, SvaraOutput> {
    private readonly factory: SvaraFactory;
    private parts!: SvaraComponents;
    private logic!: SvaraLogic;
    private size: SceneSize = { width: 390, height: 844 };
    /** The hand being played is a svara. */
    private svaraHand = false;

    constructor(settings: Settings<SvaraConfig> | undefined, host: GameHost) {
        super('Svara', DEFAULT_SVARA_CONFIG, settings, host);
        this.factory = new SvaraFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        if (this.spectating) this.parts.playerHand.matchFan(this.parts.opponentHands.georgi);
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.bindPlayerInput();
        this.bindAnnouncements();
        this.bindState();
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    private restart(): void {
        if (!this.isRunning) return;
        this.clearTable();
        this.run();
    }

    private clearTable(): void {
        const p = this.parts;
        p.playerHand.commands.emit('setCards', []);
        for (const seat of OPPONENTS) p.opponentHands[seat].commands.emit('setCards', []);
        p.pot.commands.emit('setAmount', 0);
        p.banner.commands.emit('hide');
        for (const seat of SEATS) p.seats[seat].commands.emit('setStatus', '');
    }

    /** Back to front: the backdrop first, the banner on top. */
    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.opponentHands.georgi, p.opponentHands.maria, p.seats.georgi, p.seats.maria, p.pot, p.stage, p.hint, p.playerHand, p.seats.you, p.actions, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindPlayerInput(): void {
        this.listen(this.parts.actions.output.on('action'), (id) => this.onAction(id as ActionId));
    }

    private onAction(id: ActionId): void {
        if (!ACTION_IDS.includes(id)) return;
        if (id === 'NEXT_HAND' || id === 'NEW_GAME') return this.logic.send({ type: id });
        this.logic.send({ type: 'BET', kind: id.toLowerCase() as BetKind });
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        const logic = this.logic;
        this.listen(logic.on$('handStarted'), (e) => this.onHandStarted(e));
        this.listen(logic.on$('acted'), (e) => this.onActed(e));
        this.listen(logic.on$('handSettled'), (e) => this.onSettled(e));
        this.listen(logic.on$('dropped'), (e) => this.onDropped(e));
        this.listen(logic.on$('gameOver'), (e) => this.onGameOver(e));
        this.listen(logic.on$('newGame'), (e) => this.onNewGame(e));
    }

    /** The page opened in the middle of a game: the table as it is. */
    private onResumed({ active, dealer, hands, pot, balances, result }: Snapshot['context']): void {
        const p = this.parts;
        this.clearTable();
        for (const seat of active) (seat === 'you' ? p.playerHand : p.opponentHands[seat]).commands.emit('setCards', hands[seat]);
        p.seats[dealer].commands.emit('setStatus', this.config.texts.dealer);
        p.pot.commands.emit('setAmount', pot);
        this.showBalances(balances);
        if (result) this.onSettled({ type: 'handSettled', result, balances });
    }

    private showBalances(balances: Record<Seat, number>): void {
        for (const seat of SEATS) this.parts.seats[seat].commands.emit('setScore', balances[seat]);
    }

    private onHandStarted({ dealer, seats, hands, balances, pot, svara }: Extract<SvaraEmitted, { type: 'handStarted' }>): void {
        const p = this.parts;
        this.clearTable();
        for (const seat of SEATS) {
            if (!seats.includes(seat)) continue;
            if (seat === 'you') p.playerHand.commands.emit('sync', { cards: hands.you, from: p.pot.topPoint() });
            else p.opponentHands[seat].commands.emit('sync', { cards: hands[seat], from: p.pot.topPoint() });
        }
        if (svara) for (const seat of seats) p.seats[seat].commands.emit('setStatus', this.config.texts.stages.svara);
        else p.seats[dealer].commands.emit('setStatus', this.config.texts.dealer);
        if (!svara) for (const seat of seats) p.seats[seat].commands.emit('wager', { amount: pot / seats.length, to: p.pot.topPoint() });
        p.pot.commands.emit('setAmount', pot);
        this.showBalances(balances);
        this.svaraHand = svara;
        this.notify('handStarted');
        this.notify('stage', 'bet');
    }

    private onActed({ seat, kind, amount, balances, pot }: Extract<SvaraEmitted, { type: 'acted' }>): void {
        const p = this.parts;
        const ctx = this.logic.snapshot?.context;
        const says = this.config.texts.says;
        const to = ctx ? ctx.betting.committed[seat] : amount;
        const text = { check: says.check, bet: says.bet(amount), call: says.call, raise: says.raise(to), fold: says.fold }[kind];
        p.seats[seat].commands.emit('setStatus', text);
        p.pot.commands.emit('setAmount', pot);
        this.showBalances(balances);
        if (kind === 'fold') {
            const hand = seat === 'you' ? p.playerHand : p.opponentHands[seat];
            hand.commands.emit('sync', { cards: [], from: p.pot.topPoint(), to: p.pot.topPoint() });
        }
        if (amount > 0) {
            p.seats[seat].commands.emit('wager', { amount, to: p.pot.topPoint() });
            this.notify('chipsBet', amount);
        }
    }

    /** Showdown: the hands of the seats still in turn face up, with their points; then the banner (a tie: the svara). */
    private onSettled({ result, balances }: Extract<SvaraEmitted, { type: 'handSettled' }>): void {
        const p = this.parts;
        const texts = this.config.texts;
        for (const { seat, cards, score } of result.shown) {
            p.seats[seat].commands.emit('setStatus', texts.points(score.points, score.category));
            const hand = seat === 'you' ? p.playerHand : p.opponentHands[seat];
            hand.commands.emit('sync', { cards, from: p.pot.topPoint(), open: true });
        }
        p.pot.commands.emit('setAmount', 0);
        this.showBalances(balances);

        if (result.svara) {
            p.pot.commands.emit('setAmount', result.pot);
            const names = result.winners.map((s) => this.config.names[s]).join(' и ');
            p.banner.commands.emit('show', { title: texts.result.svara(names), subtitle: texts.result.svaraSub, tone: 'warning' });
            this.notify('svara');
            return;
        }
        const youWin = result.winners.includes('you');
        const mine = result.shares.you ?? 0;
        const winner = result.winners[0];
        const best = result.shown.find((h) => h.seat === winner);
        const title = youWin ? texts.result.win(mine) : texts.result.lose(this.config.names[winner]);
        const subtitle = result.byFold ? texts.result.byFold : best ? texts.points(best.score.points, best.score.category) : '';
        p.banner.commands.emit('show', { title, subtitle, tone: youWin ? 'success' : 'danger' });
        this.notify('handEnd', { win: youWin, chips: mine, balance: balances.you });
    }

    private onDropped({ seats }: Extract<SvaraEmitted, { type: 'dropped' }>): void {
        for (const seat of seats) this.parts.seats[seat].commands.emit('setStatus', this.config.texts.result.gameLost);
    }

    private onGameOver({ winner }: Extract<SvaraEmitted, { type: 'gameOver' }>): void {
        const { result } = this.config.texts;
        const win = winner === 'you';
        this.parts.banner.commands.emit('show', { title: win ? result.gameWon : `${this.config.names[winner]} печели играта`, subtitle: result.gameHint, tone: win ? 'success' : 'warning' });
        this.notify('gameOver', { win });
    }

    private onNewGame({ balances }: Extract<SvaraEmitted, { type: 'newGame' }>): void {
        this.clearTable();
        this.showBalances(balances);
    }

    // ---------------------------------------------------------------- logic state → components

    private bindState(): void {
        this.listen(this.logic.state$.pipe(map((s) => s.context.empty.join()), distinctUntilChanged()), () => this.showSeats());
        this.listen(this.logic.state$.pipe(map((s) => this.viewKey(s)), distinctUntilChanged()), () => this.refresh());
    }

    /** Only the seats somebody has. */
    private showSeats(): void {
        const { seats, playerHand, opponentHands } = this.parts;
        showTaken(this.logic.snapshot?.context.empty ?? [], SEATS.map((s) => seats[s]), SEATS.map((s) => (s === 'you' ? playerHand : opponentHands[s])));
        this.layout(this.size);
    }

    private modeOf(snapshot: Snapshot): Mode {
        if (snapshot.matches('playerBets')) return 'bet';
        if (snapshot.matches('settling')) return 'next';
        if (snapshot.matches('gameOver')) return 'newGame';
        return 'none';
    }

    /** Changes when the buttons, the texts or the highlighted seat must be updated. */
    private viewKey(snapshot: Snapshot): string {
        const { stage, pending, betting, handNumber, gameWinner } = snapshot.context;
        return [this.modeOf(snapshot), stage, pending[0], betting.currentBet, betting.committed.you, handNumber, gameWinner, snapshot.matches('dealing')].join('|');
    }

    private refresh(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const mode = this.modeOf(snapshot);
        this.showTurn(snapshot, mode);
        this.showTexts(snapshot, mode);
        this.refreshActions();
    }

    private showTurn(snapshot: Snapshot, mode: Mode): void {
        const turn = mode === 'next' || mode === 'newGame' ? null : snapshot.context.pending[0] ?? null;
        for (const seat of SEATS) this.parts.seats[seat].commands.emit('setActive', { active: seat === turn });
    }

    private showTexts(snapshot: Snapshot, mode: Mode): void {
        const { pending, result, active } = snapshot.context;
        const texts = this.config.texts;
        let hint = texts.hints.rules;
        if (mode === 'bet') hint = this.svaraHand ? texts.hints.svara : texts.hints.yourBet;
        else if (mode === 'next') hint = result?.svara ? texts.hints.svara : !active.includes('you') ? texts.hints.folded : result?.winners.includes('you') ? texts.hints.won : texts.hints.lost;
        else if (pending[0] && pending[0] !== 'you') hint = texts.hints.botTurn(this.config.names[pending[0]]);
        const stage = mode === 'next' || mode === 'newGame' ? (result?.svara ? 'svara' : 'showdown') : this.svaraHand ? 'svara' : 'bet';
        this.parts.stage.commands.emit('setText', texts.stages[stage]);
        this.parts.hint.commands.emit('setText', hint);
    }

    /** Shows the buttons of the mode („Играй сварата“ after a tie). */
    private refreshActions(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const { actions } = this.parts;
        const t = this.config.texts.actions;
        const mode = this.modeOf(snapshot);
        const label = (id: ActionId, text: string) => actions.commands.emit('setLabel', { id, label: text });
        let shown: ActionId[] = [];
        if (mode === 'bet') {
            const options = legalBets(snapshot.context, 'you');
            shown = options.map((o) => BET_ACTIONS[o.kind]);
            for (const o of options) {
                if (o.kind === 'bet') label('BET', t.bet(o.amount));
                if (o.kind === 'call') label('CALL', t.call(o.amount));
                if (o.kind === 'raise') label('RAISE', t.raise(o.to));
            }
        } else if (mode === 'next') {
            shown = ['NEXT_HAND'];
            label('NEXT_HAND', snapshot.context.result?.svara ? t.svara : t.next);
            actions.commands.emit('setEnabled', { id: 'NEXT_HAND', enabled: snapshot.context.gameWinner === null });
        } else if (mode === 'newGame') shown = ['NEW_GAME'];
        actions.commands.emit('showOnly', shown);
    }

    // ---------------------------------------------------------------- layout

    /** The backdrop fills the scene; everything else sits on a design frame scaled to fit. */
    protected layout(size: SceneSize): void {
        this.size = size;
        this.parts.backdrop.commands.emit('setSize', { width: size.width, height: size.height });
        if (isWide(size)) return this.arrange(fitFrame(size, WIDE_FRAME), WIDE);
        this.arrange(fitFrame(size, FRAME), TALL);
    }

    private arrange({ place, center }: FramePlacer, at: Spots): void {
        const p = this.parts;
        const [left, second] = at.opponentX;
        // a lone opponent sits on the left: in the middle the plate with the time would cover the face
        const right = this.logic.snapshot?.context.empty.includes(true) ? left : second;
        place(p.seats.georgi, left - 52, at.seatY);
        place(p.seats.maria, right - 52, at.seatY);
        center(p.opponentHands.georgi, left, at.opponentHandY);
        center(p.opponentHands.maria, right, at.opponentHandY);
        place(p.banner, at.centerX, at.bannerY);
        place(p.pot, at.centerX, at.potY);
        center(p.stage, at.centerX, at.stageY);
        center(p.hint, at.centerX, at.hintY);
        center(p.playerHand, at.centerX, at.handY);
        place(p.seats.you, at.youX - 52, at.youY);
        center(p.actions, at.centerX, at.actionsY);
    }
}

interface Spots {
    centerX: number;
    opponentX: [number, number];
    seatY: number;
    opponentHandY: number;
    bannerY: number;
    potY: number;
    stageY: number;
    hintY: number;
    handY: number;
    youX: number;
    youY: number;
    actionsY: number;
}

/** Phone: the opponents on top, pot and stage in the middle, your cards, balance and buttons below. */
const TALL: Spots = { centerX: 200, opponentX: [100, 300], seatY: 3, opponentHandY: 132, bannerY: 302, potY: 248, stageY: 290, hintY: 325, handY: 351, youX: 200, youY: 500, actionsY: 630 };

/** Desktop: the table on its side – opponents along the top, you along the bottom. */
const WIDE: Spots = { centerX: 600, opponentX: [380, 820], seatY: 52, opponentHandY: 184, bannerY: 300, potY: 258, stageY: 300, hintY: 340, handY: 391, youX: 330, youY: 440, actionsY: 590 };
