import { styleCaption, glassDialog, glassFace, GlassPanes } from '../elements/base/glass';
import { Container, Graphics, Rectangle, Sprite, Text, Texture, type FederatedPointerEvent } from 'pixi.js';
import { Component, type ComponentContext } from './base/Component';
import type { Settings } from '../elements';
import type { VoxelScene } from './voxel/VoxelScene';
import type { VoxelFrame, VoxelInput, VoxelPalette } from './voxel/types';

export type { VoxelFrame, VoxelInput, VoxelPalette, VoxelBlockLook, VoxelCell, VoxelFigure, VoxelHud, VoxelResult, VoxelSize } from './voxel/types';

/** Texts of the HUD (the game gives them in Bulgarian). */
export interface VoxelViewTexts {
    dig: string;
    place: string;
    again: string;
    /** Under the 3D picture when WebGL is missing. */
    unavailable: string;
}

export interface VoxelViewConfig {
    texts: VoxelViewTexts;
    /** The atlas of block tiles (`palette` says which tile is which); null: flat colours. */
    assets: { atlas: string | null };
    palette: VoxelPalette;
}

type Size = { width: number; height: number; topInset?: number };
export type VoxelViewCommands = { resize: Size; frame: VoxelFrame; sample: number };
export type VoxelViewOutput = { controls: VoxelInput; again: void };

const DEFAULTS: VoxelViewConfig = {
    texts: { dig: 'Копай', place: 'Сложи', again: 'Нова игра', unavailable: '3D не се поддържа на това устройство' },
    assets: { atlas: null },
    palette: { columns: 1, rows: 1, blocks: {} },
};
const STICK = 56;
const TURN_PER_PIXEL = 0.0088;
const KEY_TURN = 2.4;
const NOTICE_FILL = 0x0b1420;
const CRYSTAL = 0x6ff2ff;
const BLOCK = 0xc98a4b;
const DIG_COLOR = 0xf0a63a;
const PLACE_COLOR = 0x3fb9a5;

type Button = { kind: 'dig' | 'place'; x: number; y: number; r: number };

/**
 * A third-person world of blocks for phones and keyboards: the 3D picture (`voxel/VoxelScene`, three.js, loaded
 * lazily) under a HUD — crystals and blocks, a sun that moves to sunset, a notice line, a stick on the left half,
 * a drag on the right half that turns the camera, two round buttons (dig, place), the result with „Нова игра“.
 * Keyboard: W A S D or the stick keys move, Q E or ← → turn, Space digs, F places.
 *
 * Commands: `resize`, `frame` (what to show), `sample` (once per display frame: sends `controls`).
 * Output: `controls` (the input of that frame), `again` (the result's button).
 */
export class VoxelView extends Component<VoxelViewConfig, VoxelViewCommands, VoxelViewOutput> {
    private readonly picture = new Sprite();
    private readonly hud = new Container();
    private readonly bar = new Graphics();
    private readonly crystals = new Text({ text: '' });
    private readonly blocks = new Text({ text: '' });
    private readonly notice = new Container();
    private readonly stick = new Graphics();
    private readonly panes = new GlassPanes(this.frost);
    private readonly buttons = new Graphics();
    private readonly labels = { dig: new Text({ text: '' }), place: new Text({ text: '' }) };
    private readonly result = new Container();
    private world?: VoxelScene;
    private frame?: VoxelFrame;
    private size: Size = { width: 1, height: 1 };
    private dt = 0;
    private failed = false;
    private shownResult: string | null = null;
    private shownNotice: string | null = null;
    // input
    private readonly keys = new Set<string>();
    private readonly held = new Map<number, 'dig' | 'place'>();
    private stickId: number | null = null;
    private stickFrom = { x: 0, y: 0 };
    private stickAt = { x: 0, y: 0 };
    private dragId: number | null = null;
    private dragX = 0;
    private turn = 0;
    private againButton: Rectangle | null = null;
    readonly sceneReady: Promise<void>;

    constructor(settings?: Settings<VoxelViewConfig>, context?: ComponentContext) {
        super('VoxelView', DEFAULTS, settings, context);
        const font = this.context.theme.font;
        for (const text of [this.crystals, this.blocks]) text.style = { fontFamily: font, fontSize: 17, fontWeight: '800', fill: 0xffffff };
        for (const [kind, text] of Object.entries(this.labels)) {
            text.style = { fontFamily: font, fontSize: 15, fontWeight: '800', fill: 0xffffff, stroke: { color: 0x10202a, width: 3 } };
            text.anchor.set(0.5, 0.5);
            text.text = this.config.texts[kind as 'dig' | 'place'];
        }
        this.hud.addChild(this.bar, this.crystals, this.blocks, this.stick, this.panes, this.buttons, this.labels.dig, this.labels.place, this.notice, this.result);
        this.addChild(this.picture, this.hud);
        this.eventMode = 'static';
        this.onCommand('resize', (size) => {
            this.size = size;
            this.resizeLayers();
        });
        this.onCommand('frame', (frame) => {
            this.frame = frame;
            this.render();
        });
        this.onCommand('sample', (dt) => {
            this.dt = dt;
            if (!this.frame?.hud.result) this.notify('controls', this.read(dt));
        });
        this.on('pointerdown', (e: FederatedPointerEvent) => this.down(e));
        this.on('globalpointermove', (e: FederatedPointerEvent) => this.move(e));
        for (const type of ['pointerup', 'pointerupoutside', 'pointercancel'] as const) this.on(type, (e: FederatedPointerEvent) => this.up(e.pointerId));
        window.addEventListener('keydown', this.keyDown);
        window.addEventListener('keyup', this.keyUp);
        window.addEventListener('blur', this.clearKeys);
        this.sceneReady = import('./voxel/VoxelScene')
            .then(({ VoxelScene }) => {
                if (this.destroyed) return;
                const atlas = this.loadedTexture(this.config.assets.atlas)?.source.resource as CanvasImageSource | undefined;
                this.world = new VoxelScene(this.config.palette, atlas ?? null);
                this.resizeLayers();
            })
            .catch((error: unknown) => {
                if (this.destroyed) return;
                this.failed = true;
                console.warn('VoxelView unavailable', error);
                this.render();
            });
    }

    // ---- input --------------------------------------------------------------------------------------------------

    private buttonList(): Button[] {
        const { width: w, height: h } = this.size;
        const r = Math.max(36, Math.min(46, w * 0.11));
        return [
            { kind: 'dig', x: w - r - 18, y: h - r * 2 - 58, r },
            { kind: 'place', x: w - r * 2 - 40, y: h - r - 24, r },
        ];
    }

    private down(e: FederatedPointerEvent) {
        const { x, y } = e.getLocalPosition(this);
        if (this.frame?.hud.result) {
            if (this.againButton?.contains(x, y)) this.notify('again');
            return;
        }
        const button = this.buttonList().find((b) => Math.hypot(x - b.x, y - b.y) <= b.r + 8);
        if (button) this.held.set(e.pointerId, button.kind);
        else if (x < this.size.width * 0.45 && this.stickId === null) {
            this.stickId = e.pointerId;
            this.stickFrom = { x, y };
            this.stickAt = { x, y };
        } else if (this.dragId === null) {
            this.dragId = e.pointerId;
            this.dragX = x;
        }
        this.drawControls();
    }

    private move(e: FederatedPointerEvent) {
        if (e.pointerId !== this.stickId && e.pointerId !== this.dragId) return;
        const { x, y } = e.getLocalPosition(this);
        if (e.pointerId === this.stickId) {
            this.stickAt = { x, y };
            this.drawControls();
        } else {
            this.turn += (x - this.dragX) * TURN_PER_PIXEL;
            this.dragX = x;
        }
    }

    private up(id: number) {
        if (id === this.stickId) this.stickId = null;
        if (id === this.dragId) this.dragId = null;
        this.held.delete(id);
        this.drawControls();
    }

    private readonly keyDown = (e: KeyboardEvent) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        this.keys.add(e.code);
        if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    };
    private readonly keyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
    private readonly clearKeys = () => this.keys.clear();

    /** The controls of this frame; the drag's turn is used up. */
    private read(dt: number): VoxelInput {
        const key = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
        let forward = key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown');
        let side = key('KeyD') - key('KeyA');
        if (this.stickId !== null) {
            const dx = this.stickAt.x - this.stickFrom.x;
            const dy = this.stickAt.y - this.stickFrom.y;
            const length = Math.max(STICK, Math.hypot(dx, dy));
            side = dx / length;
            forward = -dy / length;
        }
        const turn = this.turn + (key('KeyE', 'ArrowRight') - key('KeyQ', 'ArrowLeft')) * KEY_TURN * dt;
        this.turn = 0;
        const holding = (kind: 'dig' | 'place') => [...this.held.values()].includes(kind);
        return { forward, side, turn, dig: holding('dig') || !!key('Space', 'KeyJ'), place: holding('place') || !!key('KeyF', 'KeyK', 'Enter') };
    }

    // ---- drawing ------------------------------------------------------------------------------------------------

    private resizeLayers() {
        const { width: w, height: h, topInset = 0 } = this.size;
        this.hitArea = new Rectangle(0, 0, w, h);
        this.picture.y = -topInset;
        this.world?.resize(w, h + topInset);
        if (this.world) {
            if (this.picture.texture !== Texture.EMPTY) this.picture.texture.destroy(true);
            this.picture.texture = Texture.from(this.world.canvas, true);
            this.picture.width = w;
            this.picture.height = h + topInset;
        }
        this.shownResult = null;
        this.render();
    }

    protected render() {
        const frame = this.frame;
        if (!frame) return;
        if (this.world) {
            this.world.draw(frame, this.dt);
            this.picture.texture.source.update();
        }
        this.drawBar(frame);
        this.drawControls();
        this.drawNotice(this.failed ? this.config.texts.unavailable : frame.hud.notice);
        this.drawResult(frame);
    }

    /** Crystals, blocks and the sun on its way to sunset. */
    private drawBar(frame: VoxelFrame) {
        const { width: w } = this.size;
        const { crystals, goal, blocks, day } = frame.hud;
        const g = this.bar.clear();
        const pill = (x: number, width: number) => g.roundRect(x, 12, width, 36, 18).fill({ color: NOTICE_FILL, alpha: 0.62 });
        pill(12, 104);
        pill(124, 86);
        // a crystal: a small diamond
        g.poly([34, 18, 44, 30, 34, 42, 24, 30]).fill(CRYSTAL).stroke({ color: 0xffffff, width: 1.5, alpha: 0.7 });
        // a block: a little cube
        g.poly([146, 22, 156, 27, 146, 32, 136, 27]).fill(0x7fc15a);
        g.poly([136, 27, 146, 32, 146, 42, 136, 37]).fill(BLOCK);
        g.poly([146, 32, 156, 27, 156, 37, 146, 42]).fill(0x9a6534);
        this.crystals.text = `${crystals} / ${goal}`;
        this.crystals.position.set(52, 20);
        this.crystals.style.fill = crystals >= goal ? 0xffe066 : 0xffffff;
        this.blocks.text = String(blocks);
        this.blocks.position.set(164, 20);
        // the sun: a track from the morning to the sunset
        const width = Math.min(150, w - 240);
        if (width > 50) {
            const x = w - width - 16;
            pill(x - 10, width + 20);
            g.roundRect(x, 28, width, 4, 2).fill({ color: 0xffffff, alpha: 0.25 });
            g.roundRect(x, 28, width * Math.min(1, day), 4, 2).fill(day > 0.8 ? 0xff7a45 : 0xffc94d);
            g.circle(x + width * Math.min(1, day), 30, 8).fill(day > 0.8 ? 0xff7a45 : 0xffd84d);
        }
    }

    private drawControls() {
        const frame = this.frame;
        const { height: h } = this.size;
        const s = this.stick.clear();
        this.panes.reset();
        if (!frame || frame.hud.result) {
            this.buttons.clear();
            this.labels.dig.visible = this.labels.place.visible = false;
            return;
        }
        if (this.stickId !== null) {
            const dx = this.stickAt.x - this.stickFrom.x;
            const dy = this.stickAt.y - this.stickFrom.y;
            const k = Math.min(1, STICK / Math.max(1, Math.hypot(dx, dy)));
            s.circle(this.stickFrom.x, this.stickFrom.y, STICK).fill({ color: 0xffffff, alpha: 0.12 }).stroke({ color: 0xffffff, width: 2, alpha: 0.45 });
            s.circle(this.stickFrom.x + dx * k, this.stickFrom.y + dy * k, 24).fill({ color: 0xffffff, alpha: 0.55 });
        } else {
            s.circle(84, h - 104, STICK).fill({ color: 0xffffff, alpha: 0.06 }).stroke({ color: 0xffffff, width: 2, alpha: 0.22 });
            s.circle(84, h - 104, 22).fill({ color: 0xffffff, alpha: 0.18 });
        }
        const b = this.buttons.clear();
        for (const button of this.buttonList()) {
            const ready = button.kind === 'dig' ? !!frame.dig : !!frame.place;
            const pressed = [...this.held.values()].includes(button.kind);
            const color = button.kind === 'dig' ? DIG_COLOR : PLACE_COLOR;
            if (this.uiLook.glass) {
                const { x, y, r } = button;
                this.panes.show(x - r, y - r, r * 2, r * 2, !ready ? 'disabled' : pressed ? 'pressed' : 'normal');
            } else b.circle(button.x, button.y, button.r).fill({ color, alpha: ready ? (pressed ? 1 : 0.86) : 0.32 }).stroke({ color: 0xffffff, width: pressed ? 4 : 2.5, alpha: ready ? 0.9 : 0.4 });
            if (button.kind === 'dig') {
                // a pick
                b.moveTo(button.x - 12, button.y + 13).lineTo(button.x + 8, button.y - 9).stroke({ color: 0x3b2410, width: 5, cap: 'round' });
                b.moveTo(button.x - 4, button.y - 15).quadraticCurveTo(button.x + 10, button.y - 13, button.x + 16, button.y + 1).stroke({ color: 0xeaf0f5, width: 5, cap: 'round' });
            } else {
                // a block
                const { x, y } = button;
                b.poly([x, y - 16, x + 13, y - 9, x, y - 2, x - 13, y - 9]).fill(0x7fc15a);
                b.poly([x - 13, y - 9, x, y - 2, x, y + 13, x - 13, y + 6]).fill(BLOCK);
                b.poly([x, y - 2, x + 13, y - 9, x + 13, y + 6, x, y + 13]).fill(0x9a6534);
            }
            const label = this.labels[button.kind];
            label.visible = true;
            const state = !ready ? 'disabled' : pressed ? 'pressed' : 'normal';
            if (this.uiLook.glass) styleCaption(label, this.frost.styles.active[state]);
            label.alpha = (ready ? 1 : 0.55) * (this.uiLook.glass ? this.frost.styles.active[state].textAlpha / 100 : 1);
            label.position.set(button.x, button.y + button.r + 12);
        }
    }

    private drawNotice(text: string | null) {
        if (text === this.shownNotice) return;
        this.shownNotice = text;
        this.notice.removeChildren().forEach((child) => child.destroy());
        if (!text) return;
        const { width: w } = this.size;
        const label = new Text({ text, style: { fontFamily: this.context.theme.font, fontSize: 17, fontWeight: '700', fill: 0xffffff, align: 'center', wordWrap: true, wordWrapWidth: Math.min(w - 60, 420) } });
        label.anchor.set(0.5, 0);
        const box = new Graphics().roundRect(-label.width / 2 - 16, -10, label.width + 32, label.height + 20, 16).fill({ color: NOTICE_FILL, alpha: 0.72 });
        this.notice.addChild(box, label);
        this.notice.position.set(w / 2, 66);
    }

    /** The end of a game: a card with the title, lines, stars and the button for a new game. */
    private drawResult(frame: VoxelFrame) {
        const result = frame.hud.result;
        const key = result ? JSON.stringify(result) : null;
        if (key === this.shownResult) return;
        this.shownResult = key;
        this.result.removeChildren().forEach((child) => child.destroy());
        this.againButton = null;
        if (!result) return;
        this.held.clear();
        this.stickId = this.dragId = null;
        const { width: w, height: h } = this.size;
        const font = this.context.theme.font;
        const width = Math.min(w - 40, 360);
        const shade = new Graphics().rect(0, 0, w, h).fill({ color: 0x050a12, alpha: 0.45 });
        const card = new Container();
        const title = new Text({ text: result.title, style: { fontFamily: font, fontSize: 26, fontWeight: '800', fill: 0xffe08a, align: 'center', wordWrap: true, wordWrapWidth: width - 40 } });
        title.anchor.set(0.5, 0);
        title.position.set(width / 2, 22);
        let y = title.y + title.height + 12;
        const stars = new Graphics();
        if (result.stars > 0) {
            for (let i = 0; i < 3; i++) {
                const cx = width / 2 + (i - 1) * 46;
                const points: number[] = [];
                for (let k = 0; k < 10; k++) {
                    const r = k % 2 ? 9 : 20;
                    const a = -Math.PI / 2 + (k * Math.PI) / 5;
                    points.push(cx + Math.cos(a) * r, y + 20 + Math.sin(a) * r);
                }
                stars.poly(points).fill(i < result.stars ? 0xffd34d : 0x3a4656).stroke({ color: 0xffffff, width: 1.5, alpha: 0.5 });
            }
            y += 52;
        }
        const lines = new Text({ text: result.lines.join('\n'), style: { fontFamily: font, fontSize: 16, fill: 0xdfe8f0, align: 'center', lineHeight: 24, wordWrap: true, wordWrapWidth: width - 40 } });
        lines.anchor.set(0.5, 0);
        lines.position.set(width / 2, y);
        y += lines.height + 20;
        const button = new Graphics();
        if (this.uiLook.glass) glassFace(button, this.frost, width / 2 - 100, y, 200, 50);
        else button.roundRect(width / 2 - 100, y, 200, 50, 25).fill(0xf0a63a).stroke({ color: 0xffffff, width: 2, alpha: 0.8 });
        const again = new Text({ text: this.config.texts.again, style: { fontFamily: font, fontSize: 19, fontWeight: '800', fill: this.uiLook.glass ? this.frost.ink : 0x1b1006 } });
        if (this.uiLook.glass) {
            styleCaption(again, this.frost.preset);
            again.alpha = this.frost.preset.textAlpha / 100;
        }
        again.anchor.set(0.5, 0.5);
        again.position.set(width / 2, y + 25);
        y += 72;
        const back = new Graphics();
        if (this.uiLook.glass) glassDialog(back, this.frost, 0, 0, width, y, 'smoke');
        else back.roundRect(0, 0, width, y, 22).fill({ color: 0x0e1a28, alpha: 0.92 }).stroke({ color: 0xffd34d, width: 2, alpha: 0.7 });
        card.addChild(back, title, stars, lines, button, again);
        card.position.set((w - width) / 2, Math.max(70, (h - y) / 2));
        this.againButton = new Rectangle(card.x + width / 2 - 100, card.y + y - 72, 200, 50);
        this.result.addChild(shade, card);
    }

    override destroy() {
        if (this.destroyed) return;
        window.removeEventListener('keydown', this.keyDown);
        window.removeEventListener('keyup', this.keyUp);
        window.removeEventListener('blur', this.clearKeys);
        this.world?.destroy();
        if (this.picture.texture !== Texture.EMPTY) this.picture.texture.destroy(true);
        super.destroy({ children: true });
    }
}
