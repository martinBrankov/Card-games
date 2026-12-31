import type { GridLetter, Modal, RackLetter, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { WordBoardFactory, type WordBoardComponents } from './WordBoardFactory';
import type { WordBoardLogic } from './WordBoardLogic';
import { DEFAULT_WORD_BOARD_CONFIG, type WordBoardConfig } from './config';
import { RACK, valueOf, type Placement } from './rules';
import type { WordBoardEmitted, WordBoardPhase } from './types';

export interface WordBoardCommands {
    restart: void;
}

export interface WordBoardOutput {
    phase: WordBoardPhase;
    placed: void;
    played: { side: string };
    denied: void;
    over: { result: string };
}

type Emitted<T extends WordBoardEmitted['type']> = Extract<WordBoardEmitted, { type: T }>;

/**
 * „Думи на дъска“ against Георги: the player lays rack letters on the board (a tap on a rack tile, then on a
 * square; a tap on a laid tile takes it back) and plays them; an unknown word asks whether to accept it.
 * The tiles laid this turn live here (`pending`) until the logic takes the move.
 */
export class WordBoardGame extends PuzzleGame<WordBoardConfig, WordBoardCommands, WordBoardOutput> {
    private readonly factory: WordBoardFactory;
    private logic!: WordBoardLogic;
    /** Board square → rack slot of a tile laid this turn. */
    private pending = new Map<number, number>();
    private selected: number | null = null;
    /** Rack slot → index in the logic's rack (the player may shuffle the slots). */
    private order: number[] = [];
    private rackKey = '';
    private message = '';

    constructor(settings: Settings<WordBoardConfig> | undefined, host: GameHost) {
        super('WordBoard', DEFAULT_WORD_BOARD_CONFIG, settings, host);
        this.factory = new WordBoardFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): WordBoardComponents {
        return this.parts as WordBoardComponents;
    }

    protected screen(): WordBoardComponents {
        const parts = this.factory.createComponents();
        if (this.spectating) parts.rack.visible = false;
        return parts;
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

    private phase(): WordBoardPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerTurn', 'botTurn', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    private get rack(): string[] {
        return this.logic.snapshot?.context.racks.player ?? [];
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.rack.output.on('tap'), (slot) => this.tapRack(slot));
        this.listen(p.board.output.on('tap'), (cell) => this.tapBoard(cell));
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'PLAY') this.submit(false);
            if (id === 'RECALL') this.recall();
            if (id === 'SHUFFLE') this.shuffle();
        });
        this.listen(p.tools.output.on('action'), (id) => {
            this.recall();
            if (id === 'EXCHANGE') this.logic.send({ type: 'EXCHANGE' });
            if (id === 'PASS') this.logic.send({ type: 'PASS' });
        });
        const on = <T extends WordBoardEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        const words = (list: { word: string }[]) => list.map((w) => w.word).join(', ');
        on('started', () => {
            this.hideBanner();
            this.message = '';
            this.recall();
        });
        on('played', (e) => {
            if (e.side === 'player') this.pending.clear();
            this.message = (e.side === 'player' ? t.youPlayed : t.botPlayed).replace('{words}', words(e.words)).replace('{score}', String(e.score)) + (e.bingo ? t.bingo : '');
            this.notify('played', { side: e.side });
        });
        on('exchanged', (e) => e.side === 'bot' && (this.message = t.botExchanged));
        on('passed', (e) => e.side === 'bot' && (this.message = t.botPassed));
        on('denied', (e) => {
            this.notify('denied');
            if (e.fault === 'unknown' && !this.onlineTable) return this.askUnknown(e.unknown);
            this.message = t.faults[e.fault] ?? '';
            this.showState();
        });
        on('over', (e) => {
            const title = e.result === 'won' ? t.won : e.result === 'lost' ? t.lost : t.draw;
            this.showBanner({ title, subtitle: t.final.replace('{you}', String(e.scores.player)).replace('{bot}', String(e.scores.bot)), tone: e.result === 'won' ? 'success' : e.result === 'lost' ? 'danger' : 'info' });
            this.notify('over', { result: e.result });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private tapRack(slot: number): void {
        if (this.phase() !== 'playerTurn') return;
        const index = this.order[slot];
        if (index === undefined || [...this.pending.values()].includes(slot)) return;
        this.selected = this.selected === slot ? null : slot;
        this.showState();
    }

    private tapBoard(cell: number): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || this.phase() !== 'playerTurn') return;
        if (this.pending.has(cell)) {
            this.pending.delete(cell);
        } else if (this.selected !== null && !ctx.board[cell]) {
            this.pending.set(cell, this.selected);
            this.selected = null;
            this.message = '';
            this.notify('placed');
        }
        this.showState();
    }

    private placements(): Placement[] {
        const rack = this.rack;
        return [...this.pending.entries()].map(([cell, slot]) => ({ cell, letter: rack[this.order[slot]] }));
    }

    private submit(force: boolean): void {
        if (this.phase() !== 'playerTurn') return;
        this.logic.send({ type: 'PLAY', placements: this.placements(), force });
    }

    private askUnknown(words: string[]): void {
        const t = this.config.texts;
        const dialog = this.makeDialog({
            title: t.unknownTitle,
            message: t.unknownMessage.replace('{words}', words.join(', ')),
            buttons: [
                { label: t.accept, value: 'yes', gold: true },
                { label: t.reject, value: 'no' },
            ],
        });
        this.openDialog(dialog, (value) => {
            if (value === 'yes') this.submit(true);
            else this.recall();
        });
    }

    private recall(): void {
        this.pending.clear();
        this.selected = null;
        this.showState();
    }

    private shuffle(): void {
        if (this.pending.size) this.recall();
        for (let i = this.order.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
        }
        this.selected = null;
        this.showState();
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        this.showTurn(phase);
        this.showReplay(phase === 'over');
        // a new rack (after a move or an exchange): the slots in its own order
        const key = ctx.racks.player.join('');
        if (key !== this.rackKey) {
            this.rackKey = key;
            this.order = ctx.racks.player.map((_, i) => i);
            this.pending.clear();
            this.selected = null;
        }
        const tiles: (GridLetter | null)[] = ctx.board.map((l) => (l ? { letter: l, value: valueOf(l) } : null));
        for (const [cell, slot] of this.pending) {
            const letter = ctx.racks.player[this.order[slot]];
            if (letter) tiles[cell] = { letter, value: valueOf(letter), pending: true };
        }
        p.board.commands.emit('setTiles', tiles);
        p.board.commands.emit('setLast', ctx.last);
        p.board.commands.emit('setInteractive', phase === 'playerTurn');
        const used = new Set(this.pending.values());
        const rack: (RackLetter | null)[] = Array.from({ length: RACK }, (_, slot) => {
            const letter = ctx.racks.player[this.order[slot]];
            return letter && !used.has(slot) ? { letter, value: valueOf(letter) } : null;
        });
        p.rack.commands.emit('setTiles', rack);
        p.rack.commands.emit('setSelected', this.selected);
        p.rack.commands.emit('setInteractive', phase === 'playerTurn');
        p.you.commands.emit('setScore', String(ctx.scores.player));
        p.bot.commands.emit('setScore', String(ctx.scores.bot));
        p.bag.commands.emit('setText', `${t.bag} ${ctx.bag.length}`);
        const mine = phase === 'playerTurn';
        const status = mine ? (this.pending.size ? this.message || t.placing : this.message || t.yourTurn) : phase === 'botTurn' ? this.message : this.message;
        p.status.commands.emit('setText', status);
        p.actions.commands.emit('showOnly', mine ? ['RECALL', 'PLAY', 'SHUFFLE'] : []);
        p.actions.commands.emit('setEnabled', { id: 'PLAY', enabled: this.pending.size > 0 });
        p.actions.commands.emit('setEnabled', { id: 'RECALL', enabled: this.pending.size > 0 });
        p.tools.commands.emit('showOnly', mine ? ['EXCHANGE', 'PASS'] : []);
        p.tools.commands.emit('setEnabled', { id: 'EXCHANGE', enabled: ctx.bag.length >= RACK });
    }
}
