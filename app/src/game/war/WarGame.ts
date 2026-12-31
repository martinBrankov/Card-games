import { distinctUntilChanged, map } from 'rxjs';
import type { CardData, Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { WIDE_FRAME, fitFrame, isWide, type FramePlacer } from '../base/FrameLayout';
import { ACTION_IDS, WarFactory, type ActionId, type WarComponents } from './WarFactory';
import type { WarLogic } from './WarLogic';
import { DEFAULT_WAR_CONFIG, type WarConfig } from './config';
import type { Side } from './rules';
import type { Counts, WarEmitted, WarPhase } from './types';

export interface WarCommands {
    /** Start over with two fresh decks. */
    restart: void;
}

export interface WarOutput {
    dealt: void;
    /** Cards were turned (a normal turn or a war reveal). */
    revealed: { kind: 'turn' | 'war' };
    /** Equal ranks: a war starts. */
    tie: { stake: number };
    /** A stake went to a deck. */
    collected: { winner: Side; cards: number };
    gameOver: { winner: Side | null };
}

type Snapshot = NonNullable<WarLogic['snapshot']>;

/** The table is laid out on this design frame, scaled to fit the scene. */
const FRAME = { width: 400, height: 680 };

/** A face-down pile only shows a thickness (the count is in the plate), so its cards are placeholders. */
const backs = (count: number): CardData[] => Array.from({ length: count }, () => ({ rank: 'A', suit: 'S' }));

/**
 * War against Георги, offline.
 * The factory builds the components and the logic; this class only connects them:
 * - the main button → `FLIP` / `WAR` / `NEW_GAME`
 * - logic announcements (dealt, revealed, tie, collected, ended) → component commands
 */
export class WarGame extends Game<WarConfig, WarCommands, WarOutput> {
    private readonly factory: WarFactory;
    private parts!: WarComponents;
    private logic!: WarLogic;

    constructor(settings: Settings<WarConfig> | undefined, host: GameHost) {
        super('War', DEFAULT_WAR_CONFIG, settings, host);
        this.factory = new WarFactory(host, this.config);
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
        this.listen(this.parts.actions.output.on('action'), (id) => this.onAction(id as ActionId));
        this.listen(this.parts.youDeck.output.on('tap'), () => {
            if (this.logic.can({ type: 'FLIP' })) this.onAction('FLIP');
            else if (this.logic.can({ type: 'WAR' })) this.onAction('WAR');
        });
        this.bindAnnouncements();
        this.listen(this.logic.state$.pipe(map((s) => this.viewKey(s)), distinctUntilChanged()), () => this.refresh());
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        this.cancelPending();
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    /** Removes the cards from the table (the logic's own timers stop with `logic.start` / `destroy`). */
    private cancelPending(): void {
        this.parts?.table.commands.emit('clear');
    }

    private restart(): void {
        if (!this.isRunning) return;
        this.cancelPending();
        this.parts.banner.commands.emit('hide');
        this.run();
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.georgiPlate, p.georgiDeck, p.georgiName, p.youName, p.banner, p.score, p.stake, p.youDeck, p.youPlate, p.table, p.hint, p.actions];
    }

    // ---------------------------------------------------------------- player → logic

    private onAction(id: ActionId): void {
        if (!ACTION_IDS.includes(id)) return;
        this.logic.send({ type: id === 'FLIP' ? 'FLIP' : id === 'WAR' ? 'WAR' : 'NEW_GAME' });
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        const logic = this.logic;
        this.listen(logic.on$('dealt'), (e) => this.onDealt(e));
        this.listen(logic.on$('placed'), (e) => this.onPlaced(e));
        this.listen(logic.on$('revealed'), (e) => this.onRevealed(e));
        this.listen(logic.on$('tie'), (e) => this.onTie(e));
        this.listen(logic.on$('collected'), (e) => this.onCollected(e));
        this.listen(logic.on$('ended'), (e) => this.onEnded(e));
    }

    /** The page opened in the middle of a game: the table as it is. */
    private onResumed({ decks, table, stake, score, comparisons }: Snapshot['context']): void {
        const p = this.parts;
        p.table.commands.emit('clear');
        for (const side of ['you', 'georgi'] as const) {
            const card = table[side];
            if (card) p.table.commands.emit('place', { slot: side, card, stack: true });
        }
        this.showCounts({ you: decks.you.length, georgi: decks.georgi.length });
        this.showScore(score, comparisons);
        p.stake.commands.emit('setText', this.config.texts.stake(stake.length));
    }

    private showCounts(counts: Counts): void {
        const p = this.parts;
        const text = this.config.texts.deckCount;
        p.youPlate.commands.emit('setScore', text(counts.you));
        p.georgiPlate.commands.emit('setScore', text(counts.georgi));
        p.youDeck.commands.emit('setCards', backs(counts.you));
        p.georgiDeck.commands.emit('setCards', backs(counts.georgi));
    }

    private showScore(score: Counts, comparisons: number): void {
        this.parts.score.commands.emit('setText', this.config.texts.score(score.you, score.georgi, comparisons));
    }

    private onDealt({ counts }: Extract<WarEmitted, { type: 'dealt' }>): void {
        const p = this.parts;
        p.table.commands.emit('clear');
        p.banner.commands.emit('hide');
        this.showCounts(counts);
        this.showScore({ you: 0, georgi: 0 }, 0);
        p.stake.commands.emit('setText', this.config.texts.stake(0));
        this.notify('dealt');
    }

    private onPlaced({ side, card, faceDown, stake, counts }: Extract<WarEmitted, { type: 'placed' }>): void {
        const p = this.parts;
        p.banner.commands.emit('hide');
        const deck = side === 'you' ? p.youDeck : p.georgiDeck;
        p.table.commands.emit('highlight', null);
        p.table.commands.emit('place', { slot: side, card, from: deck.getGlobalPosition(), stack: true, faceDown, flip: !faceDown });
        this.showCounts(counts);
        p.stake.commands.emit('setText', this.config.texts.stake(stake));
    }

    private onRevealed({ kind, comparisons }: Extract<WarEmitted, { type: 'revealed' }>): void {
        const score = this.logic.snapshot?.context.score ?? { you: 0, georgi: 0 };
        this.showScore(score, comparisons);
        this.notify('revealed', { kind });
    }

    private onTie({ stake, rank }: Extract<WarEmitted, { type: 'tie' }>): void {
        const { texts } = this.config;
        this.parts.banner.commands.emit('show', { result: false, title: texts.war.title, subtitle: texts.war.same(texts.ranks[rank] ?? rank), tone: 'warning' });
        this.parts.stake.commands.emit('setText', texts.stake(stake));
        this.notify('tie', { stake });
    }

    private onCollected({ winner, won, counts, score, comparisons }: Extract<WarEmitted, { type: 'collected' }>): void {
        const { texts } = this.config;
        const p = this.parts;
        const mine = winner === 'you';
        const war = won > 2;
        const message = war ? (mine ? texts.result.warWon(won) : texts.result.warLost(won)) : mine ? texts.result.won(won) : texts.result.lost(won);
        p.table.commands.emit('highlight', winner);
        p.table.commands.emit('collect', { to: (mine ? p.youDeck : p.georgiDeck).getGlobalPosition(), pause: 180 });
        p.banner.commands.emit('show', { title: message, tone: mine ? 'success' : 'danger' });
        p.stake.commands.emit('setText', this.config.texts.stake(0));
        this.showCounts(counts);
        this.showScore(score, comparisons);
        this.notify('collected', { winner, cards: won });
    }

    private onEnded({ result, counts, stake }: Extract<WarEmitted, { type: 'ended' }>): void {
        const { texts } = this.config;
        const w = result.winner;
        this.showCounts(counts);
        this.parts.stake.commands.emit('setText', texts.stake(stake));
        this.parts.banner.commands.emit('show', {
            title: w === null ? texts.end.draw : w === 'you' ? texts.end.win : texts.end.lose,
            subtitle: texts.end.reasons[result.reason](w),
            tone: w === 'you' ? 'success' : w === null ? 'warning' : 'danger',
        });
        this.notify('gameOver', { winner: w });
    }

    // ---------------------------------------------------------------- logic state → components

    private phaseOf(snapshot: Snapshot): WarPhase {
        if (snapshot.hasTag('ready')) return 'ready';
        if (snapshot.hasTag('tie')) return 'tie';
        if (snapshot.hasTag('over')) return 'over';
        return 'busy';
    }

    private viewKey(snapshot: Snapshot): string {
        return [this.phaseOf(snapshot), snapshot.context.comparisons, snapshot.context.stake.length, snapshot.context.downLeft].join('|');
    }

    /** The one main button is always at the same place: it changes its label (turn / war / new game) or hides while cards move. */
    private refresh(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const phase = this.phaseOf(snapshot);
        const { actions, hint } = this.parts;
        const { texts } = this.config;
        const shown: ActionId[] = phase === 'ready' ? ['FLIP'] : phase === 'tie' ? ['WAR'] : phase === 'over' ? ['NEW_GAME'] : [];
        const { downLeft, rules, stake, winner } = snapshot.context;
        let line = '';
        if (phase === 'ready') line = texts.hints.turn;
        if (phase === 'tie') {
            const remaining = downLeft ?? 0;
            line = remaining ? texts.hints.war(rules.warDown - remaining + 1, rules.warDown) : texts.hints.reveal;
            actions.commands.emit('setLabel', { id: 'WAR', label: remaining ? texts.actions.war : texts.actions.flip });
        }
        if (phase === 'busy' && stake.length % 2 && winner === 'georgi') line = texts.hints.busy;
        actions.commands.emit('showOnly', shown);
        hint.commands.emit('setText', line);
    }

    // ---------------------------------------------------------------- layout

    /** The backdrop fills the scene; everything else sits on a design frame scaled to fit. */
    protected layout(size: SceneSize): void {
        this.parts.backdrop.commands.emit('setSize', { width: size.width, height: size.height });
        if (isWide(size)) return this.arrange(fitFrame(size, WIDE_FRAME), WIDE);
        this.arrange(fitFrame(size, FRAME), TALL);
    }

    private arrange({ place, center }: FramePlacer, at: Spots): void {
        const p = this.parts;
        center(p.georgiPlate, at.georgiX + at.plateX, at.georgiPlateY);
        place(p.georgiDeck, at.georgiX, at.georgiDeckY);
        place(p.youDeck, at.youX, at.youDeckY);
        center(p.youPlate, at.youX + at.plateX, at.youPlateY);
        center(p.georgiName, at.centerX - 62, at.namesY);
        center(p.youName, at.centerX + 62, at.namesY);
        place(p.table, at.centerX, at.tableY);
        place(p.banner, at.centerX, at.bannerY);
        center(p.score, at.centerX, at.scoreY);
        center(p.stake, at.centerX, at.stakeY);
        center(p.hint, at.centerX, at.hintY);
        center(p.actions, at.centerX, at.actionsY);
    }
}

interface Spots {
    centerX: number;
    georgiX: number;
    youX: number;
    /** The portraits' row from the middle of the deck. */
    plateX: number;
    georgiPlateY: number;
    georgiDeckY: number;
    youDeckY: number;
    youPlateY: number;
    namesY: number;
    tableY: number;
    bannerY: number;
    scoreY: number;
    stakeY: number;
    hintY: number;
    actionsY: number;
}

/** Phone: Георги and his deck on top, the two cards in the middle, you and your deck below, the button at the bottom. */
const TALL: Spots = { centerX: 200, georgiX: 200, youX: 200, plateX: -118, georgiPlateY: 73, georgiDeckY: 106, youDeckY: 517, youPlateY: 484, namesY: 152, tableY: 253, bannerY: 367, scoreY: 409, stakeY: 439, hintY: 656, actionsY: 606 };

/** Desktop: the decks at the two sides, the cards, the result and the button in the centre. */
const WIDE: Spots = { centerX: 600, georgiX: 260, youX: 940, plateX: 0, georgiPlateY: 212, georgiDeckY: 340, youDeckY: 340, youPlateY: 212, namesY: 166, tableY: 270, bannerY: 390, scoreY: 450, stakeY: 480, hintY: 590, actionsY: 520 };
