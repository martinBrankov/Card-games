import type { CardData, Modal, Settings } from '../../components';
import { cardCode, deckCards, shuffle } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank } from '../casino-kit/bank';
import { VideoPokerFactory, type VideoPokerComponents } from './VideoPokerFactory';
import type { VideoPokerLogic } from './VideoPokerLogic';
import { DEFAULT_VIDEO_POKER_CONFIG, type VideoPokerConfig } from './config';
import { PAYS, suggestHold, type HandKind } from './rules';
import type { VideoPokerEmitted, VideoPokerPhase } from './types';

export interface VideoPokerCommands {
    restart: void;
}

export interface VideoPokerOutput {
    phase: VideoPokerPhase;
    dealt: void;
    drawn: { win: number };
    denied: void;
    broke: void;
}

type Emitted<T extends VideoPokerEmitted['type']> = Extract<VideoPokerEmitted, { type: T }>;

const BANK_KEY = 'video-poker.bank';
/** A win of this many bets is big (a banner). */
const BIG = 25;
const SUIT_MARK: Record<string, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const cardName = (c: CardData) => `${c.rank}${SUIT_MARK[c.suit]}`;

/**
 * „Видео покер“ („Вале или по-добре“): bet, five cards, tap the ones to hold, draw once; the pay table pays the
 * final hand. A hint names the cards a simple strategy would hold. The bank is kept on the device.
 */
export class VideoPokerGame extends PuzzleGame<VideoPokerConfig, VideoPokerCommands, VideoPokerOutput> {
    private readonly factory: VideoPokerFactory;
    private logic!: VideoPokerLogic;
    /** The held cards (indexes in the hand). */
    private held: number[] = [];
    /** The row of the pay table to mark (the last result). */
    private marked: HandKind | null = null;

    constructor(settings: Settings<VideoPokerConfig> | undefined, host: GameHost) {
        super('VideoPoker', DEFAULT_VIDEO_POKER_CONFIG, settings, host);
        this.factory = new VideoPokerFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): VideoPokerComponents {
        return this.parts as VideoPokerComponents;
    }

    protected screen(): VideoPokerComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ balance: loadBank(this.host.storage, BANK_KEY) });
        this.p.result.commands.emit('setText', this.config.texts.start);
        this.showState();
    }

    protected newGame(): void {
        // one level: the menu's „Нова игра“ just clears the table
        this.marked = null;
        this.p.hand.commands.emit('setCards', []);
        this.p.result.commands.emit('setText', this.config.texts.start);
        this.showState();
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.bets.output.on('action'), (id) => {
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.deals.output.on('action'), (id) => {
            if (id === 'REFILL') return this.logic.send({ type: 'REFILL' });
            if (this.logic.snapshot?.hasTag('holding')) this.logic.send({ type: 'DRAW', held: this.held });
            else this.logic.send({ type: 'DEAL', deck: shuffle(deckCards('full')) });
        });
        this.listen(p.hand.output.on('select'), (cards) => {
            const hand = this.logic.snapshot?.context.hand ?? [];
            const codes = new Set(cards.map(cardCode));
            this.held = hand.flatMap((c, i) => (codes.has(cardCode(c)) ? [i] : []));
        });
        const on = <T extends VideoPokerEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('dealt', (e) => {
            this.showWager(this.logic.snapshot?.context.bet ?? 0);
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.held = [];
            this.marked = null;
            this.hideBanner();
            p.hand.commands.emit('setSelectMode', 'multi');
            p.hand.commands.emit('sync', { cards: e.hand, from: p.paytable.getGlobalPosition(), to: p.paytable.getGlobalPosition() });
            const hold = suggestHold(e.hand);
            p.result.commands.emit('setText', hold.length ? t.holdHint.replace('{cards}', hold.map((i) => cardName(e.hand[i])).join(' ')) : t.holdNothing);
            this.notify('dealt');
        });
        on('drawn', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.held = [];
            p.hand.commands.emit('setSelectMode', 'none');
            p.hand.commands.emit('sync', { cards: e.hand, from: p.paytable.getGlobalPosition(), to: p.paytable.getGlobalPosition() });
            this.marked = e.win > 0 ? e.kind : null;
            p.result.commands.emit('setText', e.win > 0 ? t.won.replace('{kind}', t.kinds[e.kind]).replace('{win}', chips(e.win)) : t.lost);
            const bet = this.logic.snapshot?.context.bet ?? 1;
            if (e.win >= bet * BIG) this.showBanner({ title: t.bigWin, subtitle: `${t.kinds[e.kind]} · +${chips(e.win)}`, tone: 'success' });
            this.notify('drawn', { win: e.win });
        });
        on('denied', () => {
            p.result.commands.emit('setText', t.denied);
            this.notify('denied');
        });
        on('broke', () => {
            this.showBanner({ title: t.broke, subtitle: t.brokeDetails, tone: 'warning' });
            this.notify('broke');
        });
        on('refilled', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** The plates, the pay table (for the bet, the last win marked) and the buttons for the phase. */
    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const p = this.p;
        const t = this.config.texts;
        const phase: VideoPokerPhase = s.hasTag('holding') ? 'holding' : s.hasTag('broke') ? 'broke' : 'betting';
        this.notify('phase', phase);
        p.bank.commands.emit('setBank', ctx.balance);
        p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        p.win.commands.emit('setText', `${t.win} ${chips(ctx.lastWin ?? 0)}`);
        const rows = PAYS.map((row) => `${row.kind === this.marked ? '▶︎ ' : ''}${t.kinds[row.kind]} – ${chips(row.pay * ctx.bet)}`);
        p.paytable.commands.emit('setText', rows.join('\n'));
        p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${chips(ctx.bet)}` });
        for (const id of ['BET_DOWN', 'BET_UP']) p.bets.commands.emit('setEnabled', { id, enabled: phase !== 'holding' });
        p.deals.commands.emit('showOnly', phase === 'broke' ? ['REFILL'] : ['DEAL']);
        p.deals.commands.emit('setLabel', { id: 'DEAL', label: phase === 'holding' ? t.draw : t.deal });
        p.hand.commands.emit('setDisabled', phase !== 'holding');
    }
}
