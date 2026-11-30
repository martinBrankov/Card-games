import { Container, Graphics, Text } from 'pixi.js';
import { ScrollContainer } from '../ScrollContainer';
import { theme } from '../theme';
import { ease, tween } from '../../utils/tween';

export interface ScoreBoardOptions {
    players: string[];
    /** Default 340. */
    width?: number;
    /** Rounds visible before the list scrolls. Default 6. */
    visibleRounds?: number;
    title?: string;
    /** Higher total wins (default) or lower (e.g. hearts). */
    highWins?: boolean;
}

const ROW_H = 34;
const HEAD_H = 40;
const NUM_W = 40;

/** Table of points per round with totals; the leader is highlighted. */
export class ScoreBoard extends Container {
    readonly players: string[];
    private readonly rounds: number[][] = [];
    private readonly w: number;
    private readonly visibleRounds: number;
    private readonly highWins: boolean;
    private readonly colW: number;
    private readonly bg = new Graphics();
    private readonly totalsBg = new Graphics();
    private readonly totals: Text[] = [];
    private readonly scroll: ScrollContainer;
    private readonly titleH: number;

    constructor(options: ScoreBoardOptions) {
        super({ label: 'ScoreBoard' });
        this.players = options.players;
        this.w = options.width ?? 340;
        this.visibleRounds = options.visibleRounds ?? 6;
        this.highWins = options.highWins ?? true;
        this.colW = (this.w - NUM_W) / this.players.length;

        this.addChild(this.bg);
        let y = 0;
        if (options.title) {
            const t = new Text({ text: options.title, style: { fontFamily: theme.font, fontSize: 17, fontWeight: '700', fill: theme.text } });
            t.position.set(12, 10);
            this.addChild(t);
            y = 40;
        }
        this.titleH = y;

        // header
        this.players.forEach((p, i) => {
            const t = new Text({ text: p, style: { fontFamily: theme.font, fontSize: 14, fontWeight: '700', fill: theme.muted } });
            t.anchor.set(0.5);
            t.position.set(NUM_W + this.colW * (i + 0.5), y + HEAD_H / 2);
            while (t.width > this.colW - 6 && t.text.length > 2) t.text = t.text.slice(0, -2) + '…';
            this.addChild(t);
        });
        const hash = new Text({ text: '#', style: { fontFamily: theme.font, fontSize: 14, fill: theme.muted } });
        hash.anchor.set(0.5);
        hash.position.set(NUM_W / 2, y + HEAD_H / 2);
        this.addChild(hash);

        this.scroll = new ScrollContainer({ width: this.w, height: ROW_H * this.visibleRounds });
        this.scroll.y = y + HEAD_H;
        this.addChild(this.scroll);

        // totals
        const ty = this.scroll.y + this.scroll.layoutHeight;
        this.totalsBg.y = ty;
        this.addChild(this.totalsBg);
        const sum = new Text({ text: 'Σ', style: { fontFamily: theme.font, fontSize: 16, fontWeight: '700', fill: theme.text } });
        sum.anchor.set(0.5);
        sum.position.set(NUM_W / 2, ty + 22);
        this.addChild(sum);
        this.players.forEach((_, i) => {
            const t = new Text({ text: '0', style: { fontFamily: theme.mono, fontSize: 18, fontWeight: '700', fill: theme.text } });
            t.anchor.set(0.5);
            t.position.set(NUM_W + this.colW * (i + 0.5), ty + 22);
            this.totals.push(t);
            this.addChild(t);
        });

        this.drawFrame();
        this.updateTotals();
    }

    get layoutWidth(): number {
        return this.w;
    }

    get layoutHeight(): number {
        return this.titleH + HEAD_H + ROW_H * this.visibleRounds + 44;
    }

    get roundCount(): number {
        return this.rounds.length;
    }

    /** Totals per player. */
    get scores(): number[] {
        return this.players.map((_, i) => this.rounds.reduce((s, r) => s + (r[i] ?? 0), 0));
    }

    addRound(points: number[]): void {
        const n = this.rounds.push(points);
        const row = new Container({ label: `Round:${n}` });
        row.y = (n - 1) * ROW_H;
        if (n % 2 === 0) row.addChild(new Graphics().rect(0, 0, this.w, ROW_H).fill({ color: 0xffffff, alpha: 0.03 }));
        const num = new Text({ text: String(n), style: { fontFamily: theme.mono, fontSize: 13, fill: theme.muted } });
        num.anchor.set(0.5);
        num.position.set(NUM_W / 2, ROW_H / 2);
        row.addChild(num);
        points.forEach((p, i) => {
            const t = new Text({ text: String(p), style: { fontFamily: theme.mono, fontSize: 15, fill: p === 0 ? theme.muted : theme.text } });
            t.anchor.set(0.5);
            t.position.set(NUM_W + this.colW * (i + 0.5), ROW_H / 2);
            row.addChild(t);
        });
        row.alpha = 0;
        this.scroll.content.addChild(row);
        tween(row, { alpha: 1 }, 250);
        this.scroll.refresh();
        this.scroll.scrollToBottom();
        this.updateTotals(true);
    }

    reset(): void {
        this.rounds.length = 0;
        for (const c of this.scroll.content.removeChildren()) c.destroy({ children: true });
        this.scroll.refresh();
        this.updateTotals();
    }

    private updateTotals(animate = false): void {
        const scores = this.scores;
        const best = this.rounds.length ? (this.highWins ? Math.max(...scores) : Math.min(...scores)) : null;
        const leaders = scores.map((s) => s === best);
        this.totals.forEach((t, i) => {
            t.text = String(scores[i]);
            t.style.fill = leaders[i] ? theme.accent : theme.text;
            if (animate) {
                t.scale.set(1.25);
                tween(t.scale, { x: 1, y: 1 }, 260, ease.outBack);
            }
        });
        const g = this.totalsBg.clear().rect(0, 0, this.w, 1).fill(theme.border);
        leaders.forEach((lead, i) => {
            if (lead) g.roundRect(NUM_W + this.colW * i + 4, 6, this.colW - 8, 32, 8).fill({ color: theme.accent, alpha: 0.15 });
        });
    }

    private drawFrame(): void {
        const h = this.layoutHeight;
        this.bg
            .clear()
            .roundRect(0, 0, this.w, h, 12)
            .fill(theme.panel)
            .stroke({ width: 1.5, color: theme.border, alignment: 1 })
            .rect(0, this.titleH + HEAD_H - 1, this.w, 1)
            .fill(theme.border);
    }
}
