import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { ConnectColoursFactory, type ConnectColoursComponents } from './ConnectColoursFactory';
import type { ConnectColoursLogic } from './ConnectColoursLogic';
import { DEFAULT_CONNECT_COLOURS_CONFIG, type ConnectColoursConfig } from './config';
import { joined } from './rules';
import type { ConnectColoursEmitted, ConnectColoursPhase } from './types';

export interface ConnectColoursCommands {
    restart: void;
}

export interface ConnectColoursOutput {
    phase: ConnectColoursPhase;
    joined: void;
    cut: void;
    won: void;
}

type Emitted<T extends ConnectColoursEmitted['type']> = Extract<ConnectColoursEmitted, { type: T }>;

/** „Свържи цветовете“: the finger on the board (`LineBoard` down / enter / up) draws the lines; the logic decides. */
export class ConnectColoursGame extends PuzzleGame<ConnectColoursConfig, ConnectColoursCommands, ConnectColoursOutput> {
    private readonly factory: ConnectColoursFactory;
    private logic!: ConnectColoursLogic;
    private shownSize = 0;
    private shownPairs: unknown = null;

    constructor(settings: Settings<ConnectColoursConfig> | undefined, host: GameHost) {
        super('ConnectColours', DEFAULT_CONNECT_COLOURS_CONFIG, settings, host);
        this.factory = new ConnectColoursFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): ConnectColoursComponents {
        return this.parts as ConnectColoursComponents;
    }

    protected screen(): ConnectColoursComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.board.output.on('down'), (cell) => this.logic.send({ type: 'DOWN', cell }));
        this.listen(p.board.output.on('enter'), (cell) => this.logic.send({ type: 'ENTER', cell }));
        this.listen(p.board.output.on('up'), () => this.logic.send({ type: 'UP' }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'CLEAR') this.logic.send({ type: 'CLEAR' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends ConnectColoursEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('joined', () => this.notify('joined'));
        on('cut', () => this.notify('cut'));
        on('won', (e) => {
            this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{moves}', String(e.moves)) + (e.hints ? t.wonHints.replace('{hints}', String(e.hints)) : ''), tone: 'success' });
            this.notify('won');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: ConnectColoursPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        if (ctx.size !== this.shownSize) {
            this.shownSize = ctx.size;
            p.board.commands.emit('setSize', ctx.size);
        }
        if (ctx.pairs !== this.shownPairs) {
            this.shownPairs = ctx.pairs;
            p.board.commands.emit('setDots', ctx.pairs.flatMap((pair, colour) => [{ cell: pair.a, colour }, { cell: pair.b, colour }]));
        }
        const done = ctx.pairs.flatMap((_, c) => (joined(ctx.pairs, ctx.lines, c) ? [c] : []));
        p.board.commands.emit('setLines', ctx.lines);
        p.board.commands.emit('setJoined', done);
        p.board.commands.emit('setInteractive', phase === 'playing');
        const filled = Math.round((new Set(ctx.lines.flat()).size / (ctx.size * ctx.size)) * 100);
        p.joined.commands.emit('setText', `${t.joined} ${done.length}/${ctx.pairs.length}`);
        p.filled.commands.emit('setText', `${t.filled} ${filled}%`);
        const left = ctx.pairs.length - done.length;
        p.status.commands.emit('setText', phase === 'won' ? '' : ctx.moves === 0 && !ctx.lines.some((l) => l.length) ? t.start : left ? t.left.replace('{n}', String(left)) : t.fill);
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['HINT', 'CLEAR', 'NEW'] : ['NEW']);
    }
}
