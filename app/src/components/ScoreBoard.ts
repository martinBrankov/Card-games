import { Container, Graphics } from 'pixi.js';
import { Label, Panel, ScrollView, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface ScoreBoardConfig {
    players: string[];
    width: number;
    /** Rounds visible before the list scrolls. */
    visibleRounds: number;
    texts: { title: string; total: string };
    /** Higher total wins (default) or lower. */
    highWins: boolean;
}

export interface ScoreBoardCommands {
    addRound: number[];
    reset: void;
}

export interface ScoreBoardOutput {
    /** Totals after a change. */
    totals: number[];
    /** Indexes of the leading player(s). */
    leaders: number[];
}

const DEFAULTS: ScoreBoardConfig = { players: [], width: 340, visibleRounds: 6, texts: { title: '', total: 'Σ' }, highWins: true };
const ROW_H = 34;
const HEAD_H = 40;
const NUM_W = 40;
const TOTAL_H = 44;

/** Points per round with totals; the leader is highlighted. */
export class ScoreBoard extends Component<ScoreBoardConfig, ScoreBoardCommands, ScoreBoardOutput> {
    private readonly rounds: number[][] = [];
    private readonly frame: Panel;
    private readonly lines = new Graphics();
    private readonly leaderMarks = new Graphics();
    private readonly list: ScrollView;
    private readonly header = new Container();
    private readonly totalLabels: Label[] = [];

    constructor(settings?: Settings<ScoreBoardConfig>, context?: ComponentContext) {
        super('ScoreBoard', DEFAULTS, settings, context);
        this.frame = this.make(Panel, {});
        this.list = this.make(ScrollView, {});
        this.addChild(this.frame, this.lines, this.header, this.list, this.leaderMarks);
        this.buildHeaderAndTotals();

        this.onCommand('addRound', (points) => this.addRound(points));
        this.onCommand('reset', () => this.reset());
        this.render();
    }

    get roundCount(): number {
        return this.rounds.length;
    }

    get totals(): number[] {
        return this.config.players.map((_, i) => this.rounds.reduce((s, r) => s + (r[i] ?? 0), 0));
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.titleHeight() + HEAD_H + ROW_H * this.config.visibleRounds + TOTAL_H;
    }

    private titleHeight(): number {
        return this.config.texts.title ? 40 : 0;
    }

    private columnWidth(): number {
        return (this.config.width - NUM_W) / Math.max(1, this.config.players.length);
    }

    private columnX(i: number): number {
        return NUM_W + this.columnWidth() * (i + 0.5);
    }

    // ---------------------------------------------------------------- data

    private addRound(points: number[]): void {
        this.rounds.push(points);
        this.list.content.addChild(this.roundRow(points, this.rounds.length));
        this.tell(this.list, 'refresh');
        this.tell(this.list, 'scrollToBottom', { animate: true });
        this.updateTotals(true);
    }

    private reset(): void {
        this.rounds.length = 0;
        for (const c of this.list.content.removeChildren()) c.destroy({ children: true });
        this.tell(this.list, 'refresh');
        this.updateTotals(false);
    }

    private leaders(): number[] {
        if (!this.rounds.length) return [];
        const totals = this.totals;
        const best = this.config.highWins ? Math.max(...totals) : Math.min(...totals);
        return totals.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0);
    }

    // ---------------------------------------------------------------- drawing

    private cell(text: string, size: number, opts: { weight?: '700' | '600'; color?: number | null; mono?: boolean } = {}): Label {
        return this.make(Label, { texts: { text }, size, weight: opts.weight ?? '400', color: opts.color ?? null, font: opts.mono ? 'mono' : 'ui', anchorX: 0.5, anchorY: 0.5 });
    }

    private buildHeaderAndTotals(): void {
        const muted = this.context.theme.muted;
        const y = this.titleHeight() + HEAD_H / 2;
        if (this.config.texts.title) {
            const title = this.make(Label, { texts: { text: this.config.texts.title }, size: 17, weight: '700' });
            title.position.set(12, 10);
            this.header.addChild(title);
        }
        const hash = this.cell('#', 14, { color: muted });
        hash.position.set(NUM_W / 2, y);
        this.header.addChild(hash);
        this.config.players.forEach((p, i) => {
            const name = this.make(Label, { texts: { text: p }, size: 14, weight: '700', color: muted, anchorX: 0.5, anchorY: 0.5, maxWidth: this.columnWidth() - 6 });
            name.position.set(this.columnX(i), y);
            this.header.addChild(name);
        });

        const ty = this.layoutHeight - TOTAL_H / 2;
        const sum = this.cell(this.config.texts.total, 16, { weight: '700' });
        sum.scale.set(Math.min(1, (NUM_W - 6) / Math.max(1, sum.width)));
        sum.position.set(NUM_W / 2, ty);
        this.header.addChild(sum);
        this.config.players.forEach((_, i) => {
            const total = this.cell('0', 18, { weight: '700', mono: true });
            total.position.set(this.columnX(i), ty);
            this.totalLabels.push(total);
            this.header.addChild(total);
        });
    }

    private roundRow(points: number[], n: number): Container {
        const muted = this.context.theme.muted;
        const row = new Container({ label: `Round:${n}` });
        row.y = (n - 1) * ROW_H;
        if (n % 2 === 0) row.addChild(new Graphics().rect(0, 0, this.config.width, ROW_H).fill({ color: 0xffffff, alpha: 0.03 }));
        const num = this.cell(String(n), 13, { color: muted, mono: true });
        num.position.set(NUM_W / 2, ROW_H / 2);
        row.addChild(num);
        points.forEach((p, i) => {
            const cell = this.cell(String(p), 15, { color: p === 0 ? muted : null, mono: true });
            cell.position.set(this.columnX(i), ROW_H / 2);
            row.addChild(cell);
        });
        row.alpha = 0;
        tween<Container>(row, { alpha: 1 }, 250);
        return row;
    }

    private updateTotals(animate: boolean): void {
        const totals = this.totals;
        const leaders = this.leaders();
        const theme = this.context.theme;
        this.totalLabels.forEach((label, i) => {
            this.tell(label, 'setText', String(totals[i]));
            this.tell(label, 'setColor', leaders.includes(i) ? theme.accent : null);
            if (!animate) return;
            label.scale.set(1.25);
            tween(label.scale, { x: 1, y: 1 }, 260, ease.outBack);
        });
        const ty = this.layoutHeight - TOTAL_H;
        this.leaderMarks.clear();
        for (const i of leaders) {
            this.leaderMarks.roundRect(NUM_W + this.columnWidth() * i + 4, ty + 6, this.columnWidth() - 8, 32, 8).fill({ color: theme.accent, alpha: 0.15 });
        }
        this.notify('totals', totals);
        this.notify('leaders', leaders);
    }

    protected render(): void {
        const { width } = this.config;
        const h = this.layoutHeight;
        const border = this.context.theme.border;
        this.tell(this.frame, 'setSize', { width, height: h });
        this.lines
            .clear()
            .rect(0, this.titleHeight() + HEAD_H - 1, width, 1)
            .fill(border)
            .rect(0, h - TOTAL_H, width, 1)
            .fill(border);
        this.list.y = this.titleHeight() + HEAD_H;
        this.tell(this.list, 'setSize', { width, height: ROW_H * this.config.visibleRounds });
        this.updateTotals(false);
    }
}
