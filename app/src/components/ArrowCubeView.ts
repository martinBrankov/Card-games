import { glass } from '../../../shared/gameSkin';
import { GlassPanes } from '../elements/base/glass';
import { beginGlassFrame } from '../elements/base/glassCanvas';
import { Rectangle, Sprite, Texture, type FederatedPointerEvent } from 'pixi.js';
import type { Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { ArrowCubeScene, EMPTY_TEXTS, type CubeAction, type CubeFrame } from './ArrowCubeScene';

interface Config { texts: typeof EMPTY_TEXTS }
interface Commands { resize: { width: number; height: number; topInset?: number }; frame: CubeFrame }

/** Pixi adapter. Upload the canvas only on an interaction or during an animation. */
export class ArrowCubeView extends Component<Config, Commands, { action: CubeAction }> {
    private readonly panes = new GlassPanes();
    private readonly surface = document.createElement('canvas');
    private readonly brush = this.surface.getContext('2d')!;
    private readonly picture = new Sprite();
    private readonly board = new ArrowCubeScene(action => this.notify('action', action));
    private viewport = { width: 0, height: 0, topInset: 0 };
    private pointer?: number;
    private redraw = 0;

    constructor(settings?: Settings<Config>, context?: ComponentContext) {
        super('ArrowCubeView', { texts: EMPTY_TEXTS }, settings, context);
        this.addChild(this.panes, this.picture);
        this.eventMode = 'static';
        this.onCommand('resize', ({ width, height, topInset = 0 }) => {
            if (!width || !height) return;
            this.pointer = undefined;
            this.board.resetMotion();
            this.viewport = { width, height, topInset };
            const scale = Math.min(2, window.devicePixelRatio || 1, 2560 / Math.max(width, height));
            this.surface.width = Math.ceil(width * scale);
            this.surface.height = Math.ceil(height * scale);
            this.brush.setTransform(this.surface.width / width, 0, 0, this.surface.height / height, 0, 0);
            const old = this.picture.texture;
            this.picture.texture = Texture.from(this.surface, true);
            if (old !== Texture.EMPTY) old.destroy(true);
            this.picture.width = width;
            this.picture.height = height;
            this.hitArea = new Rectangle(0, 0, width, height);
            this.render();
        });
        this.onCommand('frame', state => {
            this.board.update(state);
            this.render();
        });
        this.on('pointerdown', (event: FederatedPointerEvent) => {
            if (this.pointer !== undefined) return;
            this.pointer = event.pointerId;
            this.board.down(event.getLocalPosition(this));
        });
        this.on('pointermove', (event: FederatedPointerEvent) => {
            if (this.pointer !== event.pointerId) return;
            this.board.move(event.getLocalPosition(this));
            this.schedule();
        });
        this.on('pointerup', (event: FederatedPointerEvent) => {
            if (this.pointer !== event.pointerId) return;
            this.pointer = undefined;
            this.board.up(event.getLocalPosition(this));
            this.schedule();
        });
        const cancel = (event: FederatedPointerEvent) => {
            if (event.pointerId === this.pointer) this.pointer = undefined;
        };
        this.on('pointercancel', cancel);
        this.on('pointerupoutside', cancel);
        this.addSubscription(() => {
            cancelAnimationFrame(this.redraw);
            if (this.picture.texture !== Texture.EMPTY) this.picture.texture.destroy(true);
        });
    }

    private schedule() {
        if (this.redraw) return;
        this.redraw = requestAnimationFrame(() => {
            this.redraw = 0;
            this.render();
        });
    }

    protected render() {
        const { width, height } = this.viewport;
        if (!width || this.destroyed) return;
        if (glass) beginGlassFrame(this.surface, this.panes, width, height);
        const motion = this.board.draw(this.brush, width, height, this.config.texts, performance.now(), !!this.viewport.topInset);
        this.picture.texture.source.update();
        if (motion) this.schedule();
    }
}
