import { Container, Graphics } from 'pixi.js';
import { Label, Panel, type FontKind, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** Points of the two teams in one round (one hand of Belot). */
export interface TeamRound {
    left: number;
    right: number;
}

export interface TeamScoreConfig {
    width: number;
    height: number;
    /** 'row': „НИЕ 72 : 58 ТЕ“ on one line; 'stacked': НИЕ and ТЕ on top, each team's score under its name. */
    layout: 'row' | 'stacked';
    /** Tap the plate to open a column with the points of every round (sent with `addRound`). */
    expandable: boolean;
    /**
     * `rounds`: line under the plate (tap it to open the column): `{n}` = number of rounds,
     * `{left}` / `{right}` = the points of the rounds so far (`setRoundsTotal`, else their sum).
     */
    /** `current`: line under the closed plate while `setCurrent` has a value (`{left}`, `{right}`). */
    texts: { left: string; right: string; detail: string; rounds: string; current: string };
    /** `list`: background of the open column (default: the plate's). */
    assets: { background: SkinAsset; list: SkinAsset | null };
    font: FontKind;
    labelColor: number;
    valueColor: number;
    /** Height of one round in the open column. */
    rowHeight: number;
    /** Most rounds shown in the column (the newest). */
    maxRows: number;
}

export interface TeamScoreCommands {
    setScore: { left: number; right: number };
    /** Small line under the plate (e.g. the contract). */
    setDetail: string;
    /** One more round in the column. */
    addRound: TeamRound;
    /** A new match: no rounds. */
    clearRounds: void;
    /** Points of the rounds so far as the rules count them (default: the sum of the rounds). */
    setRoundsTotal: TeamRound;
    /** The round being played now (shown under the closed plate); null = none. */
    setCurrent: TeamRound | null;
    /** Open / close the column. */
    setExpanded: boolean;
}

export interface TeamScoreOutput {
    /** The column was opened (true) or closed by a tap. */
    expanded: boolean;
}

/** Label and score text size as a part of the plate's height (13 / 21 pt on a 40 pt plate). */
const LABEL_RATIO = 13 / 40;
const VALUE_RATIO = 21 / 40;
/** Stacked: names and scores as a part of the plate's height. */
const STACKED_LABEL_RATIO = 0.29;
const STACKED_VALUE_RATIO = 0.43;
/** Where the two columns are, as a part of the width (stacked plate and round list). */
const COLUMN = 0.27;
/** Room kept between the score and НИЕ / ТЕ. */
const VALUE_GAP = 4;
const LINE_SIZE = 11;
const LINE_GAP = 3;
const LIST_PAD = 6;
const GLASS_LIST_HEIGHT = 174;

const DEFAULTS: TeamScoreConfig = {
    width: 150,
    height: 40,
    layout: 'row',
    expandable: false,
    texts: { left: 'НИЕ', right: 'ТЕ', detail: '', rounds: '{n}', current: '{left} : {right}' },
    assets: { background: { fill: 0x10241a, border: 0xc9a24b, borderWidth: 2, radius: 12 }, list: null },
    font: 'serif',
    labelColor: 0xfafbfc,
    valueColor: 0xffcb62,
    rowHeight: 17,
    maxRows: 12,
};

interface RoundRow {
    number: Label;
    left: Label;
    right: Label;
}

/**
 * Two-team score plate, with an optional line under it. Origin = top-left.
 * - 'row': „НИЕ 72 : 58 ТЕ“; 'stacked': НИЕ / ТЕ on top, the scores under them.
 * - expandable: closed it shows the totals and „{n} игри ▾“; a tap opens a column with every
 *   round's points of the current match (`addRound`, `clearRounds`).
 */
export class TeamScore extends Component<TeamScoreConfig, TeamScoreCommands, TeamScoreOutput> {
    private readonly plate: Panel;
    private readonly left: Label;
    private readonly right: Label;
    private readonly value: Label;
    private readonly leftValue: Label;
    private readonly rightValue: Label;
    private readonly toggle: Label;
    private readonly detail: Label;
    private readonly divider = new Graphics();
    private readonly list = new Container({ label: 'rounds' });
    private readonly listPlate?: Panel;
    private readonly rows: RoundRow[] = [];
    private score = { left: 0, right: 0 };
    private rounds: TeamRound[] = [];
    private roundsTotal: TeamRound | null = null;
    private current: TeamRound | null = null;
    private expanded = false;

    constructor(settings?: Settings<TeamScoreConfig>, context?: ComponentContext) {
        super('TeamScore', DEFAULTS, settings, context);
        const { font, labelColor, valueColor } = this.config;
        const label = (color: number, anchorX: number, anchorY = 0.5) => this.make(Label, { size: 13, weight: '700', font, color, anchorX, anchorY });
        this.plate = this.make(Panel, { control: true, background: this.config.assets.background, width: this.config.width, height: this.config.height });
        this.left = label(this.uiLook.glass ? this.frost.ink : labelColor, 0);
        this.right = label(this.uiLook.glass ? this.frost.ink : labelColor, 1);
        this.value = label(this.uiLook.glass ? this.frost.ink : valueColor, 0.5);
        this.leftValue = label(this.uiLook.glass ? this.frost.ink : valueColor, 0.5);
        this.rightValue = label(this.uiLook.glass ? this.frost.ink : valueColor, 0.5);
        this.toggle = label(labelColor, 0.5, 0);
        this.detail = label(this.uiLook.glass && this.config.expandable ? this.frost.ink : labelColor, 0.5, 0);
        if (!this.uiLook.glass) {
            this.listPlate = this.make(Panel, { background: this.config.assets.list ?? this.config.assets.background, width: this.config.width, height: 10 });
            this.list.addChild(this.listPlate);
        }
        this.addChild(this.plate, this.divider, this.left, this.right, this.value, this.leftValue, this.rightValue, this.list, this.toggle, this.detail);
        this.on('pointertap', () => this.setExpanded(!this.expanded, true));

        this.onCommand('setScore', (score) => this.setScore(score));
        this.onCommand('setDetail', (detail) => this.configure({ texts: { detail } }));
        this.onCommand('addRound', (round) => this.addRound(round));
        this.onCommand('clearRounds', () => this.clearRounds());
        this.onCommand('setRoundsTotal', (total) => {
            this.roundsTotal = total;
            this.render();
        });
        this.onCommand('setCurrent', (current) => {
            this.current = current;
            this.render();
        });
        this.onCommand('setExpanded', (open) => this.setExpanded(open, false));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    /** The plate only: the line and the open column hang below it. */
    get layoutHeight(): number {
        return this.config.height;
    }

    private setScore(score: { left: number; right: number }): void {
        this.score = score;
        this.render();
    }

    private addRound(round: TeamRound): void {
        this.rounds.push(round);
        this.render();
    }

    private clearRounds(): void {
        this.rounds = [];
        this.roundsTotal = null;
        this.expanded = false;
        this.render();
    }

    private setExpanded(open: boolean, byTap: boolean): void {
        const next = open && this.config.expandable && this.rounds.length > 0;
        if (next === this.expanded) return;
        this.expanded = next;
        this.render();
        if (byTap) this.notify('expanded', next);
    }

    protected render(): void {
        const { width, height, texts, layout, expandable, labelColor } = this.config;
        const footer = layout === 'stacked' && expandable && !this.expanded && (this.rounds.length || this.current !== null);
        const glassScore = this.uiLook.glass && expandable;
        const listBottom = this.expanded ? this.renderList(height + LINE_GAP) : height + LINE_GAP;
        const footerHeight = LINE_SIZE + 9;
        let plateHeight = height + (footer ? footerHeight : 0);
        if (glassScore) {
            if (this.expanded) plateHeight = listBottom - LINE_GAP + footerHeight;
            if (texts.detail) plateHeight += 18;
        }
        this.tell(this.plate, 'setSize', { width, height: plateHeight });
        this.divider.clear();
        if (layout === 'stacked') {
            this.divider.moveTo(width / 2, 10).lineTo(width / 2, height - 8);
            if (footer || (glassScore && this.expanded)) this.divider.moveTo(14, height).lineTo(width - 14, height);
            if (glassScore && this.expanded) this.divider.moveTo(14, listBottom - LINE_GAP).lineTo(width - 14, listBottom - LINE_GAP);
            this.divider.stroke({ width: 1, color: 0xffffff, alpha: 0.35 });
        }
        this.tell(this.left, 'setText', texts.left);
        this.tell(this.right, 'setText', texts.right);
        if (layout === 'stacked') this.renderStacked();
        else this.renderRow();

        this.eventMode = expandable ? 'static' : 'none';
        this.cursor = expandable ? 'pointer' : 'default';
        let y = listBottom;
        this.list.visible = this.expanded;
        // closed: the round being played; open: the rounds so far (and ▴ to close)
        const showCurrent = !this.expanded && this.current !== null;
        const showLine = expandable && (this.rounds.length > 0 || showCurrent);
        this.toggle.visible = showLine;
        if (showLine) {
            const line = showCurrent ? fill(texts.current, this.current!) : this.roundsLine(texts.rounds);
            const arrow = this.rounds.length ? (this.expanded ? ' ▴' : ' ▾') : '';
            this.tell(this.toggle, 'setText', `${line}${arrow}`);
            this.tell(this.toggle, 'setSize', LINE_SIZE);
            this.tell(this.toggle, 'setColor', glassScore ? this.frost.ink : labelColor);
            this.toggle.position.set(width / 2, y);
            y += LINE_SIZE + LINE_GAP + 2;
        }
        this.tell(this.detail, 'setText', texts.detail);
        this.tell(this.detail, 'setSize', 12);
        this.detail.position.set(width / 2, y);
        if (glassScore && texts.detail) fit(this.detail, width - 12);
    }

    /** The line under the plate with `{n}`, `{left}`, `{right}` filled in. */
    private roundsLine(template: string): string {
        const total = this.roundsTotal ?? this.rounds.reduce((sum, r) => ({ left: sum.left + r.left, right: sum.right + r.right }), { left: 0, right: 0 });
        return fill(template.replace('{n}', String(this.rounds.length)), total);
    }

    /** „НИЕ 72 : 58 ТЕ“ on one line; the score shrinks to the room between the names. */
    private renderRow(): void {
        const { width, height } = this.config;
        const middle = height / 2;
        const pad = Math.round(height * 0.38);
        this.leftValue.visible = this.rightValue.visible = false;
        this.value.visible = true;
        this.tell(this.value, 'setText', `${this.score.left} : ${this.score.right}`);
        this.tell(this.left, 'setSize', Math.round(height * LABEL_RATIO));
        this.tell(this.right, 'setSize', Math.round(height * LABEL_RATIO));
        this.tell(this.value, 'setSize', Math.round(height * VALUE_RATIO));
        this.left.position.set(pad, middle);
        this.right.position.set(width - pad, middle);
        this.value.position.set(width / 2, middle);
        fit(this.value, width - 2 * pad - this.left.width - this.right.width - VALUE_GAP * 2);
    }

    /** НИЕ and ТЕ on top, each team's score under its name, a divider between. */
    private renderStacked(): void {
        const { width, height } = this.config;
        const top = height * 0.3;
        const bottom = height * 0.68;
        const columns = [width * COLUMN, width * (1 - COLUMN)];
        this.leftValue.visible = this.rightValue.visible = true;
        this.value.visible = false;
        for (const name of [this.left, this.right]) this.tell(name, 'setSize', Math.round(height * STACKED_LABEL_RATIO));
        for (const score of [this.leftValue, this.rightValue, this.value]) this.tell(score, 'setSize', Math.round(height * STACKED_VALUE_RATIO));
        this.tell(this.leftValue, 'setText', String(this.score.left));
        this.tell(this.rightValue, 'setText', String(this.score.right));
        this.tell(this.value, 'setText', ':');
        this.left.position.set(columns[0] - this.left.width / 2, top);
        this.right.position.set(columns[1] + this.right.width / 2, top);
        this.leftValue.position.set(columns[0], bottom);
        this.rightValue.position.set(columns[1], bottom);
        this.value.position.set(width / 2, bottom);
        for (const score of [this.leftValue, this.rightValue]) fit(score, width * (0.5 - COLUMN) * 1.6);
    }

    /** The open column: one line per round (newest last), under the plate. Returns the y under it. */
    private renderList(top: number): number {
        const { width, maxRows, font, labelColor, valueColor } = this.config;
        const shown = this.rounds.slice(-maxRows);
        // Keep a full history above the east player's cards, including the contract line.
        const pad = this.uiLook.glass ? 4 : LIST_PAD;
        const rowHeight = this.uiLook.glass ? Math.min(this.config.rowHeight, (GLASS_LIST_HEIGHT - 2 * pad) / shown.length) : this.config.rowHeight;
        const first = this.rounds.length - shown.length;
        while (this.rows.length < shown.length) {
            const label = (color: number, anchorX: number) => this.make(Label, { size: 13, weight: '700', font, color, anchorX, anchorY: 0.5 });
            const row = {
                number: label(this.uiLook.glass ? this.frost.ink : labelColor, this.uiLook.glass ? 0.5 : 0),
                left: label(this.uiLook.glass ? this.frost.ink : valueColor, 0.5),
                right: label(this.uiLook.glass ? this.frost.ink : valueColor, 0.5),
            };
            if (this.uiLook.glass) row.number.alpha = 0.65;
            this.list.addChild(row.number, row.left, row.right);
            this.rows.push(row);
        }
        const height = shown.length * rowHeight + pad * 2;
        this.list.position.set(0, top);
        if (this.listPlate) this.tell(this.listPlate, 'setSize', { width, height });
        this.rows.forEach((row, i) => {
            const round = shown[i];
            for (const label of [row.number, row.left, row.right]) label.visible = !!round;
            if (!round) return;
            const y = pad + rowHeight * (i + 0.5);
            this.tell(row.number, 'setText', this.uiLook.glass ? '#' + (first + i + 1) : `${first + i + 1}.`);
            this.tell(row.number, 'setSize', this.uiLook.glass ? 10 : LINE_SIZE);
            this.tell(row.left, 'setText', String(round.left));
            this.tell(row.right, 'setText', String(round.right));
            row.number.position.set(this.uiLook.glass ? width / 2 : LIST_PAD, y);
            row.left.position.set(width * COLUMN, y);
            row.right.position.set(width * (1 - COLUMN), y);
        });
        return top + height + LINE_GAP;
    }
}

/** `{left}` / `{right}` of a text template. */
function fill(template: string, round: TeamRound): string {
    return template.replace('{left}', String(round.left)).replace('{right}', String(round.right));
}

/** Scale a label down until it is at most `room` wide. */
function fit(label: Label, room: number): void {
    label.scale.set(1);
    if (room > 0 && label.width > room) label.scale.set(room / label.width);
}
