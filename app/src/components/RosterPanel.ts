import { Container, Graphics, NineSliceSprite } from 'pixi.js';
import { Label, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** A row of the panel: one text per column; `color` for the whole row, `strong` for the player's own. */
export interface RosterRow {
    cells: string[];
    color?: number;
    strong?: boolean;
}

export interface RosterPanelConfig {
    width: number;
    /** Rows shown (the panel's height follows). */
    rows: number;
    rowHeight: number;
    /** Each column's share of the width and its alignment. */
    columns: { share: number; align: 'left' | 'center' | 'right' }[];
    texts: { title: string; empty: string };
    fontSize: number;
    assets: {
        /** The panel picture (9-sliced with `slice`, texture points, drawn `scale` px per point); null = drawn. */
        panel: string | null;
        slice: [number, number, number, number];
        scale: number;
        /** Space inside the frame, px. */
        padding: [number, number];
        text: number;
        title: number;
        back: number;
        edge: number;
    };
}

export interface RosterPanelCommands {
    setRows: RosterRow[];
    setTitle: string;
}

export type RosterPanelOutput = object;

const DEFAULTS: RosterPanelConfig = {
    width: 360,
    rows: 5,
    rowHeight: 22,
    columns: [
        { share: 0.42, align: 'left' },
        { share: 0.22, align: 'right' },
        { share: 0.36, align: 'right' },
    ],
    texts: { title: '', empty: '' },
    fontSize: 14,
    assets: { panel: null, slice: [40, 40, 40, 40], scale: 0.5, padding: [18, 12], text: 0xf3e6c4, title: 0xffd36a, back: 0x0c1430, edge: 0xc9a24b },
};

/**
 * A framed list of who is in the room (Полет): a title, then one row per player with columns (name, bet,
 * result). The player's own row is bold; a row can have its own colour (won green, lost red). Rows that do
 * not fit are left out. Origin = top-left.
 */
export class RosterPanel extends Component<RosterPanelConfig, RosterPanelCommands, RosterPanelOutput> {
    private readonly back = new Graphics();
    private panel: NineSliceSprite | null = null;
    private readonly content = new Container({ label: 'rows' });
    private rowsNow: RosterRow[] = [];

    constructor(settings?: Settings<RosterPanelConfig>, context?: ComponentContext) {
        super('RosterPanel', DEFAULTS, settings, context);
        this.addChild(this.back, this.content);
        this.onCommand('setRows', (rows) => {
            this.rowsNow = rows;
            this.drawRows();
        });
        this.onCommand('setTitle', (title) => this.configure({ texts: { title } }));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        const { rows, rowHeight, assets } = this.config;
        return assets.padding[1] * 2 + rowHeight * (rows + 1);
    }

    protected render(): void {
        const { width, assets } = this.config;
        const height = this.layoutHeight;
        this.panel?.destroy();
        this.panel = null;
        this.back.clear();
        const texture = this.loadedTexture(assets.panel);
        if (texture) {
            const [l, t, r, b] = assets.slice;
            const panel = new NineSliceSprite({ texture, leftWidth: l, topHeight: t, rightWidth: r, bottomHeight: b });
            panel.width = width / assets.scale;
            panel.height = height / assets.scale;
            panel.scale.set(assets.scale);
            this.addChildAt(panel, 0);
            this.panel = panel;
        } else {
            this.back.roundRect(0, 0, width, height, 12).fill({ color: assets.back, alpha: 0.92 }).stroke({ color: assets.edge, width: 2 });
        }
        this.drawRows();
    }

    private drawRows(): void {
        for (const child of this.content.removeChildren()) child.destroy({ children: true });
        const { width, rows, rowHeight, columns, texts, fontSize, assets } = this.config;
        const [px, py] = assets.padding;
        const inner = width - px * 2;
        const put = (text: string, column: number, y: number, color: number, weight: '600' | '800') => {
            let x = px;
            for (let c = 0; c < column; c++) x += columns[c].share * inner;
            const w = columns[column]?.share * inner;
            const align = columns[column]?.align ?? 'left';
            const label = this.make(Label, { texts: { text }, size: fontSize, weight, font: 'serif', color, anchorX: align === 'left' ? 0 : align === 'right' ? 1 : 0.5, anchorY: 0.5, maxWidth: w - 4 });
            label.position.set(align === 'left' ? x : align === 'right' ? x + w : x + w / 2, y);
            this.content.addChild(label);
        };
        const title = this.make(Label, { texts: { text: texts.title }, size: fontSize * 1.05, weight: '800', font: 'serif', color: assets.title, anchorX: 0.5, anchorY: 0.5 });
        title.position.set(width / 2, py + rowHeight / 2);
        this.content.addChild(title);
        const shown = this.rowsNow.slice(0, rows);
        if (!shown.length && texts.empty) put(texts.empty, 0, py + rowHeight * 1.5, assets.text, '600');
        shown.forEach((row, i) => {
            const y = py + rowHeight * (i + 1.5);
            if (row.strong) this.content.addChildAt(new Graphics().roundRect(px - 6, y - rowHeight / 2 + 1, inner + 12, rowHeight - 2, 6).fill({ color: 0xffffff, alpha: 0.08 }), 0);
            row.cells.forEach((text, c) => put(text, c, y, row.color ?? assets.text, row.strong ? '800' : '600'));
        });
    }
}
