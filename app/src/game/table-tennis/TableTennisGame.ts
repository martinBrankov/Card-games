import { animationFrames, type Subscription } from 'rxjs';
import type { FieldBody, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { TableTennisFactory, type TableTennisComponents } from './TableTennisFactory';
import type { TableTennisLogic } from './TableTennisLogic';
import { DEFAULT_TABLE_TENNIS_CONFIG, type TableTennisConfig } from './config';
import { BALL_R, FIELD, NET_Y, PADDLE_R, TABLE } from './rules';
import type { TableTennisEmitted, TableTennisPhase } from './types';

export interface TableTennisCommands {
    restart: void;
}

export interface TableTennisOutput {
    phase: TableTennisPhase;
    hit: void;
    bounce: void;
    point: { mine: boolean };
    won: void;
    lost: void;
}

type Emitted<T extends TableTennisEmitted['type']> = Extract<TableTennisEmitted, { type: T }>;

const WINS_KEY = 'table-tennis.wins';
const MAX_FRAME = 0.05;
/** How much higher on the screen the ball is drawn for each px of height (its shadow stays on the table). */
const LIFT = 0.45;
const IDS = { player: 1, bot: 2, shadow: 3, ball: 4 };
/** A note in the line stays this long, ms. */
const NOTE_MS = 1600;

function loadWins(): Record<string, number> {
    try {
        return JSON.parse(globalThis.localStorage?.getItem(WINS_KEY) ?? '{}') as Record<string, number>;
    } catch {
        return {};
    }
}

function countWin(level: string): number {
    const all = loadWins();
    const n = (all[level] ?? 0) + 1;
    try {
        globalThis.localStorage?.setItem(WINS_KEY, JSON.stringify({ ...all, [level]: n }));
    } catch {
        // no storage
    }
    return n;
}

/**
 * „Тенис на маса“: the table seen from above on a `PhysicsField`; the finger moves the player's paddle (press /
 * drag), a tap serves; every animation frame sends the logic a TICK and moves the paddles, the ball (lifted by
 * its height) and its shadow. The logic (pure flight) decides hits, bounces and points.
 */
export class TableTennisGame extends PuzzleGame<TableTennisConfig, TableTennisCommands, TableTennisOutput> {
    private readonly factory: TableTennisFactory;
    private logic!: TableTennisLogic;
    private loop: Subscription | null = null;
    private note = '';
    private noteAt = 0;
    private shown = { you: '', them: '', status: '', buttons: '', phase: '' };

    constructor(settings: Settings<TableTennisConfig> | undefined, host: GameHost) {
        super('TableTennis', DEFAULT_TABLE_TENNIS_CONFIG, settings, host);
        this.factory = new TableTennisFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): TableTennisComponents {
        return this.parts as TableTennisComponents;
    }

    protected screen(): TableTennisComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
        this.drawTable();
        let last: number | null = null;
        this.loop = animationFrames().subscribe(({ timestamp }) => {
            const dt = last === null ? 0 : Math.min(MAX_FRAME, Math.max(0, (timestamp - last) / 1000));
            last = timestamp;
            this.frame(dt);
        });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.loop?.unsubscribe();
        this.loop = null;
        this.logic?.destroy();
    }

    private frame(dt: number): void {
        const s = this.logic?.snapshot;
        if (!s || this.dialogOpen || dt <= 0) return;
        if (s.hasTag('playing')) this.logic.send({ type: 'TICK', dt });
        this.syncBodies();
    }

    /** The table, its lines and the net (they never move), and the four moving bodies. */
    private drawTable(): void {
        const field = this.p.field;
        const { left, right, top, bottom } = TABLE;
        const mid = (left + right) / 2;
        field.commands.emit('setAreas', [{ points: [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }], picture: this.factory.picture('table'), tile: FIELD.height, color: 0x1d4f86, edge: 0xffffff }]);
        field.commands.emit('setGuides', [
            { points: [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }, { x: left, y: top }], color: 0xffffff, width: 3, alpha: 0.95 },
            { points: [{ x: mid, y: top }, { x: mid, y: bottom }], color: 0xffffff, width: 1.5, alpha: 0.6 },
            { points: [{ x: left - 14, y: NET_Y }, { x: right + 14, y: NET_Y }], color: 0x1a1a1a, width: 5, alpha: 0.9 },
            { points: [{ x: left - 14, y: NET_Y - 1.5 }, { x: right + 14, y: NET_Y - 1.5 }], color: 0xf5f5f5, width: 1.5, alpha: 0.9 },
        ]);
        const ctx = this.logic.snapshot!.context;
        const bodies: FieldBody[] = [
            { id: IDS.player, shape: { type: 'circle', radius: PADDLE_R }, x: ctx.player.x, y: ctx.player.y, picture: this.factory.picture('red'), color: 0xc62828, edge: 0x3a0f0f, layer: 2 },
            { id: IDS.bot, shape: { type: 'circle', radius: PADDLE_R }, x: ctx.bot.x, y: ctx.bot.y, picture: this.factory.picture('black'), color: 0x263238, edge: 0x0a0d0e, layer: 2 },
            { id: IDS.shadow, shape: { type: 'circle', radius: BALL_R }, x: ctx.ball.x, y: ctx.ball.y, color: 0x000000, edge: 0x000000, alpha: 0.35, layer: 1 },
            { id: IDS.ball, shape: { type: 'circle', radius: BALL_R }, x: ctx.ball.x, y: ctx.ball.y - ctx.ball.z * LIFT, picture: this.factory.picture('ball'), color: 0xff9f2e, edge: 0xffffff, layer: 3 },
        ];
        field.commands.emit('setBodies', bodies);
    }

    private syncBodies(): void {
        const ctx = this.logic.snapshot!.context;
        this.p.field.commands.emit('moveBodies', [
            { id: IDS.player, x: ctx.player.x, y: ctx.player.y, angle: 0 },
            { id: IDS.bot, x: ctx.bot.x, y: ctx.bot.y, angle: 0 },
            { id: IDS.shadow, x: ctx.ball.x, y: ctx.ball.y, angle: 0 },
            { id: IDS.ball, x: ctx.ball.x, y: ctx.ball.y - Math.max(0, ctx.ball.z) * LIFT, angle: 0 },
        ]);
    }

    private say(text: string): void {
        this.note = text;
        this.noteAt = Date.now();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('press'), ({ x, y }) => this.logic.send({ type: 'AIM', x, y }));
        this.listen(p.field.output.on('drag'), ({ x, y }) => this.logic.send({ type: 'AIM', x, y }));
        this.listen(p.field.output.on('release'), () => this.logic.send({ type: 'SERVE' }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'SERVE') this.logic.send({ type: 'SERVE' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends TableTennisEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.drawTable();
        });
        on('hit', () => this.notify('hit'));
        on('bounce', () => this.notify('bounce'));
        on('point', (e) => {
            const reason = e.reason === 'out' ? t.out : e.reason === 'own' ? t.own : t.missed;
            this.say(`${reason} ${e.to === 'player' ? t.pointYou : t.pointThem}`);
            this.notify('point', { mine: e.to === 'player' });
        });
        on('over', (e) => {
            const score = t.score.replace('{you}', String(e.score[0])).replace('{them}', String(e.score[1]));
            if (e.winner === 'player') {
                const n = countWin(this.level);
                this.showBanner({ title: t.won, subtitle: score + t.wins.replace('{n}', String(n)), tone: 'success' });
                this.notify('won');
            } else {
                this.showBanner({ title: t.lost, subtitle: score, tone: 'info' });
                this.notify('lost');
            }
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** Counters, line and buttons – only when they change (this runs every frame). */
    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: TableTennisPhase = s.hasTag('won') ? 'won' : s.hasTag('lost') ? 'lost' : 'playing';
        if (phase !== this.shown.phase) {
            this.shown.phase = phase;
            this.notify('phase', phase);
            p.field.commands.emit('setInteractive', phase === 'playing');
        }
        const you = `${t.you} ${ctx.score[0]}`;
        const them = `${t.opponent} ${ctx.score[1]}`;
        if (you !== this.shown.you) p.you.commands.emit('setText', (this.shown.you = you));
        if (them !== this.shown.them) p.them.commands.emit('setText', (this.shown.them = them));
        if (this.note && Date.now() - this.noteAt > NOTE_MS) this.note = '';
        const status = phase !== 'playing' ? '' : this.note || (ctx.waiting ? (ctx.server === 'player' ? t.yourServe : t.theirServe) : ctx.rally >= 4 ? t.rally.replace('{wins}', String(ctx.rally)) : '');
        if (status !== this.shown.status) p.status.commands.emit('setText', (this.shown.status = status));
        const buttons = phase === 'playing' ? (ctx.waiting && ctx.server === 'player' ? 'SERVE' : '') : 'NEW';
        if (buttons !== this.shown.buttons) {
            this.shown.buttons = buttons;
            p.tools.commands.emit('showOnly', buttons ? [buttons] : []);
        }
    }
}
