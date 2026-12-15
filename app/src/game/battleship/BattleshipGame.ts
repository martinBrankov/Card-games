import { timer, type Subscription } from 'rxjs';
import type { Modal, Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { fitFrame, isWide, placeInTopRow } from '../base/FrameLayout';
import { BattleshipFactory, shipButtonId, type BattleshipComponents } from './BattleshipFactory';
import type { BattleshipLogic } from './BattleshipLogic';
import { DEFAULT_BATTLESHIP_CONFIG, type BattleshipConfig } from './config';
import { canMove, fleetReady } from './moves';
import { FLEET, shipCells, sunkShips, type Placement } from './rules';
import type { BattleshipEmitted, BattleshipPhase } from './types';

export interface BattleshipCommands {
    /** Start a new game. */
    restart: void;
}

export interface BattleshipOutput {
    phase: BattleshipPhase;
    shot: { by: 'player' | 'bot'; result: 'miss' | 'hit' | 'sunk' };
    placed: { ok: boolean };
    gameOver: { win: boolean };
}

type Emitted<T extends BattleshipEmitted['type']> = Extract<BattleshipEmitted, { type: T }>;

const PHASES: BattleshipPhase[] = ['placing', 'playerTurn', 'botTurn', 'over'];
/** The screen is laid out on this frame, scaled to fit. */
const FRAME = { width: 400, height: 808 };
const FLASH_MS = 1200;

/**
 * „Морска битка“ against the bot Георги.
 * Place the fleet (pick a ship, „Завърти“, tap the cell where it starts – or „Случайно подреждане“; a
 * placed ship is dragged to move it and tapped to turn it), press „Започни“; then tap a cell of
 * „Противник“ to move the golden aim and press „Стреляй“. Every shot passes the turn. The factory builds
 * the components and the logic; this class connects them:
 * - board taps → PLACE / ROTATE_SHIP (a tap on a placed ship) / TARGET; drags → the green / red shadow
 *   (`canMove`) and MOVE_SHIP on drop; buttons → SELECT_SHIP / ROTATE / RANDOMIZE / START / FIRE / NEW_GAME
 * - the logic's state → both charts (ships, shots, aim), the plates, the buttons
 * - announcements (shot, gameOver) → banner and output signals
 */
export class BattleshipGame extends Game<BattleshipConfig, BattleshipCommands, BattleshipOutput> {
    private readonly factory: BattleshipFactory;
    private parts!: BattleshipComponents;
    private logic!: BattleshipLogic;
    private bannerTimer: Subscription | null = null;
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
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
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        this.bannerTimer?.unsubscribe();
        this.closeDialog();
        this.logic?.destroy(); // stops the machine, so a waiting bot turn is released too
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    private restart(): void {
        if (!this.isRunning) return;
        this.hideBanner();
        this.logic.send({ type: 'NEW_GAME' });
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.title, p.menu, p.botName, p.botPortrait, p.status, p.enemyBoard, p.enemyHeading, p.fleetBoard, p.fleetHeading, p.playerPortrait, p.turn, p.fire, p.ships, p.tools, p.banner];
    }

    private phase(): BattleshipPhase | null {
        const s = this.logic.snapshot;
        return s ? PHASES.find((p) => s.hasTag(p)) ?? null : null;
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
        this.listen(p.fire.output.on('action'), () => this.logic.send({ type: 'FIRE' }));
        this.listen(p.ships.output.on('action'), (id) => {
            const slot = FLEET.findIndex((_, i) => shipButtonId(i) === id);
            if (slot >= 0) this.logic.send({ type: 'SELECT_SHIP', slot });
        });
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'ROTATE') this.logic.send({ type: 'ROTATE' });
            if (id === 'RANDOM') this.logic.send({ type: 'RANDOMIZE' });
            if (id === 'START') this.logic.send({ type: 'START' });
            if (id === 'NEW_GAME') this.restart();
        });
        this.listen(p.menu.output.on('action'), () => this.openMenu());
    }

    /** While placing: a tap on a placed ship turns it, a tap on the water places the selected ship there. */
    private onFleetTap(cell: number): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const slot = ctx.placements.findIndex((s) => s !== null && (shipCells(s) ?? []).includes(cell));
        this.logic.send(slot >= 0 ? { type: 'ROTATE_SHIP', slot } : { type: 'PLACE', cell });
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
            if (!e.ok) this.flash({ title: this.config.texts.invalidPlace });
            this.notify('placed', { ok: e.ok });
        });
        on('shot', (e) => this.onShot(e));
        on('gameOver', (e) => this.onGameOver(e.winner));
    }

    private onShot({ by, result }: Emitted<'shot'>): void {
        const t = this.config.texts;
        const texts = by === 'player' ? { miss: t.miss, hit: t.hit, sunk: t.sunk } : { miss: t.botMiss, hit: t.botHit, sunk: t.botSunk };
        if (this.logic.snapshot?.context.winner === null) this.flash({ title: texts[result], tone: result === 'miss' ? 'info' : by === 'player' ? 'success' : 'warning' });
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

        // the charts: your fleet with Georgi's shots; Georgi's board shows shots and the ships already sunk only
        // ids = FLEET slots, so a drag names the ship the logic knows
        const mine = ctx.placements.flatMap((x, slot) => (x ? [{ ...x, id: slot }] : []));
        p.fleetBoard.commands.emit('setShips', this.shipViews(mine, sunkShips(mine, ctx.shotsAtPlayer)));
        p.fleetBoard.commands.emit('setShots', ctx.shotsAtPlayer.flatMap((shot, cell) => (shot ? [{ cell, hit: shot === 'hit' }] : [])));
        p.fleetBoard.commands.emit('setInteractive', phase === 'placing');
        p.fleetBoard.commands.emit('setDraggable', phase === 'placing');
        p.fleetBoard.commands.emit('setSelected', phase === 'placing' && ctx.placements[ctx.selected] ? ctx.selected : null);
        const sunkBot = sunkShips(ctx.botShips, ctx.shotsAtBot);
        p.enemyBoard.commands.emit('setShips', sunkBot.map((i) => ({ ...ctx.botShips[i], sunk: true })));
        p.enemyBoard.commands.emit('setShots', ctx.shotsAtBot.flatMap((shot, cell) => (shot ? [{ cell, hit: shot === 'hit' }] : [])));
        p.enemyBoard.commands.emit('setTarget', phase === 'playerTurn' ? ctx.target : null);
        p.enemyBoard.commands.emit('setInteractive', phase === 'playerTurn');

        // plates and portraits
        const placing = phase === 'placing';
        const placedCount = mine.length;
        p.status.commands.emit('setText', placing ? `${t.place} · ${placedCount}/${FLEET.length}` : phase === 'botTurn' ? t.enemyThinks : phase === 'over' ? (ctx.winner === 'player' ? t.won : t.lost) : t.enemyWaits);
        p.turn.commands.emit('setText', phase === 'over' ? (ctx.winner === 'player' ? t.won : t.lost) : phase === 'botTurn' ? t.enemyThinks : t.yourTurn);
        p.turn.visible = !placing;
        p.playerPortrait.visible = !placing;
        p.playerPortrait.commands.emit('setActive', phase === 'playerTurn');
        p.botPortrait.commands.emit('setActive', phase === 'botTurn');

        // buttons
        p.fire.visible = phase === 'playerTurn' || phase === 'botTurn';
        p.fire.commands.emit('setEnabled', { id: 'FIRE', enabled: phase === 'playerTurn' && ctx.target !== null });
        p.ships.visible = placing;
        FLEET.forEach((size, slot) => p.ships.commands.emit('setLabel', { id: shipButtonId(slot), label: slot === ctx.selected ? `‹${size}›` : ctx.placements[slot] ? `${size}✓` : String(size) }));
        p.tools.visible = placing || phase === 'over';
        p.tools.commands.emit('showOnly', phase === 'over' ? ['NEW_GAME'] : ['ROTATE', 'RANDOM', 'START']);
        const turned = ctx.placements[ctx.selected]?.horizontal ?? ctx.horizontal;
        p.tools.commands.emit('setLabel', { id: 'ROTATE', label: `${t.rotate} ${turned ? '↔' : '↕'}` });
        p.tools.commands.emit('setEnabled', { id: 'START', enabled: fleetReady(ctx) });
        this.layout(this.size);
    }

    // ---------------------------------------------------------------- banner and dialogs

    private flash(message: { title: string; subtitle?: string; tone?: 'info' | 'success' | 'warning' | 'danger' }): void {
        this.showBanner(message);
        this.bannerTimer = timer(FLASH_MS).subscribe(() => this.hideBanner());
    }

    private showBanner(message: { title: string; subtitle?: string; tone?: 'info' | 'success' | 'warning' | 'danger' }): void {
        this.bannerTimer?.unsubscribe();
        this.bannerTimer = null;
        this.parts.banner.commands.emit('show', message);
    }

    private hideBanner(): void {
        this.bannerTimer?.unsubscribe();
        this.bannerTimer = null;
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
        const { width, height } = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width, height });
        this.dialog?.commands.emit('setScreen', size);
        if (isWide(size)) return this.layoutWide(size);

        const scale = Math.min(width / FRAME.width, height / FRAME.height);
        const left = (width - FRAME.width * scale) / 2;
        const top = (height - FRAME.height * scale) / 2;
        const place = (part: { position: { set(x: number, y: number): void }; scale: { set(v: number): void } }, x: number, y: number) => {
            part.position.set(left + x * scale, top + y * scale);
            part.scale.set(scale);
        };
        const boardX = (FRAME.width - p.enemyBoard.layoutWidth) / 2;
        const centred = (part: { layoutWidth: number }) => (FRAME.width - part.layoutWidth) / 2;

        place(p.menu, 8, 6);
        if (!placeInTopRow(size, p.title)) place(p.title, centred(p.title), 6);
        place(p.botPortrait, 34, 70);
        place(p.botName, 62, 54);
        place(p.status, 184, 50);
        place(p.enemyBoard, boardX, 100);
        place(p.enemyHeading, centred(p.enemyHeading), 88);
        place(p.fleetBoard, boardX, 100 + p.enemyBoard.layoutHeight + 16);
        place(p.fleetHeading, centred(p.fleetHeading), 88 + p.enemyBoard.layoutHeight + 16);
        const bottom = 100 + 2 * p.enemyBoard.layoutHeight + 16 + 10;
        place(p.playerPortrait, 34, bottom + 27);
        place(p.turn, 62, bottom + 8);
        place(p.fire, FRAME.width - 10 - p.fire.layoutWidth, bottom + 4);
        place(p.ships, 10, bottom + 2);
        place(p.tools, 10, bottom + 48);
        place(p.banner, FRAME.width / 2, 400);
    }

    /** Desktop: the two boards side by side (enemy left, your fleet right), players above, tools below. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { layoutWidth: bw, layoutHeight: bh } = p.enemyBoard;
        const W = 2 * bw + 100;
        const H = bh + 220;
        const { place, center } = fitFrame(size, { width: W, height: H });
        const lx = 30;
        const rx = W - 30 - bw;
        place(p.menu, 8, 6);
        if (!placeInTopRow(size, p.title)) center(p.title, W / 2, 6);
        place(p.botPortrait, lx + 26, 74);
        place(p.botName, lx + 54, 58);
        place(p.status, rx, 54);
        place(p.enemyBoard, lx, 112);
        center(p.enemyHeading, lx + bw / 2, 100);
        place(p.fleetBoard, rx, 112);
        center(p.fleetHeading, rx + bw / 2, 100);
        const bottom = 112 + bh + 14;
        place(p.playerPortrait, lx + 26, bottom + 27);
        place(p.turn, lx + 54, bottom + 8);
        place(p.ships, rx, bottom + 2);
        place(p.tools, rx, bottom + 48);
        place(p.fire, W - 30 - p.fire.layoutWidth, bottom + 48);
        place(p.banner, W / 2, 112 + bh / 2);
    }
}
