import type { Modal, PhysicsField, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { World, type Body, type StepEvents } from '../physics';
import { PhysicsGame } from '../physics/PhysicsGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { BOARD, LANDED_DEPTH, buildBoard, dropBall, nudgeBalls, pegAt, slotOf, slotX } from './board';
import { PlinkoFactory, type PlinkoComponents } from './PlinkoFactory';
import type { PlinkoLogic } from './PlinkoLogic';
import { DEFAULT_PLINKO_CONFIG, type PlinkoConfig } from './config';
import { MULTIPLIERS, RISKS, SLOTS, multiplierText, type PlinkoRisk } from './rules';
import type { PlinkoEmitted, PlinkoPhase } from './types';

export interface PlinkoCommands {
    restart: void;
}

export interface PlinkoOutput {
    phase: PlinkoPhase;
    dropped: { bet: number };
    landed: { multiplier: number; win: number };
    denied: void;
    broke: void;
}

type Emitted<T extends PlinkoEmitted['type']> = Extract<PlinkoEmitted, { type: T }>;

/** A falling ball and what it was dropped with. */
interface Ball {
    body: Body;
    bet: number;
    risk: PlinkoRisk;
    landed: boolean;
    /** Seconds in the air. */
    age: number;
}

/** Where the bank is kept (this browser only). */
const BANK_KEY = 'plinko.bank';
/** A landed ball stays in its slot this long, ms. */
const SETTLE_MS = 700;
/** Ids of the slot cups on the field (they are pictures only, not bodies of the world). */
const SLOT_VIEW = 100000;
const DROPPER_VIEW = 100100;
/** A ball slower than 20 px/s after this long in the air gets a push, s. */
const STUCK_S = 10;
/** A hit on a peg faster than this makes it pulse, px/s. */
const PEG_PULSE_SPEED = 160;

function loadBank(): number | undefined {
    try {
        const saved = Number(globalThis.localStorage?.getItem(BANK_KEY));
        return Number.isFinite(saved) && saved > 0 ? saved : undefined;
    } catch {
        return undefined;
    }
}

function saveBank(balance: number): void {
    try {
        globalThis.localStorage?.setItem(BANK_KEY, String(balance));
    } catch {
        // no storage: the bank lasts this visit
    }
}

/**
 * „Плинко“: drop gold balls through 12 rows of pegs into 13 slots; the bet × the slot is won. The bounces
 * are real physics (`board.ts` in a `World`); `PlinkoLogic` keeps the bank, the bet and the risk (a level
 * of the menu). „Авто“ drops ten balls one after another; the bank is kept on the device.
 */
export class PlinkoGame extends PhysicsGame<PlinkoConfig, PlinkoCommands, PlinkoOutput> {
    private readonly factory: PlinkoFactory;
    private logic!: PlinkoLogic;
    private balls: Ball[] = [];
    private autoLeft = 0;
    private autoTimer: ReturnType<typeof setInterval> | null = null;
    private readonly timers = new Set<ReturnType<typeof setTimeout>>();

    constructor(settings: Settings<PlinkoConfig> | undefined, host: GameHost) {
        super('Plinko', DEFAULT_PLINKO_CONFIG, settings, host);
        this.factory = new PlinkoFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): PlinkoComponents {
        return this.parts as PlinkoComponents;
    }

    protected get field(): PhysicsField {
        return this.p.field;
    }

    protected screen(): PlinkoComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ balance: loadBank(), risk: this.riskOf(level) });
        this.showSlots();
        this.startLoop();
    }

    /** A „new game“ of a level = another risk (the bank stays). */
    protected newGame(level: string): void {
        this.logic.send({ type: 'SET_RISK', risk: this.riskOf(level) });
    }

    protected stopLogic(): void {
        this.stopAuto();
        for (const timer of this.timers) clearTimeout(timer);
        this.timers.clear();
        this.logic?.destroy();
    }

    private riskOf(level: string): PlinkoRisk {
        return (RISKS as readonly string[]).includes(level) ? (level as PlinkoRisk) : 'medium';
    }

    protected wire(): void {
        const p = this.p;
        const art = (key: Parameters<PlinkoFactory['art']>[0]) => this.factory.art(key);
        this.logic = this.factory.createLogic();
        this.world = new World({ hz: BOARD.hz });
        const board = buildBoard(this.world);
        for (const peg of board.pegs) this.show(peg, { picture: art('peg'), pictureScale: 1.9, color: 0xe2b85a, edge: 0x8a6a2a });
        for (const rail of board.rails) this.show(rail, { color: 0xc9a24b, edge: 0x6a4a18 });
        for (const divider of board.dividers) this.show(divider, { color: 0xc9a24b, edge: 0x6a4a18, layer: 2 });
        this.show(board.floor, { color: 0x2a0a10, edge: 0xc9a24b });
        p.field.commands.emit('addBody', { id: DROPPER_VIEW, shape: { type: 'box', width: 34, height: 18 }, x: BOARD.width / 2, y: BOARD.dropY - 8, picture: art('dropper'), pictureScale: 1.6, color: 0xc9a24b, edge: 0x6a4a18, layer: 3 });

        this.listen(p.bets.output.on('action'), (id) => {
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.drops.output.on('action'), (id) => {
            if (id === 'DROP') this.logic.send({ type: 'DROP' });
            if (id === 'AUTO') this.startAuto();
            if (id === 'REFILL') this.logic.send({ type: 'REFILL' });
        });
        const on = <T extends PlinkoEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('dropped', (e) => {
            this.showWager(e.bet);
            const body = dropBall(this.world, Math.random);
            this.show(body, { picture: art('ball'), pictureScale: 1.15, color: 0xf0c96e, edge: 0x9a7a30, layer: 2 });
            this.balls.push({ body, bet: e.bet, risk: e.risk, landed: false, age: 0 });
            saveBank(e.balance);
            this.notify('dropped', { bet: e.bet });
        });
        on('landed', (e) => {
            const t = this.config.texts;
            saveBank(e.balance);
            p.field.commands.emit('pulse', SLOT_VIEW + e.slot);
            p.field.commands.emit('burst', { x: slotX(e.slot), y: BOARD.slotTop + 14, color: e.multiplier >= 1 ? 0xf6dc95 : 0x9a8a70, count: e.multiplier >= 3 ? 16 : 8 });
            p.win.commands.emit('setText', `${t.win} ${e.win} · ×${multiplierText(e.multiplier)}`);
            if (e.multiplier >= 10) this.showBanner({ title: t.bigWin.replace('{multiplier}', multiplierText(e.multiplier)), subtitle: `+${e.win}`, tone: 'success' });
            this.notify('landed', { multiplier: e.multiplier, win: e.win });
        });
        on('denied', () => {
            this.stopAuto();
            this.notify('denied');
        });
        on('riskChanged', () => this.showSlots());
        on('broke', () => {
            const t = this.config.texts;
            this.stopAuto();
            this.showBanner({ title: t.broke, subtitle: t.brokeDetails, tone: 'warning' });
            this.notify('broke');
        });
        on('refilled', (e) => {
            saveBank(e.balance);
            this.hideBanner();
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** The slot cups with the numbers of the current risk. */
    private showSlots(): void {
        const risk = this.logic.snapshot?.context.risk ?? 'medium';
        for (let k = 0; k < SLOTS; k++) {
            const m = MULTIPLIERS[risk][k];
            const tier = m >= 5 ? 'slotHigh' : m >= 1.1 ? 'slotMid' : 'slotLow';
            this.p.field.commands.emit('addBody', {
                id: SLOT_VIEW + k,
                shape: { type: 'box', width: BOARD.dx - 4, height: 30 },
                x: slotX(k),
                y: BOARD.slotTop + BOARD.slotHeight - 16,
                picture: this.factory.art(tier),
                color: tier === 'slotHigh' ? 0xb23a31 : tier === 'slotMid' ? 0xd9a43a : 0x3f8a52,
                edge: 0x2a1408,
                label: multiplierText(m),
                labelColor: 0xfff4d6,
                layer: 0,
            });
        }
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: PlinkoPhase = s.hasTag('broke') ? 'broke' : 'playing';
        this.notify('phase', phase);
        const ctx = s.context;
        this.p.bank.commands.emit('setBank', ctx.balance);
        this.p.bank.commands.emit('setText', `${t.bank} ${ctx.balance}`);
        if (ctx.lastWin === null) this.p.win.commands.emit('setText', `${t.win} —`);
        this.p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${ctx.bet}` });
        this.p.drops.commands.emit('showOnly', phase === 'broke' ? ['REFILL'] : ['DROP', 'AUTO']);
        this.p.drops.commands.emit('setEnabled', { id: 'DROP', enabled: ctx.balance >= ctx.bet });
    }

    private startAuto(): void {
        this.stopAuto();
        this.autoLeft = this.config.auto.balls;
        const next = () => {
            if (this.autoLeft-- <= 0) return this.stopAuto();
            this.logic.send({ type: 'DROP' });
        };
        next();
        this.autoTimer = setInterval(next, this.config.auto.everyMs);
    }

    private stopAuto(): void {
        if (this.autoTimer) clearInterval(this.autoTimer);
        this.autoTimer = null;
        this.autoLeft = 0;
    }

    protected afterStep(events: StepEvents, dt: number): void {
        nudgeBalls(events, Math.random);
        for (const hit of events.began) {
            const peg = hit.a.tag === 'peg' ? hit.a : hit.b.tag === 'peg' ? hit.b : null;
            if (peg && hit.speed > PEG_PULSE_SPEED) this.field.commands.emit('pulse', peg.id);
        }
        for (const ball of this.balls) {
            if (ball.landed) continue;
            const b = ball.body;
            ball.age += dt;
            // never seen in 8000 simulated balls, but a ball must never hang: the board „shakes“ it
            if (ball.age > STUCK_S && b.speed < 20) b.setVelocity((Math.random() - 0.5) * 160, 60);
            if (b.y > BOARD.slotTop + LANDED_DEPTH) {
                ball.landed = true;
                this.logic.send({ type: 'LANDED', slot: slotOf(b.x), bet: ball.bet, risk: ball.risk });
                this.later(SETTLE_MS, () => this.removeBall(ball));
            } else if (b.y > BOARD.height + 40) {
                // cannot happen with the rails, but never keep a lost ball's bet
                ball.landed = true;
                this.logic.send({ type: 'LANDED', slot: slotOf(b.x), bet: ball.bet, risk: ball.risk });
                this.removeBall(ball);
            }
        }
    }

    private removeBall(ball: Ball): void {
        this.forget(ball.body);
        this.balls = this.balls.filter((b) => b !== ball);
    }

    private later(ms: number, run: () => void): void {
        const timer = setTimeout(() => {
            this.timers.delete(timer);
            if (!this.destroyed) run();
        }, ms);
        this.timers.add(timer);
    }
}

/** For the design tool and tests: the first peg (the apex). */
export const PLINKO_APEX = pegAt(0, 1);
