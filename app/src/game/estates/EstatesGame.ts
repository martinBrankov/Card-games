import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { fromSide } from '../base/sides';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { EstatesFactory, type EstatesComponents } from './EstatesFactory';
import type { EstatesLogic } from './EstatesLogic';
import { DEFAULT_ESTATES_CONFIG, type EstatesConfig } from './config';
import { mayBuild } from './moves';
import { ROUNDS, SPACES, houseCost, rentOf, worth, type Side } from './rules';
import type { EstatesContext, EstatesEmitted, EstatesPhase } from './types';

export interface EstatesCommands {
    restart: void;
}

export interface EstatesOutput {
    phase: EstatesPhase;
    rolled: void;
    money: { gained: boolean };
    over: { result: string };
}

type Emitted<T extends EstatesEmitted['type']> = Extract<EstatesEmitted, { type: T }>;

const die = () => 1 + Math.floor(Math.random() * 6);

/**
 * „Игра с имоти“ against Георги on a track of 24 spaces (`TrackBoard`, the dice in its middle). The status line
 * tells the last turn (the roll, a purchase, a rent, a card); a tap on a space shows it in the info line and,
 * on an own whole pair before the roll, offers „Построй“.
 */
export class EstatesGame extends PuzzleGame<EstatesConfig, EstatesCommands, EstatesOutput> {
    private readonly factory: EstatesFactory;
    private logic!: EstatesLogic;
    /** The colours as against the computer. */
    private look!: EstatesComponents['board']['settings']['assets'];
    private rolling = false;
    /** The space shown in the info line. */
    private shown: number | null = null;
    /** What happened in the last turn, in words. */
    private log: string[] = [];

    constructor(settings: Settings<EstatesConfig> | undefined, host: GameHost) {
        super('Estates', DEFAULT_ESTATES_CONFIG, settings, host);
        this.factory = new EstatesFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): EstatesComponents {
        return this.parts as EstatesComponents;
    }

    protected screen(): EstatesComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level, botDelay: this.config.botDelay });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private phase(): EstatesPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerRoll', 'playerBuy', 'botTurn', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    private name(space: number): string {
        return this.config.texts.spaces[space] ?? '';
    }

    private who(side: Side): string {
        return side === 'player' ? this.config.texts.youWho : this.config.texts.botWho;
    }

    protected override takeSide(side: number): void {
        const { owners, tokens, tokenImages } = this.look;
        this.p.board.configure({ assets: { owners: fromSide(owners, side), tokens: fromSide(tokens, side), tokenImages: fromSide(tokenImages, side) } });
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.look = p.board.settings.assets;
        this.listen(p.dice.output.on('landed'), () => {
            this.rolling = false;
            this.showState();
        });
        this.listen(p.board.output.on('tap'), (space) => {
            if (!this.rolling) this.show(space);
        });
        this.listen(p.actions.output.on('action'), (id) => {
            if (this.rolling) return;
            if (id === 'ROLL') this.logic.send({ type: 'ROLL', dice: [die(), die()] });
            if (id === 'BUY') this.logic.send({ type: 'BUY' });
            if (id === 'SKIP') this.logic.send({ type: 'SKIP' });
            if (id === 'BUILD' && this.shown !== null) this.logic.send({ type: 'BUILD', space: this.shown });
        });
        const on = <T extends EstatesEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        const say = (text: string) => this.log.push(text);
        on('started', () => {
            this.rolling = false;
            p.dice.commands.emit('show', { values: [5, 2] });
            this.hideBanner();
            this.log = [];
            this.shown = null;
        });
        on('rolled', (e) => {
            this.log = [t.rolled.replace('{who}', this.who(e.side)).replace('{a}', String(e.dice[0])).replace('{b}', String(e.dice[1])).replace('{name}', this.name(e.to))];
            this.rolling = true;
            p.actions.commands.emit('setEnabled', { id: 'ROLL', enabled: false });
            p.dice.commands.emit('show', { values: e.dice, roll: true });
            this.shown = e.to;
            this.notify('rolled');
        });
        on('passedStart', () => say(t.passed));
        on('offer', (e) => e.side === 'player' && (this.log = [t.offer.replace('{name}', this.name(e.space)).replace('{price}', String(e.price))]));
        on('bought', (e) => say(t.bought.replace('{price}', String(e.price))));
        on('paid', (e) => {
            say(e.why === 'rent' ? t.paidRent.replace('{amount}', String(e.amount)).replace('{to}', this.who(e.to as Side)) : t.paidTax.replace('{amount}', String(e.amount)));
            this.notify('money', { gained: e.side !== 'player' });
        });
        on('collected', (e) => {
            say(t.collected.replace('{amount}', String(e.amount)));
            this.notify('money', { gained: e.side === 'player' });
        });
        on('card', (e) => say(t.card.replace('{text}', t.cards[e.card] ?? '')));
        on('built', (e) => {
            if (e.side === 'bot') say(t.built.replace('{name}', this.name(e.space)).replace('{houses}', String(e.houses)));
        });
        on('sold', (e) => say(t.sold.replace('{name}', this.name(e.space))));
        on('over', (e) => {
            const ctx = this.logic.snapshot?.context;
            const worths = ctx ? { you: worth(ctx.money.player, 'player', ctx.owners, ctx.houses), bot: worth(ctx.money.bot, 'bot', ctx.owners, ctx.houses) } : { you: 0, bot: 0 };
            const title = e.result === 'draw' ? t.draw : e.reason === 'bankrupt' ? (e.result === 'won' ? t.wonBankrupt : t.lostBankrupt) : e.result === 'won' ? t.wonRounds : t.lostRounds;
            this.showBanner({ title, subtitle: t.finalWorth.replace('{you}', String(worths.you)).replace('{bot}', String(worths.bot)), tone: e.result === 'won' ? 'success' : e.result === 'lost' ? 'danger' : 'info' });
            this.notify('over', { result: e.result });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** A space into the info line (and the board's highlight). */
    private show(space: number): void {
        this.shown = space;
        this.showState();
    }

    private infoOf(ctx: EstatesContext, space: number): string {
        const t = this.config.texts;
        const s = SPACES[space];
        if (s.kind !== 'town') return this.name(space);
        const owner = ctx.owners[space];
        const houses = ctx.houses[space] ? ` · ${ctx.houses[space]} ${t.houses}` : '';
        return t.info
            .replace('{name}', this.name(space))
            .replace('{price}', String(s.price ?? 0))
            .replace('{rent}', String(owner ? rentOf(space, ctx.owners, ctx.houses) : Math.round((s.price ?? 0) / 10)))
            .replace('{owner}', owner ? this.who(owner) : t.free) + houses;
    }

    private showState(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || this.rolling) return;
        const t = this.config.texts;
        const p = this.p;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        this.showTurn(phase);
        this.showReplay(phase === 'over');
        p.board.commands.emit('setOwners', ctx.owners.map((o) => (o === 'player' ? 1 : o === 'bot' ? 2 : 0)));
        p.board.commands.emit('setHouses', ctx.houses);
        p.board.commands.emit('setTokens', [ctx.at.player, ctx.at.bot]);
        p.board.commands.emit('setHighlight', this.shown);
        p.you.commands.emit('setScore', String(ctx.money.player));
        p.bot.commands.emit('setScore', String(ctx.money.bot));
        p.round.commands.emit('setText', `${t.round} ${Math.min(ctx.round, ROUNDS)}/${ROUNDS}`);
        p.info.commands.emit('setText', this.shown !== null ? this.infoOf(ctx, this.shown) : '');
        const status = phase === 'playerRoll' && !this.log.length ? t.yourTurn : this.log.join(' · ');
        p.status.commands.emit('setText', status);
        const canBuild = phase === 'playerRoll' && this.shown !== null && mayBuild(ctx, 'player', this.shown);
        const shown = phase === 'playerRoll' ? (canBuild ? ['BUILD', 'ROLL'] : ['ROLL']) : phase === 'playerBuy' ? ['BUY', 'SKIP'] : [];
        p.actions.commands.emit('setEnabled', { id: 'ROLL', enabled: true });
        p.actions.commands.emit('showOnly', shown);
        if (canBuild && this.shown !== null) p.actions.commands.emit('setLabel', { id: 'BUILD', label: `${t.build} ${houseCost(this.shown)}` });
        if (phase === 'playerBuy') p.actions.commands.emit('setLabel', { id: 'BUY', label: `${t.buy} ${SPACES[ctx.at.player].price ?? 0}` });
    }
}
