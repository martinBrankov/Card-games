import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { MancalaFactory, type MancalaComponents } from './MancalaFactory';
import type { MancalaLogic } from './MancalaLogic';
import { DEFAULT_MANCALA_CONFIG, type MancalaConfig } from './config';
import { STORE, canSow, pitsOf } from './rules';
import type { MancalaEmitted, MancalaPhase } from './types';

export interface MancalaCommands {
    restart: void;
}

export interface MancalaOutput {
    phase: MancalaPhase;
    sowed: { captured: number; extra: boolean };
    over: { result: string };
}

type Emitted<T extends MancalaEmitted['type']> = Extract<MancalaEmitted, { type: T }>;

/**
 * „Манкала“ against Георги. This class connects the `MancalaBoard` to `MancalaLogic`: a tap on one of
 * your pits → SOW; every sowing is played seed by seed on the board and only then the logic hears
 * DONE (so Георги waits for the seeds to land); the stores on the plates, whose turn, the end.
 */
export class MancalaGame extends PuzzleGame<MancalaConfig, MancalaCommands, MancalaOutput> {
    private readonly factory: MancalaFactory;
    private logic!: MancalaLogic;

    constructor(settings: Settings<MancalaConfig> | undefined, host: GameHost) {
        super('Mancala', DEFAULT_MANCALA_CONFIG, settings, host);
        this.factory = new MancalaFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): MancalaComponents {
        return this.parts as MancalaComponents;
    }

    protected screen(): MancalaComponents {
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

    private phase(): MancalaPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerTurn', 'botTurn', 'sowing', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.board.output.on('tap'), (pit) => this.logic.send({ type: 'SOW', pit }));
        this.listen(p.board.output.on('played'), () => this.logic.send({ type: 'DONE' }));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends MancalaEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        // the page opened in the middle of a game
        this.listen(this.logic.resumed$, (ctx) => p.board.commands.emit('setPits', ctx.board));
        on('started', (e) => {
            this.hideBanner();
            p.board.commands.emit('setPits', e.board);
        });
        on('sowed', (e) => {
            p.board.commands.emit('play', e.frames);
            if (e.extra) p.status.commands.emit('setText', t.again);
            if (e.captured) p.status.commands.emit('setText', t.captured.replace('{n}', String(e.captured)));
            this.notify('sowed', { captured: e.captured, extra: e.extra });
        });
        on('over', (e) => {
            this.showBanner({ title: e.result === 'won' ? t.won : e.result === 'lost' ? t.lost : t.draw, subtitle: t.score.replace('{you}', String(e.you)).replace('{bot}', String(e.bot)), tone: e.result === 'won' ? 'success' : e.result === 'lost' ? 'danger' : 'info' });
            this.notify('over', { result: e.result });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        this.showTurn(phase);
        this.showReplay(phase === 'over', this.p.tools);
        const t = this.config.texts;
        const p = this.p;
        const mine = phase === 'playerTurn';
        p.board.commands.emit('setPlayable', mine ? pitsOf(1).filter((pit) => canSow(ctx.board, 1, pit)) : []);
        p.board.commands.emit('setInteractive', mine);
        if (phase !== 'sowing') {
            p.you.commands.emit('setScore', String(ctx.board[STORE[1]]));
            p.bot.commands.emit('setScore', String(ctx.board[STORE[2]]));
        }
        if (phase === 'playerTurn') p.status.commands.emit('setText', t.yourTurn);
        else if (phase === 'botTurn') p.status.commands.emit('setText', t.botTurn);
        else if (phase === 'over') p.status.commands.emit('setText', '');
    }
}
