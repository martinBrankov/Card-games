import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent, type FederatedWheelEvent } from 'pixi.js';
import { Control, type ControlCommands, type ControlConfig, type ControlOutput } from './base/Control';
import type { Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { mergeConfig, type DeepPartial } from './base/config';
import { SkinView, type SkinAsset, type StateLook } from './base/skin';
import { PressTracker, rootOf } from './base/PressTracker';
import type { ControlState, Theme } from './base/theme';

export interface DropdownItem {
    value: string;
    label: string;
    disabled?: boolean;
}

export type DropdownLook = ControlState | 'open';

export interface DropdownAssets {
    /** Closed box per state (+ 'open'). */
    header: Record<DropdownLook, StateLook>;
    /** Background of the open list. */
    list: SkinAsset;
    /** Row colors. */
    rowHover: number;
    rowPressed: number;
    rowSelected: number;
}

export interface DropdownConfig extends ControlConfig {
    texts: { placeholder: string };
    items: DropdownItem[];
    value: string | null;
    width: number;
    height: number;
    /** Rows visible before the list scrolls. */
    maxVisible: number;
    assets: DeepPartial<DropdownAssets>;
}

export interface DropdownCommands extends ControlCommands {
    setValue: string | null;
    setItems: DropdownItem[];
    open: void;
    close: void;
}

export interface DropdownOutput extends ControlOutput {
    change: string;
    open: void;
    close: void;
}

const DEFAULTS: DropdownConfig = {
    disabled: false,
    texts: { placeholder: 'Избери…' },
    items: [],
    value: null,
    width: 240,
    height: 48,
    maxVisible: 5,
    assets: {},
};

const ROW_H = 46;
const LIST_GAP = 6;
const DRAG_THRESHOLD = 6;

function themeAssets(theme: Theme): DropdownAssets {
    const box = (fill: number, border: number, width = 1.5) => ({ fill, border, borderWidth: width, radius: 10 });
    return {
        header: {
            normal: { background: box(theme.panel, theme.border), content: theme.text },
            hover: { background: box(theme.panelHover, theme.borderHover), content: theme.text },
            pressed: { background: box(theme.panelPressed, theme.borderHover), content: theme.text },
            disabled: { background: box(0x141b23, theme.disabledFill), content: theme.disabledText, alpha: 0.8 },
            open: { background: box(theme.panel, theme.accent, 2), content: theme.text },
        },
        list: { fill: theme.panel, border: theme.borderHover, borderWidth: 1.5, radius: 10, shadow: true },
        rowHover: theme.panelHover,
        rowPressed: theme.panelPressed,
        rowSelected: theme.accent,
    };
}

/** Select box. Opens a list (below, or above if no room); long lists scroll by drag / wheel. */
export class Dropdown extends Control<DropdownConfig, DropdownCommands, DropdownOutput> {
    private value: string | null;
    private isOpen = false;
    private openUp = false;

    private readonly skin: SkinView;
    private readonly labelText = new Text({ text: '' });
    private readonly chevron = new Graphics();

    // the open list lives in the overlay layer
    private blocker: Container | null = null;
    private list: Container | null = null;
    private listContent: Container | null = null;
    private scrollBar: Graphics | null = null;
    private readonly rowTrackers: PressTracker[] = [];
    private scrollY = 0;
    private maxScroll = 0;
    private drag: { startY: number; startScroll: number; moved: boolean } | null = null;

    constructor(settings?: Settings<DropdownConfig>, context?: ElementContext) {
        super('Dropdown', DEFAULTS, settings, context);
        this.value = this.config.value;
        this.skin = new SkinView(this.context.assets);
        this.labelText.anchor.set(0, 0.5);
        this.addChild(this.skin, this.labelText, this.chevron);
        this.registerCommands();
        this.ready();
    }

    get selected(): string | null {
        return this.value;
    }

    get opened(): boolean {
        return this.isOpen;
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.closeList();
        super.destroy(options);
    }

    // ---------------------------------------------------------------- commands

    private registerCommands(): void {
        this.onCommand('setValue', (v) => {
            this.value = v;
            this.render();
        });
        this.onCommand('setItems', (items) => {
            this.closeList();
            this.configure({ items });
        });
        this.onCommand('open', () => this.openList());
        this.onCommand('close', () => this.closeList());
    }

    protected override onTap(_e: FederatedPointerEvent): void {
        if (this.isOpen) this.closeList();
        else this.openList();
    }

    protected override setDisabled(disabled: boolean): void {
        if (disabled) this.closeList();
        super.setDisabled(disabled);
    }

    protected override onConfigure(): void {
        this.value = this.config.value ?? this.value;
    }

    // ---------------------------------------------------------------- header

    private assets(): DropdownAssets {
        return mergeConfig(themeAssets(this.context.theme), this.config.assets);
    }

    protected render(): void {
        const { width, height, items, texts } = this.config;
        const look = this.assets().header[this.isOpen ? 'open' : this.state];
        const item = items.find((i) => i.value === this.value);
        const theme = this.context.theme;

        this.skin.draw(look.background, width, height, 10);
        this.hitArea = new Rectangle(0, 0, width, height);

        this.labelText.style = { fontFamily: theme.font, fontSize: 17, fill: 0xffffff };
        this.labelText.text = item ? item.label : texts.placeholder;
        this.labelText.tint = item ? look.content : theme.muted;
        this.labelText.position.set(14, height / 2);
        while (this.labelText.width > width - 54 && this.labelText.text.length > 1) this.labelText.text = this.labelText.text.slice(0, -2) + '…';

        this.drawChevron(look);
        this.alpha = look.alpha ?? 1;
    }

    private drawChevron(look: StateLook): void {
        const { width, height } = this.config;
        const cx = width - 22;
        const cy = height / 2;
        const d = this.isOpen && this.openUp ? -1 : 1;
        const color = this.isOpen ? this.context.theme.accent : this.state === 'disabled' ? look.content : this.context.theme.muted;
        this.chevron.clear().poly([cx - 6, cy - 3 * d, cx + 6, cy - 3 * d, cx, cy + 4 * d]).fill(color);
    }

    // ---------------------------------------------------------------- list

    private openList(): void {
        if (this.isOpen || this.disabled) return;
        this.isOpen = true;
        this.buildList();
        this.render();
        this.notify('open');
    }

    private closeList(): void {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.rowTrackers.forEach((t) => t.destroy());
        this.rowTrackers.length = 0;
        this.blocker?.destroy();
        this.list?.destroy({ children: true });
        this.blocker = this.list = this.listContent = this.scrollBar = null;
        this.drag = null;
        if (!this.destroyed) {
            this.render();
            this.notify('close');
        }
    }

    private buildList(): void {
        const overlay = this.context.overlay ?? rootOf(this);
        const screen = this.context.screen ?? rootOf(this);
        const screenH = (screen.hitArea instanceof Rectangle ? screen.hitArea.height : 0) || window.innerHeight;
        const { width, items, maxVisible } = this.config;

        this.blocker = this.createBlocker();
        overlay.addChild(this.blocker);

        const listH = Math.min(items.length, maxVisible) * ROW_H + 8;
        this.maxScroll = Math.max(0, items.length * ROW_H - (listH - 8));
        const top = overlay.toLocal(this.toGlobal({ x: 0, y: 0 }));
        const below = top.y + this.config.height + LIST_GAP;
        const fitsBelow = below + listH <= screenH - 8 || top.y - LIST_GAP - listH < 8;
        this.openUp = !fitsBelow;

        const list = new Container({ label: 'DropdownList' });
        list.position.set(top.x, fitsBelow ? below : top.y - LIST_GAP - listH);
        list.eventMode = 'static';
        list.hitArea = new Rectangle(0, 0, width, listH);

        const bg = new SkinView(this.context.assets);
        bg.draw(this.assets().list, width, listH, 10);
        const mask = new Graphics().rect(2, 4, width - 4, listH - 8).fill(0xffffff);
        const content = new Container();
        content.mask = mask;
        list.addChild(bg, mask, content);
        items.forEach((item, i) => content.addChild(this.createRow(item, i)));

        if (this.maxScroll > 0) this.enableScrolling(list);
        overlay.addChild(list);
        this.list = list;
        this.listContent = content;

        const selected = items.findIndex((it) => it.value === this.value);
        this.scrollTo(selected >= 0 ? selected * ROW_H - (listH - 8) / 2 + ROW_H / 2 : 0);
    }

    /** Full-screen catcher behind the list: tap outside → close. */
    private createBlocker(): Container {
        const blocker = new Container({ label: 'DropdownBlocker' });
        blocker.eventMode = 'static';
        blocker.hitArea = new Rectangle(-1e5, -1e5, 2e5, 2e5);
        blocker.on('pointerdown', () => this.closeList());
        return blocker;
    }

    private createRow(item: DropdownItem, index: number): Container {
        const { width } = this.config;
        const assets = this.assets();
        const theme = this.context.theme;
        const selected = item.value === this.value;

        const row = new Container({ label: `DropdownItem:${item.label}` });
        row.y = 4 + index * ROW_H;
        row.eventMode = item.disabled ? 'none' : 'static';
        row.cursor = 'pointer';
        row.hitArea = new Rectangle(0, 0, width, ROW_H);

        const bg = new Graphics();
        const text = new Text({ text: item.label, style: { fontFamily: theme.font, fontSize: 17, fill: item.disabled ? theme.disabledText : selected ? assets.rowSelected : theme.text } });
        text.anchor.set(0, 0.5);
        text.position.set(16, ROW_H / 2);
        const check = new Graphics();
        if (selected) {
            const x = width - 26;
            const y = ROW_H / 2;
            check.moveTo(x - 6, y).lineTo(x - 1, y + 5).lineTo(x + 7, y - 5).stroke({ width: 2.5, color: assets.rowSelected, cap: 'round', join: 'round' });
        }
        row.addChild(bg, text, check);

        const drawBg = (s: ControlState) => {
            bg.clear();
            if (s === 'pressed') bg.rect(2, 0, width - 4, ROW_H).fill(assets.rowPressed);
            else if (s === 'hover') bg.rect(2, 0, width - 4, ROW_H).fill(assets.rowHover);
            else if (selected) bg.rect(2, 0, width - 4, ROW_H).fill({ color: assets.rowSelected, alpha: 0.12 });
        };
        const tracker = new PressTracker(row, {
            onChange: () => drawBg(this.drag?.moved ? 'normal' : tracker.state(!!item.disabled)),
            onRelease: (inside) => {
                if (inside && !this.drag?.moved && !item.disabled) this.pick(item.value);
            },
        });
        this.rowTrackers.push(tracker);
        drawBg('normal');
        return row;
    }

    private pick(value: string): void {
        const changed = value !== this.value;
        this.value = value;
        this.closeList();
        if (changed) this.notify('change', value);
    }

    // ---------------------------------------------------------------- scrolling

    private enableScrolling(list: Container): void {
        this.scrollBar = new Graphics();
        list.addChild(this.scrollBar);
        list.on('pointerdown', (e: FederatedPointerEvent) => (this.drag = { startY: e.global.y, startScroll: this.scrollY, moved: false }));
        list.on('globalpointermove', (e: FederatedPointerEvent) => {
            if (!this.drag) return;
            const dy = e.global.y - this.drag.startY;
            if (Math.abs(dy) > DRAG_THRESHOLD) this.drag.moved = true;
            if (this.drag.moved) this.scrollTo(this.drag.startScroll - dy);
        });
        const end = () => setTimeout(() => (this.drag = null), 0); // rows see `moved` first
        list.on('pointerup', end);
        list.on('pointerupoutside', end);
        list.on('wheel', (e: FederatedWheelEvent) => this.scrollTo(this.scrollY + e.deltaY));
    }

    private scrollTo(y: number): void {
        if (!this.listContent || !this.list) return;
        this.scrollY = Math.max(0, Math.min(this.maxScroll, y));
        this.listContent.y = -this.scrollY;
        if (!this.scrollBar || this.maxScroll <= 0) return;
        const listH = (this.list.hitArea as Rectangle).height;
        const trackH = listH - 16;
        const barH = Math.max(28, (trackH * (listH - 8)) / (listH - 8 + this.maxScroll));
        const barY = 8 + (trackH - barH) * (this.scrollY / this.maxScroll);
        this.scrollBar.clear().roundRect(this.config.width - 7, barY, 3, barH, 1.5).fill({ color: this.context.theme.muted, alpha: 0.7 });
    }
}
