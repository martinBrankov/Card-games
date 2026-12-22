import { Container, Graphics, Rectangle, Sprite } from 'pixi.js';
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
    setResult: string;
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
    private readonly footer = new Container();
    private readonly result: Label | null;
    private readonly totalLabels: Label[] = [];

    constructor(settings?: Settings<ScoreBoardConfig>, context?: ComponentContext) {
        super('ScoreBoard', DEFAULTS, settings, context);
        this.frame = this.make(Panel, this.uiLook.table ? { dialog: 'auto' } : {});
        this.result = this.uiLook.table ? this.make(Label, { size: 25, weight: '700', font: 'serif', color: 0xfffdf3,
            maxWidth: this.config.width, anchorX: .5, anchorY: .5 }) : null;
        this.list = this.make(ScrollView, {});
        this.addChild(this.frame, this.lines, this.header, this.list, this.leaderMarks, this.footer);
        if (this.uiLook.table && this.result) {
            const crest = this.header.addChild(new Sprite(this.uiLook.table.mark));
            crest.anchor.set(.5);
            crest.setSize(40,40);
            crest.position.set(this.config.width/2, 42);
            this.result.position.set(this.config.width/2, 88);
            this.header.addChild(this.result);
        }
        this.onCommand('setResult', text => {
            if (this.result) this.tell(this.result, 'setText', text);
        });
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
        return this.config.width + 2 * this.inset;
    }

    private get inset(): number { return this.uiLook.table ? 22 : 0; }

    private get rows(): number {
        return this.uiLook.table ? Math.min(4, Math.max(1, this.roundCount)) : this.config.visibleRounds;
    }

    get layoutHeight(): number {
        return this.titleHeight() + HEAD_H + ROW_H * this.rows + TOTAL_H + (this.uiLook.table ? 12 : 0);
    }

    private titleHeight(): number {
        if (this.uiLook.table) return 132;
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
        if (this.uiLook.table) this.layoutTable();
        this.tell(this.list, 'refresh');
        this.tell(this.list, 'scrollToBottom', { animate: true });
        this.updateTotals(true);
    }

    private reset(): void {
        this.rounds.length = 0;
        if (this.result) {
            this.tell(this.result, 'setText', '');
            this.layoutTable();
        }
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
        const muted = this.uiLook.table ? 0xbfe5d6 : this.context.theme.muted;
        const y = this.titleHeight() + HEAD_H / 2;
        if (this.config.texts.title) {
            const title = this.make(Label, { texts: { text: this.config.texts.title }, size: 17, weight: '700' });
            if (this.uiLook.table) {
                title.configure({ anchorX: .5, anchorY: .5, color: 0xffda8b, size: 15, maxWidth: this.config.width });
                title.position.set(this.config.width/2, 119);
            } else title.position.set(12, 10);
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

        const ty = TOTAL_H / 2;
        const sum = this.cell(this.config.texts.total, 16, { weight: '700' });
        sum.scale.set(Math.min(1, (NUM_W - 6) / Math.max(1, sum.width)));
        sum.position.set(NUM_W / 2, ty);
        this.footer.addChild(sum);
        this.config.players.forEach((_, i) => {
            const total = this.cell('0', 18, { weight: '700', mono: true });
            total.position.set(this.columnX(i), ty);
            this.totalLabels.push(total);
            this.footer.addChild(total);
        });
    }

    private roundRow(points: number[], n: number): Container {
        const muted = this.context.theme.muted;
        const row = new Container({ label: `Round:${n}` });
        // ScrollView measures the last row, including its vertical padding on unstriped rows.
        row.boundsArea = new Rectangle(0, 0, this.config.width, ROW_H);
        row.y = (n - 1) * ROW_H;
        if (n % 2 === 0) row.addChild(new Graphics().rect(0, 0, this.config.width, ROW_H).fill({ color: 0xffffff, alpha: 0.03 }));
        const num = this.cell(String(n), 13, { color: muted, mono: true });
        num.position.set(NUM_W / 2, ROW_H / 2);
        row.addChild(num);
        points.forEach((p, i) => {
            const text = this.uiLook.table && p > 0 ? '+' + p : String(p);
            const cell = this.cell(text, 15, { color: this.uiLook.table && p ? (p > 0 ? 0x63edbd : 0xffaca3) : p === 0 ? muted : null, mono: true });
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
        const ty = this.footer.y;
        this.leaderMarks.clear();
        for (const i of leaders) {
            this.leaderMarks.roundRect(NUM_W + this.columnWidth() * i + 4, ty + 6, this.columnWidth() - 8, 32, 8).fill({ color: theme.accent, alpha: 0.15 });
        }
        this.notify('totals', totals);
        this.notify('leaders', leaders);
    }

    protected render(): void {
        this.layoutTable();
        this.updateTotals(false);
    }

    private layoutTable(): void {
        const { width } = this.config;
        const h = this.layoutHeight;
        for (const part of [this.lines, this.header, this.list, this.leaderMarks, this.footer]) part.x = this.inset;
        this.footer.y = this.titleHeight() + HEAD_H + ROW_H * this.rows;
        const border = this.uiLook.table ? { color: 0xe6d39d, alpha: .3 } : this.context.theme.border;
        this.tell(this.frame, 'setSize', { width: this.layoutWidth, height: h });
        this.lines
            .clear()
            .rect(0, this.titleHeight() + HEAD_H - 1, width, 1)
            .fill(border)
            .rect(0, this.footer.y, width, 1)
            .fill(border);
        this.list.y = this.titleHeight() + HEAD_H;
        this.tell(this.list, 'setSize', { width, height: ROW_H * this.rows });
    }
}
