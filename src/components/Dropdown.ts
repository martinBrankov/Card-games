import {
    Container,
    Graphics,
    Rectangle,
    Text,
    type FederatedPointerEvent,
    type FederatedWheelEvent,
} from 'pixi.js';
import { PressTracker, rootOf } from './interaction';
import { theme, type ControlState } from './theme';

export interface DropdownItem<V> {
    value: V;
    label: string;
    disabled?: boolean;
}

export interface DropdownOptions<V> {
    items: DropdownItem<V>[];
    value?: V;
    placeholder?: string;
    /** Default 240. */
    width?: number;
    /** Default 48. */
    height?: number;
    /** Rows visible before the list scrolls. Default 5. */
    maxVisible?: number;
    disabled?: boolean;
    /** Where the open list is drawn (should be above everything). Default: the top-level stage. */
    overlay?: Container;
    onChange?: (value: V, dropdown: Dropdown<V>) => void;
}

export type DropdownState = ControlState | 'open';

const ROW_H = 46;
const LIST_GAP = 6;

/**
 * Select box. Tap to open a list (below, or above if there is no room),
 * tap an item to pick it, tap outside to close. Long lists scroll by drag or mouse wheel.
 */
export class Dropdown<V = string> extends Container {
    onChange?: (value: V, dropdown: Dropdown<V>) => void;

    private readonly items: DropdownItem<V>[];
    private _value: V | undefined;
    private _disabled: boolean;
    private _open = false;
    private _state: DropdownState = 'normal';

    private readonly w: number;
    private readonly h: number;
    private readonly maxVisible: number;
    private readonly placeholder: string;
    private readonly overlayOption?: Container;

    private readonly bg = new Graphics();
    private readonly labelText: Text;
    private readonly chevron = new Graphics();
    private readonly tracker: PressTracker;

    // open list
    private blocker: Container | null = null;
    private list: Container | null = null;
    private listContent: Container | null = null;
    private scrollBar: Graphics | null = null;
    private scrollY = 0;
    private maxScroll = 0;
    private dragStartY = 0;
    private dragStartScroll = 0;
    private dragging = false;
    private dragMoved = false;
    private openUp = false;

    constructor(options: DropdownOptions<V>) {
        super({ label: 'Dropdown' });
        this.items = options.items;
        this._value = options.value;
        this._disabled = options.disabled ?? false;
        this.w = options.width ?? 240;
        this.h = options.height ?? 48;
        this.maxVisible = options.maxVisible ?? 5;
        this.placeholder = options.placeholder ?? 'Избери…';
        this.overlayOption = options.overlay;
        this.onChange = options.onChange;

        this.labelText = new Text({ text: '', style: { fontFamily: theme.font, fontSize: 17, fill: theme.text } });
        this.labelText.anchor.set(0, 0.5);
        this.labelText.position.set(14, this.h / 2);
        this.addChild(this.bg, this.labelText, this.chevron);

        this.hitArea = new Rectangle(0, 0, this.w, this.h);
        this.tracker = new PressTracker(this, {
            onChange: () => this.refresh(),
            onRelease: (inside) => inside && (this._open ? this.close() : this.open()),
        });

        this.applyInteractivity();
        this.refresh(true);
    }

    /** Height for layout (ignores halos / shadows). */
    get layoutHeight(): number {
        return this.h;
    }

    get value(): V | undefined {
        return this._value;
    }

    /** Select from code (no onChange). */
    set value(v: V | undefined) {
        this._value = v;
        this.refresh(true);
    }

    get selectedItem(): DropdownItem<V> | undefined {
        return this.items.find((i) => i.value === this._value);
    }

    get isOpen(): boolean {
        return this._open;
    }

    get disabled(): boolean {
        return this._disabled;
    }

    set disabled(v: boolean) {
        this._disabled = v;
        if (v) this.close();
        this.applyInteractivity();
        this.refresh(true);
    }

    get state(): DropdownState {
        return this._state;
    }

    open(): void {
        if (this._open || this._disabled) return;
        this._open = true;
        this.buildList();
        this.refresh(true);
    }

    close(): void {
        if (!this._open) return;
        this._open = false;
        this.blocker?.destroy();
        this.list?.destroy({ children: true });
        this.blocker = this.list = this.listContent = this.scrollBar = null;
        this.dragging = false;
        if (!this.destroyed) this.refresh(true);
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.close();
        this.tracker.destroy();
        super.destroy(options);
    }

    // ---------------------------------------------------------------- header

    private applyInteractivity(): void {
        this.eventMode = this._disabled ? 'none' : 'static';
        this.cursor = this._disabled ? 'default' : 'pointer';
        if (this._disabled) this.tracker?.reset();
    }

    private refresh(force = false): void {
        const s: DropdownState = this._disabled ? 'disabled' : this._open ? 'open' : this.tracker.state(false);
        if (!force && s === this._state) return;
        this._state = s;
        this.drawHeader();
    }

    private drawHeader(): void {
        const s = this._state;
        const disabled = s === 'disabled';
        const fill = disabled ? 0x141b23 : s === 'pressed' ? theme.panelPressed : s === 'hover' ? theme.panelHover : theme.panel;
        const border = s === 'open' ? theme.accent : s === 'hover' || s === 'pressed' ? theme.borderHover : disabled ? theme.disabledFill : theme.border;

        this.bg
            .clear()
            .roundRect(0, 0, this.w, this.h, 10)
            .fill(fill)
            .stroke({ width: s === 'open' ? 2 : 1.5, color: border, alignment: 1 });

        const item = this.selectedItem;
        this.labelText.text = item ? item.label : this.placeholder;
        this.labelText.style.fill = disabled ? theme.disabledText : item ? theme.text : theme.muted;
        // keep long labels inside the box
        const maxW = this.w - 14 - 40;
        while (this.labelText.width > maxW && this.labelText.text.length > 1) {
            this.labelText.text = this.labelText.text.slice(0, -2) + '…';
        }

        const cx = this.w - 22;
        const cy = this.h / 2;
        const d = s === 'open' && this.openUp ? -1 : 1;
        this.chevron
            .clear()
            .poly([cx - 6, cy - 3 * d, cx + 6, cy - 3 * d, cx, cy + 4 * d])
            .fill(disabled ? theme.disabledText : s === 'open' ? theme.accent : theme.muted);

        this.alpha = disabled ? 0.8 : 1;
    }

    // ---------------------------------------------------------------- list

    private buildList(): void {
        const overlay = this.overlayOption ?? rootOf(this);
        const screenH = (overlay.hitArea instanceof Rectangle ? overlay.hitArea.height : 0) || window.innerHeight;

        // Full-screen catcher behind the list: tap outside → close
        const blocker = new Container({ label: 'DropdownBlocker' });
        blocker.eventMode = 'static';
        blocker.hitArea = new Rectangle(-1e5, -1e5, 2e5, 2e5);
        blocker.on('pointerdown', () => this.close());
        overlay.addChild(blocker);
        this.blocker = blocker;

        const visible = Math.min(this.items.length, this.maxVisible);
        const listH = visible * ROW_H + 8;
        const contentH = this.items.length * ROW_H;
        this.maxScroll = Math.max(0, contentH - (listH - 8));

        // Below if it fits, otherwise above
        const top = overlay.toLocal(this.toGlobal({ x: 0, y: 0 }));
        const below = top.y + this.h + LIST_GAP;
        const y = below + listH <= screenH - 8 || top.y - LIST_GAP - listH < 8 ? below : top.y - LIST_GAP - listH;
        this.openUp = y < top.y;

        const list = new Container({ label: 'DropdownList' });
        list.position.set(top.x, y);
        list.eventMode = 'static';
        list.hitArea = new Rectangle(0, 0, this.w, listH);

        const panel = new Graphics()
            .roundRect(0, 4, this.w, listH, 10)
            .fill({ color: 0x000000, alpha: 0.4 })
            .roundRect(0, 0, this.w, listH, 10)
            .fill(theme.panel)
            .stroke({ width: 1.5, color: theme.borderHover, alignment: 1 });
        const mask = new Graphics().rect(2, 4, this.w - 4, listH - 8).fill(0xffffff);
        const content = new Container();
        content.mask = mask;
        list.addChild(panel, mask, content);

        this.items.forEach((item, i) => content.addChild(this.makeRow(item, i)));

        if (this.maxScroll > 0) {
            this.scrollBar = new Graphics();
            list.addChild(this.scrollBar);
            list.on('pointerdown', this.listDown, this);
            list.on('globalpointermove', this.listMove, this);
            list.on('pointerup', this.listUp, this);
            list.on('pointerupoutside', this.listUp, this);
            list.on('wheel', (e: FederatedWheelEvent) => this.scrollTo(this.scrollY + e.deltaY));
        }

        overlay.addChild(list);
        this.list = list;
        this.listContent = content;

        // Scroll so the selected item is visible
        const sel = this.items.findIndex((it) => it.value === this._value);
        this.scrollTo(sel >= 0 ? sel * ROW_H - (listH - 8) / 2 + ROW_H / 2 : 0);
    }

    private makeRow(item: DropdownItem<V>, index: number): Container {
        const row = new Container({ label: `DropdownItem:${item.label}` });
        row.y = 4 + index * ROW_H;
        const bg = new Graphics();
        const text = new Text({ text: item.label, style: { fontFamily: theme.font, fontSize: 17, fill: theme.text } });
        text.anchor.set(0, 0.5);
        text.position.set(16, ROW_H / 2);
        const check = new Graphics();
        row.addChild(bg, text, check);

        const selected = item.value === this._value;
        row.eventMode = item.disabled ? 'none' : 'static';
        row.cursor = 'pointer';
        row.hitArea = new Rectangle(0, 0, this.w, ROW_H);

        const draw = (s: ControlState) => {
            bg.clear();
            if (s === 'pressed') bg.rect(2, 0, this.w - 4, ROW_H).fill(theme.panelPressed);
            else if (s === 'hover') bg.rect(2, 0, this.w - 4, ROW_H).fill(theme.panelHover);
            else if (selected) bg.rect(2, 0, this.w - 4, ROW_H).fill({ color: theme.accent, alpha: 0.12 });
            text.style.fill = item.disabled ? theme.disabledText : selected ? theme.accent : theme.text;
            check.clear();
            if (selected) {
                const x = this.w - 26;
                const y = ROW_H / 2;
                check.moveTo(x - 6, y).lineTo(x - 1, y + 5).lineTo(x + 7, y - 5).stroke({ width: 2.5, color: theme.accent, cap: 'round', join: 'round' });
            }
        };

        const tracker = new PressTracker(row, {
            onChange: () => draw(this.dragMoved ? 'normal' : tracker.state(!!item.disabled)),
            onRelease: (inside) => {
                if (!inside || this.dragMoved || item.disabled) return;
                const changed = item.value !== this._value;
                this._value = item.value;
                this.close();
                if (changed) this.onChange?.(item.value, this);
            },
        });
        draw(item.disabled ? 'disabled' : 'normal');
        return row;
    }

    // ---------------------------------------------------------------- scrolling

    private listDown(e: FederatedPointerEvent): void {
        this.dragging = true;
        this.dragMoved = false;
        this.dragStartY = e.global.y;
        this.dragStartScroll = this.scrollY;
    }

    private listMove(e: FederatedPointerEvent): void {
        if (!this.dragging) return;
        const dy = e.global.y - this.dragStartY;
        if (Math.abs(dy) > 6) this.dragMoved = true;
        if (this.dragMoved) this.scrollTo(this.dragStartScroll - dy);
    }

    private listUp(): void {
        this.dragging = false;
        // let the row's release handler see dragMoved first, then reset
        setTimeout(() => (this.dragMoved = false), 0);
    }

    private scrollTo(y: number): void {
        if (!this.listContent || !this.list) return;
        this.scrollY = Math.max(0, Math.min(this.maxScroll, y));
        this.listContent.y = -this.scrollY;

        if (this.scrollBar && this.maxScroll > 0) {
            const listH = (this.list.hitArea as Rectangle).height;
            const trackH = listH - 16;
            const barH = Math.max(28, (trackH * (listH - 8)) / (listH - 8 + this.maxScroll));
            const barY = 8 + (trackH - barH) * (this.scrollY / this.maxScroll);
            this.scrollBar.clear().roundRect(this.w - 7, barY, 3, barH, 1.5).fill({ color: theme.muted, alpha: 0.7 });
        }
    }
}
