import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { ArcheryFactory, type ArcheryComponents } from './ArcheryFactory';
import type { ArcheryLogic } from './ArcheryLogic';
import { DEFAULT_ARCHERY_CONFIG, type ArcheryConfig } from './config';
import { ENDS, LEVELS } from './rules';
import type { ArcheryEmitted, ArcheryPhase } from './types';

export interface ArcheryCommands {
    restart: void;
}

export interface ArcheryOutput {
    phase: ArcheryPhase;
    hit: number;
    over: void;
}

type Emitted<T extends ArcheryEmitted['type']> = Extract<ArcheryEmitted, { type: T }>;

const BEST_KEY = 'archery.best';

function loadBest(): Record<string, number> {
    try {
        return JSON.parse(globalThis.localStorage?.getItem(BEST_KEY) ?? '{}') as Record<string, number>;
    } catch {
        return {};
    }
}

function saveBest(level: string, score: number): void {
    try {
        globalThis.localStorage?.setItem(BEST_KEY, JSON.stringify({ ...loadBest(), [level]: score }));
    } catch {
        // no storage
    }
}

/** „Стрелба с лък“: the finger draws, aims and shoots on the range (`ArcheryRange`); the logic lands and scores. */
export class ArcheryGame extends PuzzleGame<ArcheryConfig, ArcheryCommands, ArcheryOutput> {
    private readonly factory: ArcheryFactory;
    private logic!: ArcheryLogic;

    constructor(settings: Settings<ArcheryConfig> | undefined, host: GameHost) {
        super('Archery', DEFAULT_ARCHERY_CONFIG, settings, host);
        this.factory = new ArcheryFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): ArcheryComponents {
        return this.parts as ArcheryComponents;
    }

    protected screen(): ArcheryComponents {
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
        this.listen(p.range.output.on('shoot'), ({ x, y, draw }) => this.logic.send({ type: 'SHOOT', x, y, draw }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'NEXT') this.logic.send({ type: 'NEXT' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends ArcheryEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.hideBanner();
            const lv = LEVELS[e.level] ?? LEVELS.easy;
            p.range.commands.emit('setScale', lv.scale);
            p.range.commands.emit('setSway', lv.sway);
        });
        on('hit', (e) => this.notify('hit', e.hit.score));
        on('over', (e) => {
            const best = loadBest()[this.level] ?? 0;
            const record = e.total > best;
            if (record) saveBest(this.level, e.total);
            this.showBanner({ title: t.over, subtitle: t.overDetails.replace('{score}', String(e.total)).replace('{tens}', String(e.tens)).replace('{xs}', String(e.xs)) + (record ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: ArcheryPhase = s.hasTag('over') ? 'over' : 'playing';
        this.notify('phase', phase);
        p.range.commands.emit('setArrows', ctx.arrows.map((a) => ({ x: a.x, y: a.y })));
        p.range.commands.emit('setWind', ctx.endDone ? 0 : ctx.wind);
        p.range.commands.emit('setSway', (LEVELS[ctx.level] ?? LEVELS.easy).sway);
        p.range.commands.emit('setInteractive', phase === 'playing' && !ctx.endDone);
        p.end.commands.emit('setText', `${t.end} ${Math.min(ENDS, ctx.end + 1)}/${ENDS}`);
        p.score.commands.emit('setText', `${t.score} ${ctx.ends.reduce((a, e) => a + e, 0) + (ctx.endDone ? 0 : ctx.arrows.reduce((a, h) => a + h.score, 0))}`);
        const list = ctx.arrows.map((a) => (a.x10 ? 'X' : a.score === 0 ? 'M' : String(a.score))).join(' · ');
        const sum = ctx.arrows.reduce((a, h) => a + h.score, 0);
        p.status.commands.emit('setText', phase === 'over' ? '' : ctx.arrows.length ? t.arrows.replace('{list}', list).replace('{sum}', String(sum)) : t.aim);
        p.tools.commands.emit('showOnly', phase === 'playing' ? (ctx.endDone ? ['NEXT'] : []) : ['NEW']);
    }
}
