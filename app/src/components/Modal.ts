import { Container, Graphics, Rectangle, Sprite } from 'pixi.js';
import { Button, Label, Panel, ScrollView, ease, sizeOf, tween, type ButtonAssets, type ButtonVariant, type DeepPartial, type FontKind, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface ModalButton {
    label: string;
    /** Value sent with `close` when this button is pressed. */
    value: string;
    variant?: ButtonVariant;
    /** Outlined look (e.g. "Cancel"). */
    secondary?: boolean;
    /** Shown but can not be pressed (e.g. a locked level). */
    disabled?: boolean;
    /** Own looks per state (e.g. images). */
    assets?: DeepPartial<ButtonAssets>;
    glyph?: string;
}

export interface ModalConfig {
    texts: { title: string; message: string };
    buttons: ModalButton[];
    /** A run's progress or final scores. The heading and actions remain visible when these lines scroll. */
    summary?: { caption?: string; lines: string[]; stars?: number; progress?: { label: string; count: number; total: number; elapsed: number } };
    /** Optional local rules page, without closing or restarting the game. */
    rulesText?: string;
    /** Any display object shown under the message (form fields…). */
    content: Container | null;
    /** Value sent when tapping outside. null = outside taps do nothing. */
    dismissValue: string | null;
    /** Dialog width; null = min(340, screen − 32). */
    width: number | null;
    /** 'top' leaves room for the on-screen keyboard. */
    position: 'center' | 'top';
    /** Buttons side by side, or one under the other (menus). */
    buttonLayout: 'row' | 'column' | 'grid';
    font: FontKind;
    /** Title and message color; null = theme colors. */
    textColor: number | null;
    assets: { dialog: SkinAsset | null; dim: number };
}

export interface ModalCommands {
    setScreen: { width: number; height: number; topInset?: number };
    /** Close with a value. */
    close: string;
}

export interface ModalOutput {
    /** The dialog closed with this value. */
    close: string;
    /** Fade-out finished – safe to destroy. */
    closed: void;
}

const DEFAULTS: ModalConfig = {
    texts: { title: '', message: '' },
    buttons: [],
    content: null,
    dismissValue: null,
    width: null,
    position: 'center',
    buttonLayout: 'row',
    font: 'ui',
    textColor: null,
    assets: { dialog: null, dim: 0.55 },
};

const PAD = 20;
const BUTTON_H = 48;
const BUTTON_GAP = 10;

/** Dialog over a dimmed screen: title, message, optional content and buttons. */
export class Modal extends Component<ModalConfig, ModalCommands, ModalOutput> {
    private readonly backdrop = new Graphics();
    private readonly dialog = new Container({ label: 'ModalDialog' });
    private dialogH = 0;
    private topInset = 0;
    private screenW = 0;
    private screenH = 0;
    private closing = false;
    private scroll: ScrollView | null = null;

    constructor(settings?: Settings<ModalConfig>, context?: ComponentContext) {
        super('Modal', DEFAULTS, settings, context);
        this.backdrop.eventMode = 'static';
        this.backdrop.on('pointertap', () => this.config.dismissValue !== null && this.close(this.config.dismissValue));
        this.dialog.eventMode = 'static'; // taps on the dialog don't reach the backdrop
        this.addChild(this.backdrop, this.dialog);

        this.onCommand('setScreen', ({ width, height, topInset = 0 }) => this.setScreen(width, height, topInset));
        this.onCommand('close', (value) => this.close(value));
    }

    protected render(): void {
        this.buildDialog();
        this.place();
    }

    private setScreen(width: number, height: number, topInset: number): void {
        const first = this.screenW === 0;
        if (width <= 0 || height <= 0 || (this.screenW === width && this.screenH === height && this.topInset === topInset)) return;
        this.topInset = topInset;
        this.screenW = width;
        this.screenH = height;
        this.render();
        if (first) this.animateIn();
    }

    private returnedToMenu = false;
    private readingRules = false;

    private get rulesPage(): ModalButton | undefined {
        return this.readingRules || (!this.returnedToMenu && this.config.texts.message && !this.config.content)
            ? this.config.buttons.find(b => b.value.toLowerCase() === 'rules') : undefined;
    }

    private close(value: string): void {
        if (this.closing) return;
        if (value === 'rules' && this.config.rulesText && !this.readingRules) {
            this.readingRules = true;
            this.scroll = null;
            this.render();
            if (this.uiLook.table) this.animateIn();
            return;
        }
        if (this.rulesPage) {
            this.readingRules = false;
            this.returnedToMenu = true;
            this.scroll = null;
            this.render();
            if (this.uiLook.table) this.animateIn();
            return;
        }
        this.closing = true;
        this.notify('close', value);
        tween<Container>(this.backdrop, { alpha: 0 }, 140);
        tween<Container>(this.dialog, { alpha: 0 }, 140).done.then(() => !this.destroyed && this.notify('closed'));
    }

    private animateIn(): void {
        this.backdrop.alpha = 0;
        this.dialog.alpha = 0;
        this.dialog.scale.set(0.94);
        tween<Container>(this.backdrop, { alpha: 1 }, 160);
        tween<Container>(this.dialog, { alpha: 1 }, 160);
        tween(this.dialog.scale, { x: 1, y: 1 }, 180, ease.outQuad);
    }

    // ---------------------------------------------------------------- building

    private buildDialog(): void {
        const { content, buttonLayout, texts, textColor, summary } = this.config;
        const adventure = this.uiLook.table?.adventure;
        const rules = this.rulesPage;
        const nav = this.uiLook.navigation;
        // the rules page goes back with the menu's own back button (its label is the game's)
        const back = this.config.buttons.find((b) => b.value === 'back' || b.value === this.config.dismissValue);
        const buttons: ModalButton[] = rules ? [{ ...rules, label: back?.label ?? '‹', value: 'back' }] : [...this.config.buttons];
        // A game's menu (rules + the button that closes it): under the card theme it also leads to full screen and the
        // lobby, which left the top bar (Martin: „хоум бутона го вкарай в бургер менюто, както е на белот“). A column
        // starts with „Продължи“; a grid (levels) keeps its order.
        const dismiss = this.config.dismissValue;
        if (nav && !rules && !content && (buttonLayout === 'column' || buttonLayout === 'grid') && dismiss
            && buttons.some(b => b.value === 'rules') && buttons.some(b => b.value === dismiss)) {
            const full = nav.fullscreenLabel();
            if (buttonLayout === 'column') {
                buttons.splice(buttons.findIndex(b => b.value === dismiss), 1);
                buttons.unshift({ value: dismiss, label: nav.resumeLabel, glyph: 'play' });
            }
            if (nav.share) buttons.push({ value: 'table-share', label: 'Сподели за гледане', glyph: 'share' });
            if (nav.sound) buttons.push({ value: 'table-sound', label: nav.sound.label(), glyph: 'sound' });
            if (full) buttons.push({ value: 'table-full', label: full, glyph: document.fullscreenElement ? 'shrink' : 'full' });
            buttons.push({ value: 'table-home', label: nav.homeLabel, glyph: 'home' });
        } else if (adventure && nav && summary && !dismiss) {
            buttons.push({ value: 'table-home', label: nav.homeLabel, glyph: 'home', secondary: true });
        }
        const title = rules?.label ?? texts.title;
        const previous = this.scroll?.scrollPosition ?? 0;
        this.scroll = null;
        // A form belongs to the caller. Detach it before destroying a previous scroll container.
        content?.removeFromParent();
        for (const child of this.dialog.removeChildren()) child.destroy({ children: true });

        const W = this.uiLook.table && !content ? Math.min(400, this.screenW * (adventure ? .86 : .92), (this.screenH + this.topInset) * .56)
            : Math.max(1, Math.min(this.config.width ?? 340, this.screenW - 24));
        const maxHeight = Math.max(1, this.screenH - 24);
        const inner = Math.max(1, W - PAD * 2);
        const parts: Container[] = [];
        const body: Container[] = [];
        let y = PAD;
        const illustrated = adventure?.panorama && !content && this.screenH > 300;
        if (this.uiLook.table && this.screenH > 300) {
            if (illustrated) {
                y = W * .365;
            } else {
                const mark = new Sprite(this.uiLook.table.mark);
                mark.setSize(40, 40);
                mark.position.set(W / 2 - 20, 26);
                parts.push(mark);
                y = 78;
            }
            const dismiss = rules ? 'back' : this.config.dismissValue ?? buttons.find(b => ['close','back','cancel'].includes(b.value))?.value;
            if (dismiss != null) {
                const close = new Graphics().circle(0,0,19).fill(adventure ? { color:this.uiLook.table!.palette.dark, alpha:.86 } : { color:0xffffff, alpha:.045 })
                    .stroke({ color:adventure ? 0xffdf98 : 0xffda8b, alpha:adventure ? .94 : .6, width:adventure ? 1.4 : 1 })
                    .moveTo(-6,-6).lineTo(6,6).moveTo(6,-6).lineTo(-6,6).stroke({color:0xfffdf3,width:2});
                close.position.set(W-34,34);
                close.eventMode = 'static';
                close.cursor = 'pointer';
                close.on('pointertap', () => this.close(dismiss));
                parts.push(close);
            }
        }
        if (title) {
            const size = adventure ? (title.length < 12 ? 31 : 23) : this.uiLook.table ? 26 : 20;
            y = this.addText(parts, title, y, inner, { size, weight: '700', color: textColor ?? undefined });
            if (adventure) {
                const rule = new Graphics();
                const cx = W / 2;
                for (const sign of [-1, 1]) {
                    rule.poly([cx + sign * 8, y + 10, cx + sign * inner * .42, y + 11, cx + sign * 8, y + 12]).fill(0xe4b86a);
                }
                rule.poly([cx, y + 7, cx + 4, y + 11, cx, y + 15, cx - 4, y + 11]).fill(0xffe6a3);
                parts.push(rule);
            }
            y += this.uiLook.table ? 22 : 10;
        }
        let bodyH = 0;
        const message = this.readingRules ? this.config.rulesText : this.returnedToMenu ? '' : texts.message;
        if (message) bodyH = this.addText(body, message, 0, Math.max(1, inner - 10), { size: 16, color: textColor ?? 0xc8d3de });
        if (summary) bodyH = this.addSummary(body, summary, inner);
        if (content) {
            if (bodyH) bodyH += 14;
            content.position.set(PAD, bodyH);
            body.push(content);
            bodyH += sizeOf(content).height;
        }

        const actions: Container[] = [];
        // Fit all six menu actions on a short phone without shrinking their tap targets.
        const buttonGap = adventure && this.screenH < 560 && buttons.length > 4 ? 6 : BUTTON_GAP;
        const actionH = buttons.length ? this.addButtons(actions, 0, inner, buttons, buttonGap) + BUTTON_H : 0;
        const space = maxHeight - y - PAD;
        const gap = 14;
        // Keep actions stationary while reading. On short screens scroll long level lists too.
        if (actionH && actionH + (bodyH ? gap + Math.min(bodyH, 96) : 0) > space) {
            const last = buttons[buttons.length - 1];
            const pinBack = buttonLayout === 'column' && ['back', 'close'].includes(last.value) && space >= BUTTON_H + gap + 52;
            const count = actions.length - (pinBack ? 1 : 0);
            if (bodyH) bodyH += gap;
            for (const action of actions.splice(0, count)) {
                action.y += bodyH;
                body.push(action);
            }
            bodyH += pinBack ? Math.max(0, actionH - BUTTON_H - buttonGap) : actionH;
            if (pinBack) actions[0].y = 0;
        }
        const footerH = actions.length ? actions[actions.length - 1].y + BUTTON_H : 0;
        const room = Math.max(1, space - footerH - (footerH && bodyH ? gap : 0));
        if (bodyH > room) {
            const scroll = this.make(ScrollView, { width: Math.max(1, W - PAD), height: room, persistentBar: true });
            this.scroll = scroll;
            scroll.position.set(PAD / 2, y);
            for (const item of body) {
                item.x -= PAD / 2;
                scroll.content.addChild(item);
            }
            this.tell(scroll, 'refresh');
            this.tell(scroll, 'scrollTo', { y: previous, animate: false });
            parts.push(scroll);
            y += room;
        } else {
            for (const item of body) item.y += y;
            parts.push(...body);
            y += bodyH;
        }
        if (footerH && bodyH) y += gap;
        for (const action of actions) action.y += y;
        parts.push(...actions);
        y += footerH + PAD;

        const bg = this.make(Panel, { dialog: illustrated ? 'illustrated' : content ? 'smoke' : 'auto', width: W, height: y, background: this.config.assets.dialog ?? { fill: this.context.theme.panel, border: this.context.theme.borderHover, borderWidth: 1.5, radius: 16, shadow: true } });
        this.dialog.addChild(bg, ...parts);
        if (!this.uiLook.table && this.context.dialogCrest && W > 20) {
            const crest = this.dialog.addChild(new Sprite(this.context.dialogCrest));
            const headroom = this.topInset + (this.config.position === 'top' ? 16 : (this.screenH - y) / 2);
            const scale = Math.min(1, (W - 20) / 260, headroom / 40);
            crest.eventMode = 'none';
            crest.anchor.set(0.5);
            crest.setSize(260 * scale, 64 * scale);
            crest.position.set(W / 2, -9 * scale);
        }
        this.dialogH = y;
        this.dialog.hitArea = new Rectangle(0, 0, W, y);
        this.dialog.pivot.set(W / 2, y / 2);
    }

    private addSummary(parts: Container[], summary: NonNullable<ModalConfig['summary']>, width: number) {
        const cx = PAD + width / 2;
        const world = this.uiLook.table?.adventure;
        const background = world ? null : new Graphics();
        if (background) parts.push(background);
        let y = world ? 2 : 12;
        const line = (text: string, caption = false) => {
            const label = this.make(Label, {
                texts: { text }, size: caption ? (world ? 19 : 17) : 15, weight: '700',
                color: caption ? (world ? 0xffdf9a : 0xffd989) : 0xf2f9ff, font: caption ? 'serif' : 'ui',
                wrapWidth: Math.max(1, width - 18), align: 'center', anchorX: .5,
            });
            label.position.set(cx, y);
            parts.push(label);
            y += label.layoutHeight + 5;
        };
        if (summary.stars) {
            const stars = new Graphics();
            for (let i = 0; i < 3; i++) {
                const radius = i === 1 ? 17 : 14;
                stars.star(cx + (i - 1) * 40, y + (i === 1 ? 17 : 21), 5, radius, radius * .5)
                    .fill(i < summary.stars ? 0xffce65 : 0x29435e)
                    .stroke({ color: 0xffe6a9, alpha: i < summary.stars ? .95 : .35, width: 1.2 });
            }
            parts.push(stars);
            y += 42;
        }
        if (summary.caption) line(summary.caption, true);
        const progress = summary.progress;
        if (world && progress && width >= 200) {
            const { label, count, total, elapsed } = progress;
            const x = PAD + 9;
            const right = x + width - 18;
            const icon = new Sprite(this.uiLook.table!.mark);
            icon.setSize(26, 26);
            icon.position.set(x, y + 3);
            const score = this.make(Label, {
                texts: { text: label + '  ' + count + '/' + total }, size: 15, font: 'serif', weight: '700',
                color: 0xfff8ea, anchorY: .5,
            });
            score.scale.set(Math.min(1, (width - 125) / Math.max(1, score.layoutWidth)));
            score.position.set(x + 32, y + 16);
            const time = this.make(Label, {
                texts: { text: Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0') },
                size: 16, font: 'serif', color: world.accent, weight: '700', anchorX: 1, anchorY: .5,
            });
            time.position.set(right, y + 16);
            const watch = right - time.layoutWidth - 14;
            const meter = new Graphics().circle(watch, y + 16, 7)
                .moveTo(watch, y + 12).lineTo(watch, y + 16).lineTo(watch + 3, y + 18)
                .stroke({ color: world.accent, width: 1.5, cap: 'round' });
            const step = (right - x + 4) / total;
            for (let i = 0; i < total; i++) {
                meter.roundRect(x + i * step, y + 36, step - 4, 5, 2.5)
                    .fill(i < count ? world.accent : { color: world.accent, alpha: .23 });
            }
            parts.push(icon, score, time, meter);
            return y + 51;
        }
        for (const text of summary.lines) line(text);
        if (!background) return y + 3;
        const height = y + 7;
        background.roundRect(PAD, 0, width, height, 14)
            .fill({ color: 0x001222, alpha: this.uiLook.table ? .44 : .78 })
            .stroke({ color: 0xffda8b, alpha: .32, width: 1 });
        return height;
    }

    private addText(parts: Container[], text: string, y: number, width: number, style: { size: number; weight?: '700'; color?: number }): number {
        const heading = (this.uiLook.glass || !!this.uiLook.table) && !!style.weight;
        const label = this.make(Label, {
            texts: { text }, size: style.size, weight: style.weight ?? (this.uiLook.glass ? '500' : '400'),
            color: this.uiLook.table ? (style.weight ? 0xfffdf3 : 0xe0ede6) : this.uiLook.glass ? (this.config.content ? 0xfafafa : this.frost.ink) : style.color ?? null,
            wrapWidth: width, font: this.uiLook.table ? heading ? 'serif' : 'ui' : this.config.font,
            align: heading ? 'center' : 'left', anchorX: heading ? 0.5 : 0,
        });
        label.position.set(PAD + (heading ? width / 2 : 0), y);
        parts.push(label);
        return y + label.layoutHeight;
    }

    /** Returns the y of the last row of buttons. */
    private addButtons(parts: Container[], y: number, inner: number, buttons: ModalButton[], gap: number): number {
        const columns = this.config.buttonLayout === 'grid' ? 2 : this.config.buttonLayout === 'column' ? 1 : buttons.length;
        const bw = Math.floor((inner - gap * (columns - 1)) / columns);
        buttons.forEach((b, i) => {
            const button = this.make(Button, {
                texts: { label: b.label },
                icon: this.uiLook.table?.icons.get(b.glyph ?? glyphOf(b.value)) ?? null,
                iconSize: 21,
                ...(this.uiLook.table?.adventure ? { fontSize: i === 0 ? 19 : 16 } : {}),
                width: bw,
                height: BUTTON_H,
                variant: b.variant ?? 'primary',
                dialogAction: !!this.uiLook.table,
                onPane: !!this.uiLook.glass,
                active: this.uiLook.table ? i === 0 && !b.secondary : !b.secondary,
                disabled: Boolean(b.disabled),
                assets: b.assets ?? {},
                font: this.uiLook.table ? 'ui' : this.config.font,
            });
            this.listen(button.output.on('press'), () => {
                if (b.value === 'table-sound') {
                    this.uiLook.navigation?.sound?.toggle();
                    this.render();
                } else if (b.value === 'table-full' || b.value === 'table-home' || b.value === 'table-share') {
                    this.close(this.config.dismissValue ?? 'back');
                    const nav = this.uiLook.navigation;
                    if (b.value === 'table-full') nav?.fullscreen();
                    else if (b.value === 'table-share') nav?.share?.();
                    else nav?.home();
                } else this.close(b.value);
            });
            button.position.set(PAD + (i % columns) * (bw + gap), y + Math.floor(i / columns) * (BUTTON_H + gap));
            parts.push(button);
        });
        return y + Math.floor((buttons.length - 1) / columns) * (BUTTON_H + gap);
    }

    private place(): void {
        const width = this.screenW;
        const height = this.screenH;
        this.backdrop.clear().rect(0, -this.topInset, width, height + this.topInset).fill({ color: this.uiLook.table?.palette.dark ?? 0x000000, alpha: this.uiLook.table?.adventure ? .39 : this.uiLook.table ? .69 : this.config.assets.dim * (this.uiLook.glass ? 0.72 : 1) });
        this.backdrop.hitArea = new Rectangle(0, -this.topInset, width, height + this.topInset);
        const y = this.config.position === 'top' ? Math.min(height / 2, 16 + this.dialogH / 2) : this.uiLook.table ? Math.max(this.dialogH/2, (height - this.topInset)/2) : height / 2;
        this.dialog.position.set(Math.round(width / 2), Math.round(y));
    }
}

/** The icon of a button by what it does (a game's `glyph` wins): the rules, a new game / level. */
function glyphOf(value: string): string {
    if (value === 'rules') return 'rules';
    if (value === 'new' || value === 'restart' || value.startsWith('level:')) return 'renew';
    return '';
}
