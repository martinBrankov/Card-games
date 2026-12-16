import { distinctUntilChanged, map, timer, type Subscription } from 'rxjs';
import type { BannerMessage, BoardSpot, Modal, Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { fitFrame, isWide, placeInTopRow } from '../base/FrameLayout';
import { TablaFactory, type TablaComponents } from './TablaFactory';
import type { TablaLogic } from './TablaLogic';
import { DEFAULT_TABLA_CONFIG, type TablaConfig } from './config';
import { canDouble, movesNow, turnComplete } from './moves';
import { diceToPlay, type Side } from './rules';
import type { GameResult, TablaEmitted, TablaPhase } from './types';

export interface TablaCommands {
    /** Start a new match. */
    restart: void;
}

export interface TablaOutput {
    phase: TablaPhase;
    rolled: Side;
    moved: { side: Side; hit: boolean };
    gameOver: { win: boolean };
    matchOver: { win: boolean };
}

type Snapshot = NonNullable<TablaLogic['snapshot']>;
type Emitted<T extends TablaEmitted['type']> = Extract<TablaEmitted, { type: T }>;

const PHASES: TablaPhase[] = ['opening', 'playerRoll', 'playerMove', 'playerAnswer', 'botTurn', 'gameOver', 'matchOver'];
/** The screen is laid out on this frame (the GPT design), scaled to fit. */
const FRAME = { width: 400, height: 830 };
const BOARD = { x: 1, y: 132 };
const FLASH_MS = 1600;

/**
 * Tabla (backgammon) against the bot Георги, in the GPT tabla design.
 * Roll with „ХВЪРЛИ“, tap a checker then a gold dot to move it, „↶“ undoes, „ХОД“ ends the turn.
 * The factory builds the components and the logic; this class connects them:
 * - board taps and buttons → logic events
 * - logic announcements (rolled, moved, doubled, game over…) → board, dice, banner
 * - the logic's state → which buttons show, what can be moved, names, score
 */
export class TablaGame extends Game<TablaConfig, TablaCommands, TablaOutput> {
    private readonly factory: TablaFactory;
    private parts!: TablaComponents;
    private logic!: TablaLogic;
    private selected: BoardSpot | null = null;
    private bannerTimer: Subscription | null = null;
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
    private dialog: Modal | null = null;
    /** „Правила“ was chosen: show the rules when the menu is gone. */
    private rulesNext = false;

    constructor(settings: Settings<TablaConfig> | undefined, host: GameHost) {
        super('Tabla', DEFAULT_TABLA_CONFIG, settings, host);
        this.factory = new TablaFactory(host, this.config);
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
        this.bindState();
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        this.bannerTimer?.unsubscribe();
        this.closeDialog();
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    private restart(): void {
        if (this.isRunning) this.run();
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.title, p.score, p.menu, p.settings, p.botName, p.botPortrait, p.board, p.dice, p.playerName, p.playerPortrait, p.yourTurn, p.rollBar, p.answerBar, p.undoBar, p.commitBar, p.endBar, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.board.output.on('tap'), (spot) => this.onSpot(spot));
        for (const bar of [p.rollBar, p.answerBar, p.undoBar, p.commitBar, p.endBar]) this.listen(bar.output.on('action'), (id) => this.onAction(id));
        for (const bar of [p.menu, p.settings]) this.listen(bar.output.on('action'), () => this.openMenu());
    }

    private onAction(id: string): void {
        switch (id) {
            case 'ROLL':
            case 'DOUBLE':
            case 'TAKE':
            case 'DROP':
            case 'COMMIT':
            case 'NEXT_GAME':
            case 'NEW_MATCH':
                this.select(null);
                return this.logic.send({ type: id });
            case 'UNDO':
                this.select(null);
                return this.logic.send({ type: 'UNDO' });
        }
    }

    /** Tap a checker you can move (its targets light up), then a target; tap it again to drop it. */
    private onSpot(spot: BoardSpot): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot?.hasTag('playerMove')) return;
        const moves = movesNow(snapshot.context);
        if (this.selected !== null) {
            const step = moves.find((m) => m.from === this.selected && m.to === spot);
            if (step) {
                this.select(null);
                this.logic.send({ type: 'STEP', from: step.from, to: step.to });
                return;
            }
        }
        const from = moves.some((m) => m.from === spot) ? spot : null;
        this.select(from === this.selected ? null : from);
    }

    private select(spot: BoardSpot | null): void {
        this.selected = spot;
        const ctx = this.logic.snapshot?.context;
        const targets = ctx && spot !== null ? movesNow(ctx).filter((m) => m.from === spot).map((m) => m.to) : [];
        this.parts.board.commands.emit('setSelected', spot);
        this.parts.board.commands.emit('setTargets', targets);
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends TablaEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        const t = this.config.texts;
        let opening: Emitted<'opening'> | null = null;
        this.listen(this.parts.dice.output.on('landed'), () => {
            if (opening) this.onOpening(opening);
            opening = null;
        });
        on('started', (e) => {
            opening = null;
            this.hideBanner();
            this.parts.dice.commands.emit('hide');
            this.parts.board.commands.emit('setPosition', e.position);
        });
        on('opening', (e) => {
            this.hideBanner();
            opening = e;
            this.parts.dice.commands.emit('show', { values: [e.dice.w, e.dice.b], roll: true });
        });
        on('rolled', (e) => {
            opening = null;
            this.parts.dice.commands.emit('show', { values: diceToPlay(e.dice), roll: true });
            this.notify('rolled', e.side);
        });
        on('moved', (e) => {
            this.parts.board.commands.emit('move', { side: e.side, from: e.step.from, to: e.step.to, position: e.position });
            this.notify('moved', { side: e.side, hit: e.step.hit });
        });
        on('undone', (e) => this.parts.board.commands.emit('setPosition', e.position));
        on('noMove', (e) => this.flash({ title: t.noMove, subtitle: e.side === 'w' ? this.config.playerName : this.config.botName }));
        on('doubled', (e) => (e.by === 'w' ? this.flash({ title: t.youDouble.replace('{value}', String(e.value)) }) : this.showBanner({ title: t.botDoubles.replace('{value}', String(e.value)) })));
        on('taken', (e) => this.flash({ title: (e.by === 'b' ? t.botTakes : t.taken).replace('{value}', String(e.value)) }));
        on('gameOver', (e) => this.onGameOver(e.result));
        on('matchOver', (e) => this.onMatchOver(e.winner, e.score));
    }

    private onOpening({ dice, starts }: Emitted<'opening'>): void {
        const t = this.config.texts;
        const subtitle = t.opening.replace('{you}', String(dice.w)).replace('{bot}', String(dice.b));
        this.flash({ title: starts === null ? t.again : starts === 'w' ? t.youStart : t.botStarts, subtitle });
    }

    private onGameOver(result: GameResult): void {
        const t = this.config.texts;
        const win = result.winner === 'w';
        const how = result.dropped ? t.wins.dropped : result.kind === 3 ? t.wins.doubleMars : result.kind === 2 ? t.wins.mars : t.wins.normal;
        this.showBanner({ title: `${win ? t.youWin : t.botWins} · ${t.points.replace('{n}', String(result.points))}`, subtitle: how, tone: win ? 'success' : 'danger' });
        this.notify('gameOver', { win });
    }

    private onMatchOver(winner: Side, score: Record<Side, number>): void {
        const t = this.config.texts;
        const win = winner === 'w';
        this.showBanner({ title: win ? t.matchWon : t.matchLost, subtitle: `${score.w} : ${score.b}`, tone: win ? 'success' : 'danger' });
        this.notify('matchOver', { win });
    }

    private bindState(): void {
        const watch = <T>(pick: (s: Snapshot) => T, apply: (value: T) => void) => this.listen(this.logic.state$.pipe(map(pick), distinctUntilChanged()), apply);
        watch((s) => PHASES.find((p) => s.hasTag(p)) ?? null, (phase) => {
            if (phase) this.notify('phase', phase);
            this.showButtons(phase);
        });
        watch((s) => `${s.context.score.w}:${s.context.score.b}:${s.context.cube.value}`, () => this.showScore());
        watch((s) => `${s.context.position.off.w}:${s.context.position.off.b}:${s.context.turn}`, () => this.showNames());
        watch((s) => (s.hasTag('playerMove') ? movesNow(s.context).map((m) => String(m.from)).join() + '|' + turnComplete(s.context) : 'wait'), () => this.showMoves());
        watch((s) => (s.context.dice ? s.context.done.map((d) => d.die).join() + '/' + s.context.dice.join() : 'none'), () => this.showUsedDice());
        watch((s) => (s.hasTag('playerRoll') || s.hasTag('playerMove') ? 'w' : s.hasTag('botTurn') ? 'b' : null), (turn) => {
            this.parts.playerPortrait.commands.emit('setActive', turn === 'w');
            this.parts.botPortrait.commands.emit('setActive', turn === 'b');
        });
    }

    /** One group of buttons for the moment: roll / double, take / drop, undo + move, next game / rematch. */
    private showButtons(phase: TablaPhase | null): void {
        const p = this.parts;
        const ctx = this.logic.snapshot?.context;
        p.rollBar.visible = phase === 'playerRoll';
        if (ctx) p.rollBar.commands.emit('setEnabled', { id: 'DOUBLE', enabled: canDouble(ctx) });
        p.answerBar.visible = phase === 'playerAnswer';
        p.undoBar.visible = p.commitBar.visible = phase === 'playerMove';
        p.endBar.visible = phase === 'gameOver' || phase === 'matchOver';
        p.endBar.commands.emit('showOnly', phase === 'matchOver' ? ['NEW_MATCH'] : ['NEXT_GAME']);
        p.yourTurn.visible = phase === 'playerRoll' || phase === 'playerMove';
        if (phase !== 'playerMove') this.select(null);
        this.layout(this.size);
    }

    /** Checkers that can move get a soft ring; „ХОД“ is on when the roll is played. */
    private showMoves(): void {
        const snapshot = this.logic.snapshot;
        const moving = snapshot?.hasTag('playerMove') ?? false;
        const ctx = snapshot?.context;
        const sources = moving && ctx ? [...new Set(movesNow(ctx).map((m) => m.from))] : [];
        this.parts.board.commands.emit('setSources', sources);
        this.parts.commitBar.commands.emit('setEnabled', { id: 'COMMIT', enabled: Boolean(moving && ctx && turnComplete(ctx)) });
        this.parts.undoBar.commands.emit('setEnabled', { id: 'UNDO', enabled: Boolean(moving && ctx && ctx.done.length) });
    }

    /** Dice already played are dimmed. */
    private showUsedDice(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx?.dice) return;
        const left = [...ctx.done.map((d) => d.die)];
        const used = diceToPlay(ctx.dice).map((die) => {
            const i = left.indexOf(die);
            if (i === -1) return false;
            left.splice(i, 1);
            return true;
        });
        this.parts.dice.commands.emit('setUsed', used);
    }

    private showScore(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        this.parts.score.commands.emit('setText', `${ctx.score.w} : ${ctx.score.b}${ctx.cube.value > 1 ? ` · ×${ctx.cube.value}` : ''}`);
    }

    private showNames(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const off = (side: Side) => (ctx.position.off[side] ? ` · ${this.config.texts.off.replace('{n}', String(ctx.position.off[side]))}` : '');
        this.parts.playerName.commands.emit('setText', `${this.config.playerName}${off('w')}`);
        this.parts.botName.commands.emit('setText', `${this.config.botName}${off('b')}`);
    }

    // ---------------------------------------------------------------- banner and menu

    private flash(message: BannerMessage): void {
        this.showBanner(message);
        this.bannerTimer = timer(FLASH_MS).subscribe(() => this.hideBanner());
    }

    private showBanner(message: BannerMessage): void {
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
        if (this.dialog) return;
        const m = this.config.texts.menu;
        const dialog = this.factory.dialog({ title: m.title, message, buttons: [{ label: m.newGame, value: 'new' }, { label: m.rules, value: 'rules' }, { label: m.back, value: 'back' }] });
        this.dialog = dialog;
        this.host.scene.add(dialog);
        dialog.commands.emit('setScreen', this.size);
        dialog.output.on('close').subscribe((value) => {
            if (value === 'new') this.restart();
            if (value === 'rules') this.rulesNext = true;
        });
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
        p.board.commands.emit('setWidth', isWide(size) ? Math.min(738, Math.max(398, Math.floor(600 * width / height) - 440)) : 398);
        if (isWide(size)) return this.layoutWide(size);

        const scale = Math.min(width / FRAME.width, height / FRAME.height);
        const left = (width - FRAME.width * scale) / 2;
        const top = (height - FRAME.height * scale) / 2;
        const place = (part: { position: { set(x: number, y: number): void }; scale: { set(v: number): void } }, x: number, y: number) => {
            part.position.set(left + x * scale, top + y * scale);
            part.scale.set(scale);
        };
        const center = (part: { layoutWidth: number }) => (FRAME.width - part.layoutWidth) / 2;

        place(p.menu, 8, 8);
        place(p.settings, FRAME.width - 70, 8);
        if (!placeInTopRow(size, p.title, true)) place(p.title, FRAME.width / 2, 26);
        place(p.score, center(p.score), 40);
        place(p.botPortrait, 38, 102);
        place(p.botName, 76, 84);
        place(p.board, BOARD.x, BOARD.y);
        // the dice lie on the right half of the board, in the middle
        place(p.dice, BOARD.x + p.board.layoutWidth * 0.73, BOARD.y + p.board.layoutHeight / 2);
        place(p.banner, FRAME.width / 2, BOARD.y + p.board.layoutHeight * 0.36);
        place(p.playerPortrait, 38, 732);
        place(p.playerName, 76, 714);
        place(p.yourTurn, FRAME.width - 168, 714);
        place(p.rollBar, center(p.rollBar), 766);
        place(p.answerBar, center(p.answerBar), 766);
        place(p.undoBar, FRAME.width / 2 - 100, 768);
        place(p.commitBar, FRAME.width / 2 - 40, 772);
        place(p.endBar, center(p.endBar), 770);
    }

    /** Desktop: the board on the left, score, players and buttons in a column on the right. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { layoutWidth: bw, layoutHeight: bh } = p.board;
        const H = bh + 40;
        const { place, center } = fitFrame(size, { width: bw + 440, height: H });
        const by = 20;
        const x0 = bw + 60;
        const pc = x0 + 180;
        place(p.board, 20, by);
        place(p.dice, 20 + bw * 0.73, by + bh / 2);
        place(p.banner, 20 + bw / 2, by + bh * 0.36);
        place(p.menu, x0, 12);
        place(p.settings, x0 + 300, 12);
        if (!placeInTopRow(size, p.title, true)) place(p.title, pc, 30);
        center(p.score, pc, 70);
        place(p.botPortrait, x0 + 34, 160);
        place(p.botName, x0 + 72, 142);
        place(p.playerPortrait, x0 + 34, H - 160);
        place(p.playerName, x0 + 72, H - 178);
        place(p.yourTurn, x0 + 214, H - 178);
        center(p.rollBar, pc, H - 110);
        center(p.answerBar, pc, H - 110);
        place(p.undoBar, pc - 100, H - 108);
        place(p.commitBar, pc - 40, H - 104);
        center(p.endBar, pc, H - 106);
    }
}
