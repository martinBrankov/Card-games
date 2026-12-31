import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { fromSide, STONE_COLORS } from '../base/sides';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { GoFactory, type GoComponents } from './GoFactory';
import type { GoLogic } from './GoLogic';
import { DEFAULT_GO_CONFIG, type GoConfig } from './config';
import type { GoEmitted, GoPhase } from './types';

export interface GoCommands {
    restart: void;
}

export interface GoOutput {
    phase: GoPhase;
    played: { captured: number };
    illegal: void;
    passed: void;
    over: { result: string };
}

type Emitted<T extends GoEmitted['type']> = Extract<GoEmitted, { type: T }>;

/**
 * „Го“ against Георги. This class connects the board (`StoneBoard` on crossings) and the pass button to
 * `GoLogic`: taps → PLAY (a forbidden point shakes nothing, it says why), the logic's board → the
 * stones (taken ones fade), captures on the plates, passes and the count at the end.
 */
export class GoGame extends PuzzleGame<GoConfig, GoCommands, GoOutput> {
    private readonly factory: GoFactory;
    private logic!: GoLogic;
    /** The pictures of the player's and the opponent's, as against the computer. */
    private stoneImages: (string | null)[] = [];
    private note: ReturnType<typeof setTimeout> | null = null;

    constructor(settings: Settings<GoConfig> | undefined, host: GameHost) {
        super('Go', DEFAULT_GO_CONFIG, settings, host);
        this.factory = new GoFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): GoComponents {
        return this.parts as GoComponents;
    }

    protected screen(): GoComponents {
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
        if (this.note) clearTimeout(this.note);
        this.logic?.destroy();
    }

    private phase(): GoPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerTurn', 'botTurn', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    /** A short line instead of the turn (a pass, a forbidden point). */
    private say(text: string): void {
        this.p.status.commands.emit('setText', text);
        if (this.note) clearTimeout(this.note);
        this.note = setTimeout(() => {
            this.note = null;
            this.showState();
        }, 1800);
    }

    protected override takeSide(side: number): void {
        const [black, white] = fromSide(this.stoneImages, side);
        this.p.board.configure({ assets: { blackImage: black, whiteImage: white } });
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        const { blackImage, whiteImage } = p.board.settings.assets;
        this.stoneImages = [blackImage, whiteImage];
        this.listen(p.board.output.on('tap'), (point) => this.logic.send({ type: 'PLAY', point }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'PASS') this.logic.send({ type: 'PASS' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends GoEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            p.board.commands.emit('setHints', []);
        });
        on('played', (e) => this.notify('played', { captured: e.captured }));
        on('illegal', () => {
            this.say(t.illegal);
            this.notify('illegal');
        });
        on('passed', (e) => {
            this.say(t.passed.replace('{who}', e.player === 1 ? t.you : t.bot));
            this.notify('passed');
        });
        on('over', (e) => {
            const [black, white] = fromSide([e.black, e.white], this.logic.side);
            this.showBanner({ title: e.result === 'won' ? t.won : t.lost, subtitle: t.score.replace('{black}', String(black)).replace('{white}', String(white)), tone: e.result === 'won' ? 'success' : 'danger' });
            this.notify('over', { result: e.result });
        });
        this.listen(this.logic.state$, () => {
            if (!this.note) this.showState();
            else this.showBoard();
        });
    }

    private showBoard(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const t = this.config.texts;
        const p = this.p;
        const phase = this.phase();
        p.board.commands.emit('setStones', ctx.board);
        p.board.commands.emit('setLast', ctx.last);
        p.board.commands.emit('setInteractive', phase === 'playerTurn');
        // at the end: dots on the empty points each side owns
        p.board.commands.emit('setHints', ctx.owner ? ctx.owner.flatMap((o, i) => (o && !ctx.board[i] ? [i] : [])) : []);
        const [mine, theirs] = fromSide(STONE_COLORS, this.logic.side);
        p.you.commands.emit('setStone', mine);
        p.bot.commands.emit('setStone', theirs);
        p.you.commands.emit('setScore', `${t.captured} ${ctx.captured.black}`);
        p.bot.commands.emit('setScore', `${t.captured} ${ctx.captured.white}`);
        p.tools.commands.emit('setEnabled', { id: 'PASS', enabled: phase === 'playerTurn' });
    }

    private showState(): void {
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        this.showTurn(phase);
        this.p.tools.commands.emit('showOnly', phase === 'over' ? ['NEW'] : ['PASS']);
        this.showBoard();
        const t = this.config.texts;
        this.p.status.commands.emit('setText', phase === 'playerTurn' ? t.yourTurn : phase === 'botTurn' ? t.botTurn : '');
    }
}
