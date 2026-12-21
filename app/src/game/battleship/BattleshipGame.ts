import { animationFrames, Subscription } from 'rxjs';
import { type Modal, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { placeInTopRow, type Placeable } from '../base/FrameLayout';
import { BattleshipFactory, type BattleshipComponents } from './BattleshipFactory';
import type { BattleshipLogic } from './BattleshipLogic';
import { DEFAULT_BATTLESHIP_CONFIG, type BattleshipConfig } from './config';
import { canMove, fleetReady } from './moves';
import { camera, duration, flight, focusProgress, HOME, impact, launch, returnProgress, returnStart, smooth, type Move } from './BattleCamera';
import { FLEET, SIZE, firingShip, shipCells, sunkShips, type Placement } from './rules';
import type { BattleshipEmitted, BattleshipPhase } from './types';

export interface BattleshipCommands {
    /** Start a new game. */
    restart: void;
}

export interface BattleshipOutput {
    phase: BattleshipPhase;
    treasure: 'point' | 'win' | 'lose';
    shot: { by: 'player' | 'bot'; result: 'miss' | 'hit' | 'sunk' };
    placed: { ok: boolean };
    gameOver: { win: boolean };
}

type Emitted<T extends BattleshipEmitted['type']> = Extract<BattleshipEmitted, { type: T }>;

const PHASES: BattleshipPhase[] = ['placing', 'playerTurn', 'botTurn', 'over'];
/** The screen is laid out on this frame, scaled to fit. */
const FRAME = { width: 400, height: 808 };

/**
 * „Морска битка“ against the bot Георги.
 * Place the fleet (pick a ship, „Завърти“, tap the cell where it starts – or „Разбъркай“; a
 * placed ship is dragged to move it and selected for rotation), press „Започни“; then tap a cell of
 * the enemy board to move the golden aim and press „Стреляй“. Every shot passes the turn. The factory builds
 * the components and the logic; this class connects them:
 * - board taps → PLACE / SELECT_SHIP / TARGET; drags → the green / red shadow
 *   (`canMove`) and MOVE_SHIP on drop; buttons → ROTATE / RANDOMIZE / START / FIRE / NEW_GAME
 * - the logic's state → both charts (ships, shots, aim), the plates, the buttons
 * - announcements (shot, gameOver) → banner and output signals
 */
export class BattleshipGame extends Game<BattleshipConfig, BattleshipCommands, BattleshipOutput> {
    private readonly factory: BattleshipFactory;
    private parts!: BattleshipComponents;
    private logic!: BattleshipLogic;
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
    private voyage?: ReturnType<BattleshipFactory['createVoyage']> & { subscriptions: Subscription };
    private dialog: Modal | null = null;
    /** „Правила“ was chosen: show the rules when the menu is gone. */
    private rulesNext = false;

    constructor(settings: Settings<BattleshipConfig> | undefined, host: GameHost) {
        super('Battleship', DEFAULT_BATTLESHIP_CONFIG, settings, host);
        this.factory = new BattleshipFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.bindInput();
        this.bindAnnouncements();
        this.listen(this.logic.state$, () => this.showState());
    }

    protected run(): void {
        this.logic.start({ rules: { ...this.config.rules, waitForImpact: true } });
        this.logic.send({ type: 'RANDOMIZE' });
    }

    protected teardown(): void {
        this.closeVoyage(false);
        if (this.parts) this.stopCamera();
        this.closeDialog();
        this.logic?.destroy(); // stops the machine, so a waiting bot turn is released too
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    private restart(): void {
        if (!this.isRunning) return;
        if (this.voyage) {
            this.voyage.logic.send({ type: 'restart' });
            return;
        }
        this.stopCamera();
        this.hideBanner();
        this.logic.send({ type: 'NEW_GAME' });
        this.logic.send({ type: 'RANDOMIZE' });
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.sea, p.enemyBoard, p.fleetBoard, p.salvo, p.title, p.menu, p.botName, p.botPortrait, p.status, p.fleetHeading, p.playerPortrait, p.fire, p.tools, p.voyage, p.banner];
    }

    private phase(): BattleshipPhase | null {
        const s = this.logic.snapshot;
        return s ? PHASES.find((p) => s.hasTag(p)) ?? null : null;
    }

    private move: Move | null = null;
    private frames?: Subscription;
    private boardSize = 1;
    private boardY = 0;

    private point(cell: number, home: boolean) {
        const board = this.parts.fleetBoard;
        const { x, y } = board.cellCenter(cell);
        return { x: x / board.layoutWidth - 0.5, y: y / board.layoutHeight - 0.5 + (home ? HOME : 0) };
    }

    private fire(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || this.move || this.dialog || ctx.target === null || !this.logic.can({ type: 'FIRE' })) return;
        const source = firingShip(ctx.placements, ctx.shotsAtPlayer, ctx.shotsAtBot.filter(Boolean).length);
        this.begin('out', source, ctx.target);
    }

    private begin(kind: 'start' | 'out', source: ReturnType<typeof firingShip>, cell: number): void {
        this.hideBanner();
        this.move = { kind, slot: source?.slot ?? null, from: source && kind === 'out' ? this.point(source.cell, true) : null, to: this.point(cell, false), time: 0, hit: false, landed: false };
        this.showState();
        this.frames?.unsubscribe();
        let last = 0;
        this.frames = animationFrames().subscribe(({ elapsed }) => {
            const dt = Math.min(0.06, (elapsed - last) / 1000);
            last = elapsed;
            if (!this.dialog && !document.hidden) this.advance(dt);
        });
    }

    private stopCamera(): void {
        this.frames?.unsubscribe();
        this.move = null;
        this.parts.salvo.commands.emit('frame', null);
    }

    private advance(dt: number): void {
        const m = this.move;
        if (!m) return;
        const previous = m.time;
        m.time += dt;
        if (m.kind === 'in' && previous < launch(m) && m.time >= launch(m)) this.hideBanner();
        if (m.kind === 'in' && previous < returnStart(m) && m.time >= returnStart(m) && this.phase() !== 'over') this.hideBanner();
        if (m.kind !== 'start' && !m.landed && m.time >= impact(m)) {
            m.landed = true;
            this.logic.send(m.kind === 'out' ? { type: 'FIRE' } : { type: 'BOT_IMPACT' });
        }
        if (m.time < duration(m, this.phase() === 'over')) return this.renderCamera();
        const ctx = this.logic.snapshot?.context;
        if (m.kind === 'out' && ctx?.incoming != null) {
            const source = firingShip(ctx.botShips, ctx.shotsAtBot, ctx.shotsAtPlayer.filter(Boolean).length);
            this.move = { kind: 'in', from: null, previousTarget: m.to, to: this.point(ctx.incoming, true),
                slot: source?.slot ?? null, time: m.time - duration(m), hit: false, landed: false };
            this.showState();
            this.showBanner({ title: this.config.texts.incoming, tone: 'warning' });
            return;
        }
        this.stopCamera();
        if (this.phase() !== 'over') this.hideBanner();
        this.showState();
    }

    private renderCamera(): void {
        const p = this.parts;
        const m = this.move;
        const ctx = this.logic.snapshot?.context;
        const own = this.phase() === 'placing' || ctx?.winner === 'bot';
        const pose = m ? camera(m, !!ctx?.winner) : { x: 0, y: own ? HOME : 0, zoom: 1 };
        const span = this.boardSize * pose.zoom;
        const x = this.size.width / 2 - span * pose.x;
        const y = this.boardY - span * pose.y;
        // Visibility follows the stage of the shot, not the target row. A close-up of
        // a ship at the very top must not pull the other board into view.
        let fleet = own ? 1 : 0;
        let enemy = 1 - fleet;
        if (m) {
            if (m.kind === 'start') {
                enemy = smooth(m.time / duration(m));
                fleet = 1 - enemy;
            } else if (m.kind === 'out') {
                const t = (m.time - launch(m)) / flight(m);
                const crossing = ctx?.winner ? 0 : returnProgress(m);
                fleet = focusProgress(m) * (1 - smooth((t - 0.55) / 0.36)) + crossing;
                enemy = Math.max(1 - focusProgress(m), smooth((t - 0.1) / 0.32)) - crossing;
            } else {
                fleet = focusProgress(m) * (ctx?.winner ? 1 : 1 - returnProgress(m));
                enemy = 1 - fleet;
            }
        }
        p.sea.visible = !!m;
        if (m) {
            // Keep the sea continuous across the handoff to return fire.
            const fadeIn = m.kind === 'in' ? 1 : smooth(m.time / 0.55);
            const fadeOut = m.kind === 'out' && !ctx?.winner ? 1 : smooth((duration(m, !!ctx?.winner) - m.time) / 0.55);
            p.sea.alpha = fadeIn * fadeOut;
        }
        for (const [board, offset] of [[p.enemyBoard, 0], [p.fleetBoard, HOME]] as const) {
            board.alpha = offset === HOME ? fleet : enemy;
            board.visible = board.alpha > 0;
            board.scale.set(span / board.layoutWidth);
            board.position.set(x - span / 2, y + span * (offset - 0.5));
        }
        if (!m || m.kind === 'start') return;
        const end = { x: x + span * m.to.x, y: y + span * m.to.y };
        const start = m.from ? { x: x + span * m.from.x, y: y + span * m.from.y }
            : { x: this.size.width * (m.kind === 'in' ? 0.24 : 0.74), y: m.kind === 'in' ? -60 : this.size.height + 60 };
        p.salvo.commands.emit('frame', {
            start, end, slot: m.slot, time: m.time - launch(m), duration: flight(m), hit: m.hit, muzzle: !!m.from,
            scale: this.boardSize / 380, mountScale: span / p.fleetBoard.layoutWidth, arc: m.from ? span * 0.26 : this.boardSize * 0.16,
        });
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.fleetBoard.output.on('tapCell'), (cell) => this.onFleetTap(cell));
        this.listen(p.fleetBoard.output.on('dragShip'), ({ id, row, col }) => this.showDragShadow(id, row, col));
        this.listen(p.fleetBoard.output.on('dropShip'), ({ id, row, col }) => {
            p.fleetBoard.commands.emit('setPreview', null);
            this.logic.send({ type: 'MOVE_SHIP', slot: id, row, col });
        });
        this.listen(p.enemyBoard.output.on('tapCell'), (cell) => this.logic.send({ type: 'TARGET', cell }));
        this.listen(p.fire.output.on('action'), () => this.fire());
        this.listen(p.voyage.output.on('action'), () => this.openVoyage());
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'ROTATE') this.logic.send({ type: 'ROTATE' });
            if (id === 'RANDOM') this.logic.send({ type: 'RANDOMIZE' });
            if (id === 'START' && !this.move && this.logic.can({ type: 'START' })) {
                this.logic.send({ type: 'START' });
                this.begin('start', null, 0);
            }
            if (id === 'NEW_GAME') this.restart();
        });
        this.listen(p.menu.output.on('action'), () => this.openMenu());
    }

    /** Only leave the editable chart. No bot timers or salvos may run underneath the voyage. */
    private openVoyage(): void {
        if (this.voyage || this.dialog || this.move || this.phase() !== 'placing') return;
        const { view, logic } = this.factory.createVoyage();
        const subscriptions = new Subscription();
        this.voyage = { view, logic, subscriptions };
        this.host.scene.remove(...this.sceneOrder());
        this.host.scene.add(view);
        view.commands.emit('resize', this.size);
        let last = 0, dt = 0;
        subscriptions.add(view.output.on('leave').subscribe(() => this.closeVoyage(true)));
        subscriptions.add(view.output.on('action').subscribe(type => {
            if (!this.dialog && !this.host.menuOpen) logic.send({ type });
        }));
        subscriptions.add(view.output.on('controls').subscribe(keys => logic.send({ type: 'frame', keys, dt })));
        subscriptions.add(logic.on$('treasure').subscribe(({ result }) => this.notify('treasure', result)));
        subscriptions.add(logic.state$.subscribe(s => view.commands.emit('frame', s.context)));
        logic.start(undefined);
        subscriptions.add(animationFrames().subscribe(({ timestamp }) => {
            dt = last ? Math.min(.1, (timestamp-last)/1000) : 0;
            last = timestamp;
            if (!this.dialog && !this.host.menuOpen && !document.hidden) view.commands.emit('sample', dt);
        }));
    }

    /** Keep the original fleet and selection. Release the extra WebGL context before remounting. */
    private closeVoyage(restore: boolean): void {
        if (!this.voyage) return;
        const { subscriptions, view, logic } = this.voyage;
        this.voyage = undefined;
        subscriptions.unsubscribe();
        logic.destroy();
        this.host.scene.remove(view);
        view.destroy();
        if (restore) {
            this.host.scene.add(...this.sceneOrder());
            this.showState();
        }
    }

    private onFleetTap(cell: number): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        // Cycle through a stack so even a fully covered ship can be selected and dragged.
        const slots = ctx.placements.flatMap((s, i) => s && shipCells(s)?.includes(cell) ? [i] : []);
        if (slots.length) {
            const slot = slots[(slots.indexOf(ctx.selected) + 1) % slots.length];
            this.logic.send({ type: 'SELECT_SHIP', slot });
        } else if (ctx.placements[ctx.selected]) {
            this.logic.send({ type: 'MOVE_SHIP', slot: ctx.selected, row: Math.floor(cell / SIZE), col: cell % SIZE });
        } else this.logic.send({ type: 'PLACE', cell });
    }

    /** The shadow of a dragged ship (ids are FLEET slots): green where it may go, red where it may not. */
    private showDragShadow(slot: number, row: number, col: number): void {
        const ctx = this.logic.snapshot?.context;
        const ship = ctx?.placements[slot];
        if (!ctx || !ship) return;
        this.parts.fleetBoard.commands.emit('setPreview', { ship: { ...ship, row, col }, valid: canMove(ctx, slot, row, col) });
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends BattleshipEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('placed', (e) => {
            this.notify('placed', { ok: e.ok });
        });
        on('shot', (e) => this.onShot(e));
        on('gameOver', (e) => this.onGameOver(e.winner));
    }

    private onShot({ by, result }: Emitted<'shot'>): void {
        const t = this.config.texts;
        if (this.move) this.move.hit = result !== 'miss';
        const texts = by === 'player' ? { miss: t.miss, hit: t.hit, sunk: t.sunk } : { miss: t.botMiss, hit: t.botHit, sunk: t.botSunk };
        if (this.logic.snapshot?.context.winner === null) this.showBanner({ title: texts[result], tone: result === 'miss' ? 'info' : by === 'player' ? 'success' : 'warning' });
        this.notify('shot', { by, result });
    }

    private onGameOver(winner: 'player' | 'bot'): void {
        const t = this.config.texts;
        this.showBanner({ title: winner === 'player' ? t.won : t.lost, subtitle: t.sunk, tone: winner === 'player' ? 'success' : 'danger' });
        this.notify('gameOver', { win: winner === 'player' });
    }

    /** The ships of a fleet as the chart draws them, the sunk ones marked. */
    private shipViews(ships: readonly (Placement & { id?: number })[], sunk: readonly number[]) {
        return ships.map((s, i) => ({ ...s, sunk: sunk.includes(i) }));
    }

    /** Everything on screen, from the logic's state. */
    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const p = this.parts;
        const ctx = s.context;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        const busy = this.move !== null;
        const aiming = !busy && phase === 'playerTurn';

        // the charts: your fleet with Georgi's shots; Georgi's board shows shots and the ships already sunk only
        // ids = FLEET slots, so a drag names the ship the logic knows
        const mine = ctx.placements.flatMap((x, slot) => (x ? [{ ...x, id: slot, conflict: phase === 'placing' && !canMove(ctx, slot, x.row, x.col) }] : []));
        if (phase === 'placing') mine.sort((a, b) => Number(a.id === ctx.selected) - Number(b.id === ctx.selected));
        p.fleetBoard.commands.emit('setShips', this.shipViews(mine, sunkShips(mine, ctx.shotsAtPlayer)));
        p.fleetBoard.commands.emit('setShots', ctx.shotsAtPlayer.flatMap((shot, cell) => (shot ? [{ cell, hit: shot === 'hit' }] : [])));
        p.fleetBoard.commands.emit('setInteractive', phase === 'placing');
        p.fleetBoard.commands.emit('setDraggable', phase === 'placing');
        p.fleetBoard.commands.emit('setSelected', phase === 'placing' && ctx.placements[ctx.selected] ? ctx.selected : null);
        const sunkBot = sunkShips(ctx.botShips, ctx.shotsAtBot);
        p.enemyBoard.commands.emit('setShips', sunkBot.map((i) => ({ ...ctx.botShips[i], sunk: true })));
        p.enemyBoard.commands.emit('setShots', ctx.shotsAtBot.flatMap((shot, cell) => (shot ? [{ cell, hit: shot === 'hit' }] : [])));
        p.enemyBoard.commands.emit('setTarget', phase === 'playerTurn' ? ctx.target : null);
        p.enemyBoard.commands.emit('setInteractive', aiming);

        // plates and portraits
        const placing = phase === 'placing';
        const placedCount = mine.filter(ship => !ship.conflict).length;
        p.status.commands.emit('setText', placing ? `${t.place} · ${placedCount}/${FLEET.length}` : phase === 'botTurn' ? t.enemyThinks : phase === 'over' ? (ctx.winner === 'player' ? t.won : t.lost) : t.enemyWaits);
        // The logic advances on impact. Keep the avatar glow with the shot still on screen.
        const botActing = this.move ? this.move.kind === 'in' : phase === 'botTurn';
        p.playerPortrait.visible = !placing && phase !== 'over';
        p.botPortrait.visible = p.botName.visible = !busy && !placing;
        p.status.visible = !busy;
        p.fleetHeading.visible = !busy && (placing || ctx.winner === 'bot');
        p.playerPortrait.commands.emit('setActive', !botActing && phase === 'playerTurn');
        p.botPortrait.commands.emit('setActive', botActing);

        // buttons
        p.fire.visible = aiming;
        p.fire.commands.emit('setEnabled', { id: 'FIRE', enabled: aiming && ctx.target !== null });
        p.voyage.visible = placing && !busy;
        p.tools.visible = !busy && (placing || phase === 'over');
        p.tools.commands.emit('showOnly', phase === 'over' ? ['NEW_GAME'] : ['ROTATE', 'RANDOM', 'START']);
        const turned = ctx.placements[ctx.selected]?.horizontal ?? ctx.horizontal;
        p.tools.commands.emit('setLabel', { id: 'ROTATE', label: `${t.rotate} ${turned ? '↔' : '↕'}` });
        p.tools.commands.emit('setEnabled', { id: 'START', enabled: fleetReady(ctx) });
        this.layout(this.size);
    }

    // ---------------------------------------------------------------- banner and dialogs

    private showBanner(message: { title: string; subtitle?: string; tone?: 'info' | 'success' | 'warning' | 'danger' }): void {
        this.parts.banner.commands.emit('show', message);
    }

    private hideBanner(): void {
        this.parts.banner.commands.emit('hide');
    }

    private openMenu(message = ''): void {
        const m = this.config.texts.menu;
        this.openDialog(
            this.factory.dialog({ title: m.title, message, buttons: [{ label: m.newGame, value: 'new', gold: true }, { label: m.rules, value: 'rules' }, { label: m.back, value: 'back' }] }),
            (value) => {
                if (value === 'new') this.restart();
                if (value === 'rules') this.rulesNext = true;
            },
        );
    }

    private openDialog(dialog: Modal, onChoice: (value: string) => void): void {
        if (this.dialog) {
            dialog.destroy({ children: true }); // one dialog at a time: the new one is not shown, so free it
            return;
        }
        this.dialog = dialog;
        this.host.scene.add(dialog);
        dialog.commands.emit('setScreen', this.size);
        dialog.output.on('close').subscribe(onChoice);
        dialog.output.on('closed').subscribe(() => {
            this.closeDialog(dialog);
            this.openRulesIfAsked();
        });
    }

    /** „Правила“ in the menu: the rules open once the menu has faded out (its `closed`), not after a guessed delay. */
    private openRulesIfAsked(): void {
        if (!this.rulesNext) return;
        this.rulesNext = false;
        this.openMenu(this.config.texts.rules);
    }

    private closeDialog(dialog: Modal | null = this.dialog): void {
        if (!dialog) return;
        if (this.dialog === dialog) this.dialog = null;
        this.host.scene.remove(dialog);
        dialog.destroy({ children: true });
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        this.size = size;
        this.dialog?.commands.emit('setScreen', size);
        if (this.voyage) {
            this.voyage.view.commands.emit('resize', size);
            return;
        }
        const { width, height } = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width, height });
        p.sea.commands.emit('setSize', { width, height });
        const ui = Math.min(width / 400, height / 580, 1.35);
        const left = (width - 400 * ui) / 2;
        const place = (part: Placeable, x: number, y: number) => {
            part.scale.set(ui);
            part.position.set(left + x * ui, y);
        };
        const top = placeInTopRow(size, p.title) ? 0 : 56 * ui;
        place(p.menu, 8, 6 * ui);
        if (top) place(p.title, 101, 6 * ui);
        this.boardSize = Math.min(width - 6, height - top - (p.voyage.visible ? 246 : 196) * ui);
        this.boardY = (height + top - 12 * ui) / 2;
        const above = this.boardY - this.boardSize / 2;
        const below = this.boardY + this.boardSize / 2;
        const header = above - (p.fleetHeading.visible ? 61 : 46) * ui;
        place(p.botPortrait, 46, header);
        place(p.botName, 92, header - 15 * ui);
        place(p.status, this.phase() === 'placing' ? 100 : 200, header - 20 * ui);
        place(p.fleetHeading, 110, above - 31 * ui);
        place(p.playerPortrait, 46, below + 46 * ui);
        place(p.fire, (FRAME.width - p.fire.layoutWidth) / 2, below + 25 * ui);
        place(p.tools, 10, below + 18 * ui);
        place(p.voyage, (FRAME.width - p.voyage.layoutWidth) / 2, below + 70 * ui);
        place(p.banner, 200, this.phase() === 'over' && !this.move ? this.boardY : above - 30 * ui);
        this.renderCamera();
    }
}
