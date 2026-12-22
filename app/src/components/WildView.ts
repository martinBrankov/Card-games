import { GlassPanes } from '../elements/base/glass';
import { beginGlassFrame } from '../elements/base/glassCanvas';
import { Rectangle, Sprite, Texture, type FederatedPointerEvent } from 'pixi.js';
import { popupBlur } from './base/popupBlur';
import { Component, type ComponentContext } from './base/Component';
import type { Settings } from '../elements';
import { Interface, type Action, type WildTexts } from './wild/interface';
import type { ValleyRenderer } from './wild/World';
import type { Valley, Controls } from './wild/valley';

type Size = { width: number; height: number; topInset?: number };
type Commands = { resize: Size; frame: Valley; sample: number };
type Output = { action: Action; controls: Controls };
export interface WildViewConfig {
    texts: WildTexts;
    /** The wild pack's address for the 3D animals and trees (`host.packUrl`); '' = drawn ones. */
    models: string;
}
/** No words of its own: the game gives them (`game/wild/config.ts`). */
const DEFAULTS: WildViewConfig = {
    models: '',
    texts: {
        packs: ['', '', ''], camps: ['', '', '', '', ''], north: '', reload: '', title: '', banner: '', progress: '', metres: '{n}', hunt: '', howl: '',
        keys: '', claim: '', touchHint: '', keyHint: '', lookHint: '', pause: '', won: '', lost: '', rules: [], standing: '', resume: '', freePlay: '', again: '', newGame: '',
    },
};

/** Adapter for the catalog and editor. The standalone player uses these surfaces directly. */
export class WildView extends Component<WildViewConfig, Commands, Output> {
    private readonly backdrop = { color: 0x09131f, alpha: 0x76 / 255 };
    get controlsShade() {
        return this.hud.modal ? this.backdrop : null;
    }
    private readonly panes = new GlassPanes(this.frost);
    private hud = new Interface((action) => this.notify('action', action), this.context.dialogCrest?.source.resource, this.config.texts, this.uiLook);
    private scene = new Sprite();
    private layer = new Sprite();
    private world?: ValleyRenderer;
    private state?: Valley;
    private size: Size = { width: 1, height: 1 };
    private failed = false;
    readonly sceneReady?: Promise<void>;
    constructor(settings?: Settings<WildViewConfig>, context?: ComponentContext) {
        super('WildView', DEFAULTS, settings, context);
        this.addChild(this.scene, this.panes, this.layer);
        this.eventMode = 'static';
        this.onCommand('resize', (size) => {
            this.size = size;
            this.resizeLayers();
        });
        this.onCommand('frame', (s) => {
            this.state = s;
            this.render();
        });
        this.onCommand('sample', (dt) => {
            if (this.world && this.state && !this.hud.started && this.hud.animatingHint) {
                this.drawHud();
                this.layer.texture.source.update();
            }
            if (this.world && this.hud.started && !this.hud.modal) this.notify('controls', this.hud.read(dt));
        });
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            const pos = e.getLocalPosition(this);
            this.hud.down(e.pointerId, pos.x, pos.y);
        });
        this.on('globalpointermove', (e: FederatedPointerEvent) => {
            const pos = e.getLocalPosition(this);
            this.hud.move(e.pointerId, pos.x, pos.y);
        });
        for (const type of ['pointerup', 'pointercancel', 'pointerupoutside'] as const)
            this.on(type, (e: FederatedPointerEvent) => this.hud.up(e.pointerId));
        this.sceneReady = import('./wild/World')
            .then(({ createWorld }) => {
                if (this.destroyed) return;
                this.world = createWorld(() => this.render(), this.config.models);
                this.resizeLayers();
            })
            .catch((error) => {
                if (this.destroyed) return;
                this.failed = true;
                console.warn('WildView unavailable', error);
                this.render();
            });
    }
    private resizeLayers() {
        const { width: w, height: h, topInset = 0 } = this.size;
        this.hitArea = new Rectangle(0, 0, w, h);
        this.hud.resize(w, h);
        this.scene.y = -topInset;
        this.world?.resize(w, h + topInset);
        const bind = (sprite: Sprite, canvas: HTMLCanvasElement) => {
            if (sprite.texture !== Texture.EMPTY) sprite.texture.destroy(true);
            sprite.texture = Texture.from(canvas, true);
            sprite.width = w;
            sprite.height = sprite === this.scene ? h + topInset : h;
        };
        bind(this.layer, this.hud.canvas);
        if (this.world) bind(this.scene, this.world.canvas);
        this.render();
    }
    private drawHud() {
        if (!this.state) return;
        if (this.uiLook.glass) beginGlassFrame(this.hud.canvas, this.panes, this.size.width, this.size.height);
        this.hud.draw(this.state, this.world, this.failed);
    }
    protected render() {
        if (!this.state) return;
        if (this.world) {
            this.world.draw(this.state);
            this.scene.texture.source.update();
        }
        this.drawHud();
        popupBlur(this.scene, !!this.hud.modal);
        if (this.layer.texture !== Texture.EMPTY) this.layer.texture.source.update();
    }
    override destroy() {
        if (this.destroyed) return;
        this.hud.destroy();
        this.world?.destroy();
        for (const sprite of [this.layer, this.scene]) if (sprite.texture !== Texture.EMPTY) sprite.texture.destroy(true);
        super.destroy({ children: true });
    }
}
