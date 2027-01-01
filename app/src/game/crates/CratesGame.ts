import { readLevels, writeLevel } from '../base/GameStorage';
import type { Modal, RoomDir, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { CratesFactory, type CratesComponents } from './CratesFactory';
import type { CratesLogic } from './CratesLogic';
import { DEFAULT_CRATES_CONFIG, type CratesConfig } from './config';
import { roomCount } from './rules';
import type { CratesEmitted, CratesPhase } from './types';

export interface CratesCommands {
    restart: void;
}

export interface CratesOutput {
    phase: CratesPhase;
    moved: { pushed: boolean };
    bumped: void;
    won: void;
}

type Emitted<T extends CratesEmitted['type']> = Extract<CratesEmitted, { type: T }>;

const PROGRESS_KEY = 'crates.progress';

/** The room each level was left at. */

/**
 * „Бутни сандъците“: the room (`RoomBoard`) moved by swipes, the arrows or a tap (a walk there); undo, restart,
 * a hint (the next step of a fewest-moves way); after a room, the next one. Each level remembers its room.
 */
export class CratesGame extends PuzzleGame<CratesConfig, CratesCommands, CratesOutput> {
    private readonly factory: CratesFactory;
    private logic!: CratesLogic;
    private message = '';
    private shownRoom: unknown = null;

    constructor(settings: Settings<CratesConfig> | undefined, host: GameHost) {
        super('Crates', DEFAULT_CRATES_CONFIG, settings, host);
        this.factory = new CratesFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): CratesComponents {
        return this.parts as CratesComponents;
    }

    protected screen(): CratesComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level, index: readLevels(this.host.storage, PROGRESS_KEY)[level] ?? 0 });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW_GAME', level, index: readLevels(this.host.storage, PROGRESS_KEY)[level] ?? 0 });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        const go = (dir: RoomDir) => this.logic.send({ type: 'MOVE', dir });
        this.listen(p.board.output.on('swipe'), go);
        this.listen(p.board.output.on('tap'), (to) => this.logic.send({ type: 'WALK', to }));
        this.listen(p.pad.output.on('action'), (id) => go(id as RoomDir));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'UNDO') this.logic.send({ type: 'UNDO' });
            if (id === 'RESET') this.logic.send({ type: 'RESET' });
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'NEXT') this.logic.send({ type: 'NEXT' });
        });
        const on = <T extends CratesEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        let result: Emitted<'won'> | undefined;
        on('started', (e) => {
            result = undefined;
            this.hideBanner();
            this.message = '';
            writeLevel(this.host.storage, PROGRESS_KEY, e.level, e.index);
        });
        on('moved', (e) => {
            this.message = '';
            this.pendingPath = e.path;
            this.notify('moved', { pushed: e.pushed !== null });
        });
        on('bumped', (e) => {
            p.board.commands.emit('bump', e.dir);
            this.notify('bumped');
        });
        on('hinted', (e) => {
            this.message = t.hinted;
            p.pad.commands.emit('setLabel', { id: e.dir, label: `✓${{ left: '◀︎', up: '▲', down: '▼', right: '▶︎' }[e.dir]}` });
        });
        on('stuck', () => (this.message = t.stuck));
        on('won', (e) => {
            writeLevel(this.host.storage, PROGRESS_KEY, e.level, (e.index + 1) % roomCount(e.level));
            result = e;
        });
        this.listen(p.board.output.on('pushFinished'), () => {
            if (!result) return;
            const e = result;
            result = undefined;
            this.showBanner({ title: t.won, subtitle: e.moves <= e.fewest ? t.perfect : t.wonDetails.replace('{moves}', String(e.moves)).replace('{fewest}', String(e.fewest)), tone: 'success' });
            this.notify('won');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** The worker's path of the last move (a walk hops along it). */
    private pendingPath: number[] | undefined;

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: CratesPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        if (ctx.room !== this.shownRoom) {
            this.shownRoom = ctx.room;
            p.board.commands.emit('setRoom', { width: ctx.room.width, height: ctx.room.height, walls: ctx.room.walls, goals: ctx.room.goals });
            this.pendingPath = undefined;
        }
        p.board.commands.emit('setActors', { player: ctx.player, crates: ctx.crates, path: this.pendingPath });
        this.pendingPath = undefined;
        p.board.commands.emit('setInteractive', phase === 'playing');
        p.room.commands.emit('setText', `${t.room} ${ctx.index + 1}/${roomCount(ctx.level)}`);
        p.moves.commands.emit('setText', `${t.moves} ${ctx.moves}`);
        const left = ctx.crates.filter((c) => !ctx.room.goals.includes(c)).length;
        p.status.commands.emit('setText', phase === 'won' ? '' : this.message || (ctx.moves ? left === 1 ? t.oneLeft : t.left.replace('{n}', String(left)) : t.start));
        if (!this.message.length) for (const [id, label] of Object.entries({ left: '◀︎', up: '▲', down: '▼', right: '▶︎' })) p.pad.commands.emit('setLabel', { id, label });
        p.pad.commands.emit('showOnly', phase === 'playing' ? ['left', 'up', 'down', 'right'] : []);
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['UNDO', 'RESET', 'HINT'] : ['NEXT']);
        p.tools.commands.emit('setEnabled', { id: 'UNDO', enabled: ctx.history.length > 0 });
    }
}
