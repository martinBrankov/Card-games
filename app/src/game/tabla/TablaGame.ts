import { distinctUntilChanged, map, timer, type Subscription } from 'rxjs';
import { fadeShown, type BannerMessage, type BoardSpot, type Modal, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { fromSide } from '../base/sides';
import { fitBoardColumn, fitFrame, isWide, placeInTopRow } from '../base/FrameLayout';
import { TablaFactory, type TablaComponents } from './TablaFactory';
import type { TablaLogic } from './TablaLogic';
import { DEFAULT_TABLA_CONFIG, type TablaConfig } from './config';
import { canDouble, movesNow, reachFrom, turnComplete, type Reach } from './moves';
import { variantOf, count, diceToPlay, type Side, type Step } from './rules';
import type { GameResult, TablaEmitted, TablaPhase } from './types';

export interface TablaCommands {
    /** Start a new match. */
    restart: void;
}

export interface TablaOutput {
    phase: TablaPhase;
    rolled: Side;
    moved: { side: Side; hit: boolean };
    /** A red place was tapped: the picked checker may not go there. */
    blocked: void;
    gameOver: { win: boolean };
    matchOver: { win: boolean };
}

type Snapshot = NonNullable<TablaLogic['snapshot']>;
type Emitted<T extends TablaEmitted['type']> = Extract<TablaEmitted, { type: T }>;

const PHASES: TablaPhase[] = ['opening', 'playerRoll', 'playerMove', 'playerAnswer', 'botTurn', 'gameOver', 'matchOver'];
/** The screen is laid out on this frame (the GPT design), scaled to fit. */
const FRAME = { width: 400, height: 830 };
const FLASH_MS = 1600;
/** Between the steps of one checker moved with several dice: the slide of the board takes 260 ms. */
const CHAIN_MS = 320;

/**
 * Tabla (backgammon) against the bot Георги, in the GPT tabla design.
 * Roll with „ХВЪРЛИ“, tap a checker: where it goes with each die and with the dice together lights up gold (with
 * the dice beside it), where a die points but it may not go shows red. Tap a gold place to move there (with several
 * dice the checker moves step by step); „↶“ undoes, „ХОД“ ends the turn.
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
    /** The places the picked checker reaches (open) or is shown but may not go to. */
    private reach: Reach[] = [];
    /** A checker is moving with several dice: the next step waits for the board (`afterDelay`), taps too. */
    private stepping = false;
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

    protected override takeSide(side: number): void {
        const [w, b] = fromSide(this.factory.checkers, side);
        this.parts.board.configure({ assets: { checkers: { w, b } } });
    }

    protected run(): void {
        this.logic.start({ rules: { ...this.config.rules, variant: this.config.rules.variant ?? variantOf(this.host.page.param('variant')) } });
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
        if (!this.isRunning) return;
        this.stopStepping();
        this.run();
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
        this.useMenu(p.menu, () => this.openMenu());
        // the settings button is a second shortcut to the same menu: the page's button replaces both
        if (this.host.pageMenu) p.settings.visible = false;
    }

    private onAction(id: string): void {
        this.stopStepping();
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

    /**
     * Tap a checker you can move (where it goes lights up), then a gold place; tap it again to drop it. A red place
     * cannot be played. A place reached with several dice moves the checker step by step.
     */
    private onSpot(spot: BoardSpot): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot?.hasTag('playerMove') || this.stepping) return;
        if (this.selected !== null) {
            const place = this.reach.find((r) => r.to === spot);
            if (place?.open) return this.play(place.steps);
            if (place) return this.notify('blocked');
        }
        // any own checker can be picked: one that may not move shows where its dice point, in red
        const ctx = snapshot.context;
        const own = spot === 'bar' ? ctx.position.bar[ctx.turn] > 0 : spot !== 'off' && count(ctx.position, spot, ctx.turn) > 0;
        const from = own ? spot : null;
        this.select(from === this.selected ? null : from);
    }

    /** One checker along `steps`: the first at once, the next ones when the board has slid it. */
    private play(steps: Step[]): void {
        this.select(null);
        const [first, ...rest] = steps;
        this.logic.send({ type: 'STEP', from: first.from, to: first.to });
        if (!rest.length) return;
        this.stepping = true;
        this.afterDelay(CHAIN_MS, () => {
            this.stepping = false;
            if (this.logic.snapshot?.hasTag('playerMove')) this.play(rest);
        });
    }

    /** „↶“, another button or a new match: the steps not played yet are off (they would move another checker). */
    private stopStepping(): void {
        this.cancelDelays();
        this.stepping = false;
    }

    private select(spot: BoardSpot | null): void {
        this.selected = spot;
        const ctx = this.logic.snapshot?.context;
        this.reach = ctx && spot !== null && spot !== 'off' ? reachFrom(ctx, spot) : [];
        const label = (dice: number[]) => (dice.length > 2 && dice.every((d) => d === dice[0]) ? `${dice.length}×${dice[0]}` : dice.join('+'));
        this.parts.board.commands.emit('setSelected', spot);
        this.parts.board.commands.emit('setReach', this.reach.map((r) => ({ spot: r.to, label: label(r.dice), open: r.open })));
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
        // the page opened in the middle of a game
        this.listen(this.logic.resumed$, (ctx) => {
            this.parts.board.commands.emit('setPosition', ctx.position);
            if (ctx.dice) this.parts.dice.commands.emit('show', { values: diceToPlay(ctx.dice) });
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
        fadeShown(p.rollBar, phase === 'playerRoll');
        if (ctx) p.rollBar.commands.emit('setEnabled', { id: 'DOUBLE', enabled: canDouble(ctx) });
        fadeShown(p.answerBar, phase === 'playerAnswer');
        fadeShown(p.undoBar, phase === 'playerMove');
        fadeShown(p.commitBar, phase === 'playerMove');
        fadeShown(p.endBar, phase === 'gameOver' || phase === 'matchOver');
        p.endBar.commands.emit('showOnly', phase === 'matchOver' ? ['NEW_MATCH'] : ['NEXT_GAME']);
        fadeShown(p.yourTurn, phase === 'playerRoll' || phase === 'playerMove');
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
        // Widen the points on short displays so the board can still fill the column.
        const available = height * 400 / Math.max(1, width) - 208 - (size.topInset ? 0 : 62);
        const portraitWidth = Math.min(560, Math.max(398, Math.ceil(p.board.layoutHeight * 396 / Math.max(1, available))));
        p.board.commands.emit('setWidth', isWide(size) ? Math.min(738, Math.max(398, Math.floor(600 * width / height) - 440)) : portraitWidth);
        if (isWide(size)) return this.layoutWide(size);

        const { place, center, inset, bottom, first, middle, boardHeight } = fitBoardColumn(size, p.board, 70, 138);
        place(p.menu, 8, 8);
        place(p.settings, 330, 8);
        if (!placeInTopRow(size, p.title, true)) place(p.title, 200, 26);
        place(p.score, 256, inset + 17);
        place(p.botPortrait, 38, inset + 35);
        place(p.botName, 76, inset + 17);
        place(p.dice, 200 + boardHeight * p.board.layoutWidth / p.board.layoutHeight * 0.23, middle);
        place(p.banner, 200, first + boardHeight * 0.36);
        place(p.playerPortrait, 38, bottom + 35);
        place(p.playerName, 76, bottom + 17);
        place(p.yourTurn, 232, bottom + 17);
        center(p.rollBar, bottom + 72);
        center(p.answerBar, bottom + 72);
        place(p.undoBar, 100, bottom + 73);
        place(p.commitBar, 160, bottom + 76);
        center(p.endBar, bottom + 76);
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
