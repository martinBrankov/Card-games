import { GlassPanes } from '../elements/base/glass';
import { beginGlassFrame } from '../elements/base/glassCanvas';
import { Rectangle, Sprite, Texture, type FederatedPointerEvent } from 'pixi.js';
import { popupBlur } from './base/popupBlur';
import { Component, type ComponentContext } from './base/Component';
import type { Settings } from '../elements';
import { Interface, type Action, type ExpeditionTexts } from './expeditions/interface';
import type { VoyageScene } from './expeditions/VoyageScene';
import type { Scene } from './expeditions/Scene';
import type { ExpeditionFrame, Input } from './expeditions/world';

type Size = { width: number; height: number; topInset?: number };
type Commands = { resize: Size; frame: ExpeditionFrame; sample: number };
export interface ExpeditionViewConfig {
    pirate: boolean;
    /** The adventures pack's address (`host.packUrl`): models, horizons, ground, icons; '' = drawn shapes. */
    models: string;
    /** The folder of the voyage's ships, chests and islands (Pirate Seas). */
    voyage: string;
    texts: ExpeditionTexts;
}
type Config = ExpeditionViewConfig;
type Output = { action: Action; controls: Input };

/** No words of its own: the game gives them (`game/expeditions/objectives.ts`, `EXPEDITION_TEXTS`). */
const DEFAULTS: Config = {
    pirate: false,
    models: '',
    voyage: '',
    texts: {
        missions: Object.fromEntries((['dragon', 'dino', 'shark', 'island', 'pirate', 'kingdom', 'jeep', 'eagle', 'city', 'space', 'west', 'lion'] as const).map((m) => [m, { title: '', label: '' }])) as ExpeditionTexts['missions'],
        noWebgl: '', loading: '', metres: '{n}', metresUp: '{n}', coins: '{n}', materials: '', speed: '{n}', hold: '', tapArrow: '',
        helpTouch: '', helpKeys: '', pause: '', won: '', spent: '', timeUp: '', progress: '', resume: '', again: '', restart: '',
    },
};

/** Adapter for the catalog and editor. */
export class ExpeditionView extends Component<Config, Commands, Output> {
    private readonly backdrop = { color: 0x061325, alpha: 0x88 / 255 };
    get controlsShade() {
        return this.hud.modal ? this.backdrop : null;
    }
    private readonly panes = new GlassPanes(this.frost);
    private hud = new Interface((action) => this.notify('action', action), this.context.dialogCrest?.source.resource, this.config.texts, this.uiLook, this.config.models && this.config.models + 'art/', this.config.voyage);
    private scene = new Sprite();
    private layer = new Sprite();
    private world?: Scene | VoyageScene;
    private state?: ExpeditionFrame;
    private size: Size = { width: 1, height: 1 };
    private failed = false;
    readonly sceneReady?: Promise<void>;
    constructor(settings?: Settings<Config>, context?: ComponentContext) {
        super('ExpeditionView', DEFAULTS, settings, context);
        const nav = this.uiLook.table?.navigation;
        if (nav && this.uiLook.table?.palette.adventure) {
            const pause = () => this.hud.pause();
            nav.pause = pause;
            this.once('destroyed', () => { if (nav.pause === pause) delete nav.pause; });
        }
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
            if (this.world && this.state && !this.hud.started && this.hud.needsRedraw) {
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
        this.sceneReady = this.loadScene(this.config.pirate);
    }
    /** Keep the original expedition playable if a pirate asset cannot be fetched. */
    private async loadScene(pirate: boolean): Promise<void> {
        try {
            const Renderer = pirate ? (await import('./expeditions/VoyageScene')).VoyageScene : (await import('./expeditions/Scene')).Scene;
            if (this.destroyed) return;
            this.world = new Renderer(() => this.render(), () => {
                this.world?.destroy();
                this.world = undefined;
                void this.loadScene(false);
            }, this.config.models, this.config.voyage);
            this.resizeLayers();
        } catch (error) {
            if (this.destroyed) return;
            this.world?.destroy();
            this.world = undefined;
            console.warn('ExpeditionView unavailable', error);
            if (pirate) return this.loadScene(false);
            this.failed = true;
            this.render();
        }
    }
    private resizeLayers() {
        const { width: w, height: h, topInset = 0 } = this.size;
        this.hitArea = new Rectangle(0, 0, w, h);
        this.hud.resize(w, h);
        this.scene.y = -topInset;
        this.world?.resize(w, h + topInset, topInset);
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
