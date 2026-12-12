import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { DartsFactory, type DartsComponents } from './DartsFactory';
import type { DartsLogic } from './DartsLogic';
import { DEFAULT_DARTS_CONFIG, type DartsConfig } from './config';
import { DARTS_PER_VISIT, LEVELS, checkout } from './rules';
import type { DartsEmitted, DartsPhase } from './types';

export interface DartsCommands {
    restart: void;
}

export interface DartsOutput {
    phase: DartsPhase;
    thrown: number;
    bust: void;
    won: void;
}

type Emitted<T extends DartsEmitted['type']> = Extract<DartsEmitted, { type: T }>;

const BEST_KEY = 'darts.best';

/** The fewest darts per level. */
function loadBest(): Record<string, number> {
    try {
        return JSON.parse(globalThis.localStorage?.getItem(BEST_KEY) ?? '{}') as Record<string, number>;
    } catch {
        return {};
    }
}

function saveBest(level: string, darts: number): void {
    try {
        globalThis.localStorage?.setItem(BEST_KEY, JSON.stringify({ ...loadBest(), [level]: darts }));
    } catch {
        // no storage
    }
}

/** „Дартс“: the finger aims and throws on the board (`DartBoard`); the logic lands, scores and counts down. */
export class DartsGame extends PuzzleGame<DartsConfig, DartsCommands, DartsOutput> {
    private readonly factory: DartsFactory;
    private logic!: DartsLogic;

    constructor(settings: Settings<DartsConfig> | undefined, host: GameHost) {
        super('Darts', DEFAULT_DARTS_CONFIG, settings, host);
        this.factory = new DartsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): DartsComponents {
        return this.parts as DartsComponents;
    }

    protected screen(): DartsComponents {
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
        this.listen(p.board.output.on('throw'), ({ x, y }) => this.logic.send({ type: 'THROW', x, y }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'NEXT') this.logic.send({ type: 'NEXT' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends DartsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.hideBanner();
            p.board.commands.emit('setWobble', (LEVELS[e.level] ?? LEVELS.easy).wobble);
        });
        on('hit', (e) => this.notify('thrown', e.dart.hit.points));
        on('bust', () => this.notify('bust'));
        on('won', (e) => {
            const best = loadBest()[this.level];
            const record = best === undefined || e.thrown < best;
            if (record) saveBest(this.level, e.thrown);
            this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{darts}', String(e.thrown)) + (record ? t.record : ''), tone: 'success' });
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
        const phase: DartsPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        p.board.commands.emit('setDarts', ctx.visit.map((d) => ({ x: d.x, y: d.y })));
        p.board.commands.emit('setInteractive', phase === 'playing');
        p.left.commands.emit('setText', `${t.left} ${ctx.remaining}`);
        p.darts.commands.emit('setText', `${t.darts} ${ctx.thrown}`);
        const list = ctx.visit.map((d) => d.hit.label).join(' · ');
        const sum = ctx.visit.reduce((a, d) => a + d.hit.points, 0);
        p.status.commands.emit('setText', phase === 'won' ? '' : ctx.bust ? t.bust : ctx.visit.length ? t.visit.replace('{list}', list).replace('{sum}', String(sum)) : t.aim);
        const lv = LEVELS[ctx.level] ?? LEVELS.easy;
        const dartsLeft = ctx.visitDone ? DARTS_PER_VISIT : DARTS_PER_VISIT - ctx.visit.length;
        const way = phase === 'playing' ? checkout(ctx.remaining, dartsLeft, lv.doubleOut) : null;
        p.hint.commands.emit('setText', way ? t.checkout.replace('{way}', way.join(' ')) : '');
        p.tools.commands.emit('showOnly', phase === 'playing' ? (ctx.visitDone ? ['NEXT'] : []) : ['NEW']);
    }
}
