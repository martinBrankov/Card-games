import { inkFor } from '../elements/base/glassStyles';
import { glassText, GlassPanes } from '../elements/base/glass';
import { DEFAULT_GLASS, type GlassLook, type UiLook } from '../elements/base/look';
import type { WarlordActor } from './WarlordActor';
import { RenderContainer, Graphics, Sprite, Texture, Text, Rectangle, Container, type FederatedPointerEvent } from 'pixi.js';
import { popupBlur } from './base/popupBlur';
import { Component, type ComponentContext } from './base/Component';
import type { Settings } from '../elements';
import type { SamuraiModel } from './SamuraiModel';

/** Every word the slot shows; the game's config gives them (`{name}` places are filled in). */
export interface SamuraiTexts {
    left: string;
    buyBonus: string;
    scatterFree: string;
    scatterBase: string;
    demoCredits: string;
    help: string;
    payments: string;
    demo: string;
    balance: string;
    total: string;
    won: string;
    bet: string;
    auto: string;
    noCredits: string;
    spin: string;
    moreSpins: string;
    bonus: string;
    howToPlay: string;
    payTable: string;
    offer: string;
    draftBet: string;
    bankPrice: string;
    buyFor: string;
    poor: string;
    demoOnly: string;
    /** The help page: blocks of a heading and its lines (`{tiers}` = the big-win multipliers). */
    rules: string[][];
    newGameNote: string;
    count: string;
    wildNote: string;
    scatterNote: string;
    multiplierNote: string;
    shrine: string;
    totalWin: string;
    spinsLeft: string;
    freeSpins: string;
    ofBet: string;
    roundsFree: string;
    skip: string;
}

export interface SamuraiViewConfig {
    art: string[];
    bets: number[];
    ranks: string[];
    pay: number[][];
    tiers: number[];
    offers: { name: string; cost: number; spins: number; mult: number }[];
    texts: SamuraiTexts;
}
type Config = SamuraiViewConfig;

/** No words of its own: the game gives them (game/samurai/config.ts). */
const NO_TEXTS: SamuraiTexts = {
    rules: [],
    left: '',
    buyBonus: '',
    scatterFree: '',
    scatterBase: '',
    demoCredits: '',
    help: '',
    payments: '',
    demo: '',
    balance: '',
    total: '',
    won: '',
    bet: '',
    auto: '',
    noCredits: '',
    spin: '',
    moreSpins: '',
    bonus: '',
    howToPlay: '',
    payTable: '',
    offer: '',
    draftBet: '',
    bankPrice: '',
    buyFor: '',
    poor: '',
    demoOnly: '',
    newGameNote: '',
    count: '',
    wildNote: '',
    scatterNote: '',
    multiplierNote: '',
    shrine: '',
    totalWin: '',
    spinsLeft: '',
    freeSpins: '',
    ofBet: '',
    roundsFree: '',
    skip: '',
};
const DEFAULTS: Config = { art: [], bets: [], ranks: [], pay: [], tiers: [], offers: [], texts: NO_TEXTS };

/** A text with its `{name}` places filled in. */
const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
interface Frame {
    phase: string;
    page: string;
    elapsed: number;
    board: number[];
    hits: number[];
    bank: number;
    bet: number;
    draft: number;
    offer: number;
    left: number;
    mult: number;
    total: number;
    won: number;
    trigger: boolean;
    level: number;
    rounds: number;
}
type Button = { x: number; y: number; w: number; h: number; action: string };
const gold = 0xffda83,
    ivory = 0xfff1cc,
    blue = 0x75eeff,
    ink = 0x100d17;
const amount = (n: number) => (n / 10).toFixed(1);
const clamp = (v: number) => Math.max(0, Math.min(1, v));
class Layer extends Container {
    g = this.addChild(new Graphics());
    readonly panes: GlassPanes;
    /** @param uiLook the page's UI material (from the view) */
    constructor(private readonly uiLook: UiLook) {
        super();
        this.panes = this.addChild(new GlassPanes(this.frost));
    }

    private get frost(): GlassLook {
        return this.uiLook.glass ?? DEFAULT_GLASS;
    }
    private sprites: Sprite[] = [];
    private labels: Text[] = [];
    private n = 0;
    private l = 0;
    reset() {
        this.g.clear();
        this.panes.reset();
        this.n = this.l = 0;
        this.sprites.forEach((x) => (x.visible = false));
        this.labels.forEach((x) => (x.visible = false));
    }
    image(texture: Texture, x: number, y: number, w: number, h: number, alpha = 1, angle = 0) {
        const s = this.sprites[this.n] ?? (this.sprites[this.n] = this.addChild(new Sprite()));
        this.n++;
        s.texture = texture;
        s.anchor.set(0.5);
        s.position.set(x, y);
        s.width = w;
        s.height = h;
        s.rotation = angle;
        s.alpha = alpha;
        s.visible = true;
        return s;
    }
    text(value: string, x: number, y: number, size: number, color = ivory, max = 999, serif = false) {
        const l =
            this.labels[this.l] ??
            (this.labels[this.l] = this.addChild(
                new Text({ resolution: 2, style: { fontWeight: 'bold', stroke: { color: 0x160805, width: 2 } } }),
            ));
        this.l++;
        l.visible = true;
        l.alpha = 1;
        l.text = value;
        l.style.fontFamily = serif ? 'Georgia' : 'Arial';
        l.style.fontSize = Math.round(size);
        l.style.fill = color;
        if (this.uiLook.glass) l.style.dropShadow = color === this.frost.ink ? glassText(this.frost.preset).dropShadow : false;
        if (this.uiLook.glass) l.style.stroke = color === this.frost.ink || color === 0x67636a ? { width: 0, alpha: 0 } : { color: 0x160805, width: 2 };
        l.anchor.set(0.5);
        l.position.set(x, y);
        l.scale.set(1);
        if (l.width > max) l.scale.set(max / l.width);
        return l;
    }
    box(x: number, y: number, w: number, h: number, fill = ink, line = 0xb47c39, r = 9, alpha = 1) {
        this.g
            .roundRect(x - w / 2, y - h / 2, w, h, r)
            .fill({ color: fill, alpha })
            .stroke({ width: 1.6, color: line });
    }
}
export class SamuraiView extends Component<
    Config,
    { resize: { width: number; height: number; topInset?: number }; frame: { state: Frame; t: number } },
    { action: string }
> {
    private readonly board = this.addChild(new Container());
    private bg = this.board.addChild(new Sprite());
    private actor = this.board.addChild(new Container());
    private shadow = this.actor.addChild(new Graphics());
    private portrait = this.actor.addChild(new Sprite());
    private field = this.board.addChild(new Layer(this.uiLook));
    private reels = this.board.addChild(new Layer(this.uiLook));
    private clip = this.board.addChild(new Graphics());
    private ui = this.board.addChild(new Layer(this.uiLook));
    controlsShade: { color: number; alpha: number } | null = null;
    private popup = this.addChild(new Layer(this.uiLook));
    private art: Texture[] = [];
    private model?: SamuraiModel;
    private warlord?: WarlordActor;
    private readonly loading = new AbortController();
    private fallback: Texture;

    private topInset = 0;
    private w = 1;
    private h = 1;
    private buttons: Button[] = [];
    private frame?: Frame;
    private clock = 0;
    constructor(settings?: Settings<Config>, context?: ComponentContext) {
        super('SamuraiView', DEFAULTS, settings, context);
        this.art = this.config.art.map((id) => this.loadedTexture(id) ?? Texture.EMPTY);
        this.reels.mask = this.clip;
        this.bg.anchor.set(0.5);
        // Local coordinates are fractions of the character viewport.
        for (let i = 12; i > 0; i--) {
            const spread = i / 12;
            this.shadow.ellipse(0, -0.023, 0.12 + spread * 0.16, 0.031 * spread).fill({ color: 0x170c0c, alpha: 0.11 });
        }

        const preview = document.createElement('canvas');
        preview.width = 1254;
        preview.height = 1220;
        const ctx = preview.getContext('2d')!,
            atlas = this.art[2].source.resource as CanvasImageSource;
        ctx.drawImage(atlas, 0, 0, 1254, 538, 0, 73, 1254, 538);
        ctx.drawImage(atlas, 0, 566, 1254, 688, 0, 532, 1254, 688);
        this.fallback = Texture.from(preview, true);
        this.portrait.texture = this.fallback;
        this.actor.addChild(
            new RenderContainer((renderer) => {
                const pass = (this.warlord ?? this.model)?.pass;
                const { width, height, anchor } = this.portrait;
                this.portrait.visible = !pass?.render(renderer, this.actor.worldTransform, width, height, anchor.x);
            }),
        );
        this.eventMode = 'static';
        this.onCommand('resize', ({ width, height, topInset = 0 }) => {
            this.topInset = topInset;
            this.w = width;
            this.h = height;
            this.hitArea = new Rectangle(0, 0, width, height);
            this.render();
        });
        this.onCommand('frame', ({ state, t }) => {
            this.frame = state;
            this.clock = t;
            this.render();
        });
        this.on('pointertap', (e: FederatedPointerEvent) => {
            const p = e.getLocalPosition(this.popup);
            const button = this.buttons.find((b) => Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.y - b.y) <= b.h / 2);
            if (button) this.notify('action', button.action);
        });
        if (/^[\w-]{43}$/.test(location.hash.slice(1))) {
            void import('./WarlordActor')
                .then(({ WarlordActor }) => WarlordActor.load(this.loading.signal))
                .then((actor) => {
                    if (this.destroyed) {
                        actor.destroy();
                        return;
                    }
                    this.warlord = actor;
                    this.portrait.visible = false;
                    this.render();
                })
                .catch(() => {
                    if (!this.destroyed) this.loadLegacy(atlas);
                });
        } else this.loadLegacy(atlas);
    }
    private loadLegacy(atlas: CanvasImageSource) {
        void import('./SamuraiModel')
            .then(({ SamuraiModel }) => {
                if (this.destroyed) return;
                const m = new SamuraiModel(atlas, this.art[16].source.resource as CanvasImageSource);
                this.model = m;
                this.portrait.visible = false;
                this.render();
            })
            .catch(() => {
                /* The packed portrait remains usable on devices without WebGL2. */
            });
    }
    private release() {
        const m = this.model ?? this.warlord;
        if (!m) return;
        this.warlord = undefined;
        this.model = undefined;
        m.destroy();
    }
    override destroy() {
        if (this.destroyed) return;
        this.loading.abort();
        this.release();
        this.fallback.destroy(true);
        super.destroy({ children: true });
    }
    private button(
        layer: Layer,
        a: string,
        label: string,
        x: number,
        y: number,
        w: number,
        h: number,
        active = false,
        enabled = true,
        size = 16,
    ) {
        if (this.uiLook.glass) {
            layer.panes.show(x - w / 2, y - h / 2, w, h, enabled ? 'normal' : 'disabled');
            const look = this.frost.styles.active[enabled ? 'normal' : 'disabled'];
            const caption = layer.text(label, x, y, size, inkFor(look), w - 10);
            Object.assign(caption.style, glassText(look));
            caption.alpha = look.opacity / 100 * (look.textAlpha / 100);
        } else {
            layer.box(x, y + 3, w, h, 0x390e0d, 0x754723, 12);
            layer.box(x, y, w, h, enabled ? (active ? 0x9b151b : 0x261923) : 0x322c34, enabled ? gold : 0x736059, 12);
            layer.g.roundRect(x - w / 2 + 4, y - h / 2 + 4, w - 8, h * 0.36, 8).fill({ color: 0xffc98d, alpha: active ? 0.19 : 0.06 });
            layer.text(label, x, y, size, enabled ? ivory : 0x948683, w - 10);
        }
        if (enabled) this.buttons.push({ x, y, w, h, action: a });
    }
    protected render() {
        const s = this.frame;
        if (!s || this.w < 2) return;
        const t = this.clock,
            e = s.elapsed,
            p = s.phase,
            portrait = this.w / this.h < 1.04;
        const scale = portrait ? Math.min(this.w / 390, this.h / 734) : Math.min(this.w / 1160, this.h / 764);
        const w = this.w / scale,
            h = this.h / scale,
            cx = w / 2,
            cy = (h - 60) / 2;
        const b = this.field,
            u = this.ui,
            m = this.popup;
        this.buttons = [];
        for (const layer of [b, u, m]) {
            layer.reset();
            layer.scale.set(scale);
        }
        const entering = p === 'intro',
            exiting = p === 'outro',
            big = p === 'big',
            splash = entering || exiting || big;
        const moon = entering ? e > 1.45 : exiting ? e < 2.1 : s.mult > 1;
        const accent = moon ? blue : gold;
        this.bg.texture = this.art[moon ? 1 : 0];
        this.bg.position.set(this.w / 2, (this.h - this.topInset) / 2);
        this.bg.scale.set(Math.max(this.w / this.bg.texture.width, (this.h + this.topInset) / this.bg.texture.height));
        const side = portrait ? Math.min(w - 22, 448) : Math.min(h - 208, 620, w * 0.496);
        const top = portrait ? cy - side / 2 + 3 : cy - side / 2 - 39;
        const left = cx - side / 2,
            cell = side / 7,
            base = top + side;
        this.reels.reset();
        this.reels.scale.set(scale);
        this.clip
            .clear()
            .rect(left * scale, top * scale, side * scale, side * scale)
            .fill(0xffffff);
        const react = (p === 'show' && (s.trigger || s.level)) || entering || big;
        const gesture = react ? Math.sin(Math.PI * clamp(e / (p === 'show' ? 1.1 : 1.7))) : 0;
        const celebrate = !!this.warlord && (big || entering);
        const duration = big ? 2.6 + s.level * 0.35 : 3.3;
        const progress = celebrate ? clamp(Math.min(e, duration - e) / 0.32) : 0;
        const focus = progress * progress * (3 - 2 * progress);
        const blend = (from: number, to: number) => from + (to - from) * focus;
        const aspect = portrait ? blend(1.5, 1) : 1;
        // Extend the viewport up to the menu and compensate the zoom to preserve the original scale.
        const portraitScale = 0.85;
        const framing = portrait ? (top + 4) / (Math.min(190, top - 5) * portraitScale) : 1;
        this.warlord?.update(t, p, e, s.level, moon, portrait, focus, aspect, framing);
        this.model?.update(t, gesture, moon);
        let ax = portrait ? cx + 112 : cx + side / 2 + Math.min(196, (w - side) * 0.26),
            ay = portrait ? top + 5 : h + 2;
        let aw = portrait ? Math.min(260, top * 1.28) * portraitScale : Math.min(h - top - 38, w * 0.54);
        if (portrait) ay = Math.max(ay, aw);

        this.shadow.visible = !!this.warlord && !portrait && !celebrate;
        if (this.warlord) {
            if (portrait) {
                aw = blend(top + 4, Math.min(h * 0.39, w * 0.84));
                ax = blend(cx + 108, cx);
                ay = blend(top + 4, h * 0.415);
            } else {
                // Fit the full figure between the bonus button and the bottom controls.
                aw = blend(side - 65, Math.min(h * 0.86, w * 0.5));
                ax = blend(cx + (w + side) / 4, w * 0.795);
                ay = blend(base + 14, (h + aw) / 2);
            }
            this.portrait.anchor.set(0.5, 1);
            this.actor.position.set(ax * scale, ay * scale);
            this.shadow.scale.set(aw * scale);
            this.portrait.width = aw * aspect * scale;
            this.portrait.height = aw * scale;
            const slot = celebrate ? this.board.children.length - 1 : 1;
            if (this.board.getChildIndex(this.actor) !== slot) this.board.setChildIndex(this.actor, slot);
        } else {
            this.portrait.anchor.set(this.model ? 1220 / 1870 : 615 / 1254, 1);
            this.actor.position.set((ax - gesture * (portrait ? 8 : 28)) * scale, ay * scale);
            const slot = gesture > 0.04 ? this.board.getChildIndex(this.ui) - 1 : 1;
            if (this.board.getChildIndex(this.actor) !== slot) this.board.setChildIndex(this.actor, slot);
            this.portrait.width = (aw * scale * (this.model ? 1870 : 1254)) / 1220;
            this.portrait.height = aw * scale;
        }
        const logoW = portrait ? 200 : Math.min(280, (w - side) / 2 - 18);
        const lx = portrait ? cx - 75 : left - (w - side) / 4;
        u.image(this.art[3], lx, portrait ? top - 102 : top + 86, logoW, logoW / 3);
        for (let i = 0; i < 41; i++) {
            const x = (i * 174.63 + 23 * Math.sin(t + i)) % w,
                y = h - ((i * 93 + t * (14 + (i % 17))) % h);
            b.g.circle(x, y, 1 + (i % 3) * 0.55).fill({ color: accent, alpha: 0.4 + 0.25 * Math.sin(t * 3 + i) });
        }
        b.box(cx, top + side / 2, side + 20, side + 20, 0x471015, 0x522010, 12);
        b.box(cx, top + side / 2, side + 14, side + 14, 0x8c4c22, accent, 10);
        b.box(cx, top + side / 2, side + 6, side + 6, 0x090c1a, 0xffb640, 6);
        for (const x of [left - 3, left + side + 3])
            for (const y of [top - 3, base + 3]) {
                b.g
                    .poly([x - 9, y, x, y - 9, x + 9, y, x, y + 9])
                    .fill(accent)
                    .stroke({ color: 0x673507, width: 2 });
            }
        for (let i = 0; i < 49; i++) {
            const col = i % 7,
                row = Math.floor(i / 7),
                x = left + (col + 0.5) * cell,
                y = top + (row + 0.5) * cell;
            const remaining = 0.62 + 0.07 * col - e,
                rolling = p === 'spin' && remaining > 0;
            const travel = rolling ? remaining * remaining * 19 : 0;
            const strip = (n: number) => s.board[col + ((row + n) % 7) * 7];
            const rank = strip(Math.floor(travel));
            const win = s.hits.includes(i) && p === 'show';
            const special = rank >= 10,
                rare = rank >= 6;
            const hue = rank === 11 ? blue : gold;
            const fill = win ? 0x915220 : rank === 11 ? 0x053851 : rank === 10 ? 0x772209 : rare ? 0x331823 : moon ? 0x082139 : 0x171323;
            b.g
                .roundRect(x - cell / 2 + 1, y - cell / 2 + 1, cell - 2, cell - 2, 5)
                .fill(fill)
                .stroke({ width: win ? 3 : special ? 1.6 : 1, color: win ? ivory : special ? hue : rare ? 0x915631 : 0x473244 });
            const size = cell * (special ? 0.965 : rare ? 0.9 : 0.719) * (win ? 1 + 0.097 * Math.sin(e * 16) : 1);
            const offset = -cell * (travel % 1);
            if (rolling && row === 6) {
                const entering = strip(Math.floor(travel) + 1);
                const dim = cell * (entering >= 10 ? 0.965 : entering >= 6 ? 0.9 : 0.719);
                this.reels.image(this.art[4 + entering], x, y + offset + cell, dim, dim, 0.75);
            }
            this.reels.image(
                this.art[4 + rank],
                x,
                y + offset,
                size,
                size,
                rolling ? 1 - clamp(remaining * 2) * 0.3 : 1,
                win ? 0.089 * Math.sin(e * 14) : 0,
            );
        }
        if (gesture) {
            const dest = s.hits[0] ?? 24,
                dx = left + ((dest % 7) + 0.5) * cell,
                dy = top + (Math.floor(dest / 7) + 0.5) * cell;
            const palm = this.model?.hand,
                hand = this.warlord?.hand;
            const ox = this.actor.x / scale + (hand ? hand.x * aspect : (palm?.x ?? -460) / 1220) * aw,
                oy = ay - (hand?.y ?? (palm?.y ?? 400) / 1220) * aw;
            for (let i = 1; i <= 5; i++) u.g.circle(ox, oy, i * 5 * gesture).fill({ color: accent, alpha: gesture * 0.22 });
            for (let i = 0; i < 25; i++) {
                const f = (t * 1.65 + i / 25) % 1;
                u.g
                    .circle(ox + (dx - ox) * f, oy + (dy - oy) * f - 44 * Math.sin(f * Math.PI), 2 + 4 * f)
                    .fill({ color: accent, alpha: gesture * f });
            }
            u.g.circle(dx, dy, cell * gesture).stroke({ color: accent, width: 3, alpha: gesture });
        }
        this.controls(s, portrait, cx, top, base, lx);
        popupBlur(this.board, !!s.page || splash);
        this.controlsShade = null;
        if (s.page || splash) {
            this.buttons = [];
            if (splash) this.splash(s, cx, h / 2, w, h);
            else this.dialog(s, cx, h / 2);
        }
    }
    private controls(s: Frame, mobile: boolean, x: number, top: number, base: number, lx: number) {
        const t = this.config.texts;
        const u = this.ui,
            free = s.mult > 1,
            ready = s.phase === 'idle',
            bet = this.config.bets[s.bet],
            rich = s.bank >= bet * 10;
        const buyX = mobile ? lx : x + (base - top) / 2 + 144;
        const buyY = mobile ? top - 42 : top + 45;
        if (free) {
            u.box(buyX, buyY, mobile ? 210 : 245, 52, 0x042238, blue);
            u.text(fill(t.left, { left: s.left, mult: s.mult }), buyX, buyY, 19, blue);
        } else this.button(u, 'buy', t.buyBonus, buyX, buyY, mobile ? 183 : 208, mobile ? 39 : 56, true, ready, mobile ? 16 : 21);
        if (!mobile) {
            u.box(lx, top + 225, 224, 97, 0x140e1b, 0xb47c39, 12, 0.87);
            u.image(this.art[15], lx - 69, top + 225, 68, 68);
            u.text('3+ SCATTER', lx + 34, top + 211, 17, blue);
            u.text(free ? t.scatterFree : t.scatterBase, lx + 34, top + 240, 18, gold);
            u.text(t.demoCredits, lx, base - 95, 15, gold);
            this.button(u, 'help', t.help, lx - 58, base - 48, 103, 43);
            this.button(u, 'pay', t.payments, lx + 57, base - 48, 117, 43, false, true, 14);
        }
        const y = base + (mobile ? 41 : 64);
        u.box(x, y + (mobile ? 42 : 0), mobile ? 374 : 905, mobile ? 132 : 87, 0x100d17, 0xc48642, 18, 0.96);
        const stat = (label: string, value: string, sx: number, sy: number, color = ivory) => {
            u.text(label, sx, sy - 13, 12, gold);
            u.text(value, sx, sy + 10, mobile ? 18 : 23, color, mobile ? 115 : 159);
        };
        stat(mobile ? t.demo : t.balance, amount(s.bank), x - (mobile ? 121 : 348), y);
        stat(free ? t.total : t.won, amount(free ? s.total : s.won), x + (mobile ? 121 : 105), y, free ? blue : gold);
        const bx = x - (mobile ? 0 : 112);
        stat(t.bet, String(bet), bx, y);
        for (const sign of [-1, 1])
            this.button(
                u,
                sign < 0 ? 'minus' : 'plus',
                sign < 0 ? '−' : '+',
                bx + sign * (mobile ? 46 : 77),
                y,
                mobile ? 33 : 47,
                40,
                false,
                ready && (sign < 0 ? s.bet > 0 : s.bet < this.config.bets.length - 1),
                23,
            );
        if (mobile) {
            this.button(u, 'help', t.help, x - 133, y + 71, 92, 44, false, true, 13);
            this.button(u, 'pay', t.payments, x + 130, y + 71, 104, 44, false, true, 13);
        }
        this.button(
            u,
            'spin',
            free ? t.auto : !rich ? t.noCredits : ready ? t.spin : '•••',
            x + (mobile ? 0 : 326),
            y + (mobile ? 71 : 0),
            mobile ? 145 : 211,
            mobile ? 58 : 62,
            true,
            ready && rich,
            mobile ? 17 : 23,
        );
        if (s.phase === 'show' && (s.won || s.trigger)) {
            const text = s.trigger ? (free ? t.moreSpins : t.bonus) : '+' + amount(s.won);
            u.box(x, (top + base) / 2, 218, 58, 0x1e0a13, gold, 15, 0.94);
            u.text(text, x, (top + base) / 2, 29, gold, 208, true);
        }
    }
    private dialog(s: Frame, x: number, y: number) {
        const t = this.config.texts;
        const m = this.popup,
            { bets, pay, ranks, offers, tiers } = this.config;
        this.controlsShade = { color: 0x03010a, alpha: 0.84 };
        m.g.rect(0, 0, x * 2, y * 2).fill(this.controlsShade);
        const buy = s.page === 'buy',
            help = s.page === 'help',
            height = buy ? 454 : 590;
        if (this.uiLook.glass) m.panes.showDialog(x - 188, y - height / 2, 376, height);
        else m.box(x, y, 376, height, 0x130f1c, gold, 17);
        const top = y - height / 2;
        if (this.context.dialogCrest) m.image(this.context.dialogCrest, x, top - 9, 260, 64);
        m.text(buy ? t.buyBonus : help ? t.howToPlay : t.payTable, x - 13, top + 34, 21, gold, 290, true);
        this.button(m, 'close', '×', x + 155, top + 32, 40, 38, false, true, 23);
        if (buy) {
            const price = offers[s.offer].cost * bets[s.draft],
                ok = s.bank >= price * 10;
            offers.forEach((v, i) => {
                const sy = top + 113 + i * 90;
                this.button(m, i ? 'second' : 'first', '', x, sy, 327, 76, i === s.offer);
                m.image(this.art[i ? 12 : 15], x - 122, sy, 60, 60);
                m.text(v.name, x + 29, sy - 13, 19, gold);
                m.text(fill(t.offer, { spins: v.spins, mult: v.mult, cost: v.cost }), x + 28, sy + 13, 14, ivory, 226);
            });
            m.text(fill(t.draftBet, { bet: bets[s.draft] }), x, top + 283, 18);
            this.button(m, 'minus', '−', x - 103, top + 283, 47, 38, false, s.draft > 0, 23);
            this.button(m, 'plus', '+', x + 103, top + 283, 47, 38, false, s.draft < bets.length - 1, 23);
            m.text(fill(t.bankPrice, { bank: amount(s.bank), price }), x, top + 339, 16, gold);
            this.button(m, 'confirm', ok ? fill(t.buyFor, { price }) : t.poor, x, top + 389, 292, 52, true, ok, 18);
            m.text(t.demoOnly, x, top + 431, 13);
            return;
        }
        if (help) {
            const tierLine = tiers.map((v) => '×' + v).join('   •   ');
            const lines = t.rules.map((block) => block.map((line) => fill(line, { tiers: tierLine })));
            lines.forEach((block, i) =>
                block.forEach((line, j) => m.text(line, x, top + 84 + i * 105 + j * 22, j ? 15 : 16, j ? ivory : gold, 348)),
            );
            m.text(t.newGameNote, x, top + 501, 14, blue, 340);
        } else {
            const col = [-47, 1, 49, 97, 146];
            ['5', '6–7', '8–9', '10–11', '12+'].forEach((a, i) => m.text(a, x + col[i], top + 78, 13, gold));
            m.text(t.count, x - 131, top + 78, 13, gold);
            pay.forEach((row, i) => {
                const sy = top + 108 + i * 35;
                if (i % 2 === 0) m.g.rect(x - 176, sy - 17, 352, 34).fill(0x281a27);
                m.image(this.art[i + 4], x - 153, sy, 34, 34);
                m.text(ranks[i], x - 104, sy, 12, ivory, 60);
                row.forEach((v, j) => m.text('×' + v, x + col[j], sy, 14, i >= 6 ? gold : ivory, 45));
            });
            m.image(this.art[14], x - 145, top + 464, 36, 36);
            m.text(t.wildNote, x + 16, top + 464, 14);
            m.image(this.art[15], x - 145, top + 500, 36, 36);
            m.text(t.scatterNote, x + 16, top + 500, 14);
            m.text(t.multiplierNote, x, top + 49, 12);
        }
        this.button(m, help ? 'pay' : 'help', help ? t.payTable : t.howToPlay, x, top + 550, 278, 44, true);
    }
    private splash(s: Frame, x: number, y: number, w: number, h: number) {
        const m = this.popup,
            e = s.elapsed,
            big = s.phase === 'big',
            intro = s.phase === 'intro';
        const duration = big ? 2.6 + s.level * 0.35 : intro ? 3.3 : 3.6;
        const fade = clamp(Math.min(e * 4, (duration - e) * 3));
        const tier = big ? Math.min(s.level, 1 + Math.floor(e / 0.58)) : 0;
        const color = big ? [gold, 0xff9635, 0xff71be, 0xffed85][tier - 1] : intro ? blue : gold;
        const active = !!this.warlord && (intro || big);
        if (active) {
            if (w / h < 1.04) y = h * 0.65;
            else x = w * 0.36;
        }
        const size = Math.min(w * 0.87, h * (active && w / h < 1.04 ? 0.6 : 0.87), 636),
            r = size * 0.35,
            beat = 1 + 0.034 * Math.sin(e * 6);
        this.controlsShade = { color: 0x03010c, alpha: fade * 0.87 };
        m.g.rect(0, 0, w, h).fill(this.controlsShade);
        for (let i = 0; i < 36; i++) {
            const a = (i * Math.PI) / 18 + e * 0.29;
            m.g
                .moveTo(x, y)
                .lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size)
                .lineTo(x + Math.cos(a + 0.047) * size, y + Math.sin(a + 0.047) * size)
                .fill({ color, alpha: fade * 0.093 });
        }
        const flash = clamp(1 - Math.abs(e - (intro ? 1.45 : 2.1)) * 3);
        if (!big) {
            // Two lacquered screens meet over the scene swap, then reveal the new world.
            const gap = Math.min(1, Math.abs(e - (intro ? 1.45 : 2.1)) / 0.88);
            const reach = (w / 2) * (1 - gap * gap);
            for (const sign of [-1, 1]) {
                const edge = sign === 1 ? w - reach : reach;
                m.g.rect(sign === 1 ? edge : 0, 0, reach, h).fill({ color: intro ? 0x052133 : 0x410f19, alpha: 0.96 });
                for (const inset of [0, 6, 20]) m.g.rect(edge + sign * inset, 0, 2, h).fill({ color, alpha: 1 - gap });
            }
            m.g.rect(0, 0, w, h).fill({ color, alpha: flash * 0.27 });
        }
        for (let i = 0; i < 2; i++) m.g.circle(x, y, r * beat + i * 9).stroke({ color, width: i ? 1 : 4, alpha: fade * 0.72 });
        for (let i = 0; i < 65; i++) {
            const f = (i * 0.618 + e * 0.46) % 1,
                a = i * 3.71 + e * 0.35;
            const radius = (0.55 + f * 1.6) * r;
            m.g
                .ellipse(x + Math.cos(a) * radius, y + Math.sin(a) * radius, 2 + Math.abs(Math.sin(a * 7)) * 5, 4)
                .fill({ color, alpha: (1 - f) * fade });
        }
        const k = Math.max(0.02, clamp(e * 3)) * beat * (big ? 1 + 0.13 * Math.exp(-8 * (e - (tier - 1) * 0.58)) : 1);
        const icon = big ? [10, 12, 13, 14][tier - 1] : intro ? 15 : 13;
        m.image(this.art[icon], x, y - r * 0.69, size * 0.31 * k, size * 0.31 * k, fade, 0.095 * Math.sin(e * 5));
        const t = this.config.texts;
        const title = big ? ['BIG WIN', 'MEGA WIN', 'EPIC WIN', 'LEGENDARY WIN'][tier - 1] : intro ? t.shrine : t.totalWin;
        m.text(title, x, y - r * 0.045, size * (big ? 0.109 : 0.071) * k, color, size * 0.96, true);
        const value = intro ? fill(t.spinsLeft, { left: s.left, mult: s.mult }) : amount(Math.round((big ? s.won : s.total) * (1 - (1 - clamp(e / 1.94)) ** 3)));
        m.text(value, x, y + r * 0.43, size * (intro ? 0.069 : 0.102), ivory, size * 0.94, true);
        m.text(
            intro
                ? t.freeSpins
                : big
                  ? fill(t.ofBet, { times: (s.won / 10 / this.config.bets[s.bet]).toFixed(1) })
                  : fill(t.roundsFree, { rounds: s.rounds }),
            x,
            y + r * 0.77,
            15,
            color,
            size * 0.8,
        );
        m.text(t.skip, x, y + r * 1.35, 14);
        this.buttons.push({ x: w / 2, y: h / 2, w, h, action: 'skip' });
    }
}
