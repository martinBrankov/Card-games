import { Container, Graphics, Text } from 'pixi.js';
import type { Injector } from '@app/core/di/Injector';
import type { PartChange } from '../model/types';
import type { BuildContext, Built, GoldKit, LibraryEntry } from '../library';
import { partAt, type Part } from './parts';

const TITLE_STYLE = { fontFamily: 'system-ui, sans-serif', fontSize: 13, fill: 0xaab4c0 };
const BACKGROUND = { elements: 0x0f1720, components: 0x0f1720, games: 0x000000 };
const BORDER = 0x2c3542;
/** Height of the title above a frame, in screen pixels (it keeps its size at any zoom). */
export const TITLE_HEIGHT = 22;

export type FrameState = 'empty' | 'loading' | 'ready' | 'error';

/**
 * One artboard on the canvas: a library entry built with the real app classes, clipped to its
 * size, with its name above it. Rebuilt from scratch when its changes are reset.
 */
export class Frame {
    readonly view = new Container({ label: 'frame' });
    /** The entry's content goes in here (clipped). */
    readonly content = new Container({ label: 'frame-content' });
    readonly title: Text;
    width = 320;
    height = 200;
    state: FrameState = 'empty';
    error: string | null = null;

    private readonly background = new Graphics();
    private readonly clip = new Graphics();
    private built: Built | null = null;
    private scope: Injector | null = null;

    constructor(
        readonly entry: LibraryEntry,
        private readonly injector: Injector,
        private readonly gold: () => GoldKit | null,
    ) {
        this.title = new Text({ text: entry.name, style: TITLE_STYLE });
        this.title.anchor.set(0, 1);
        this.content.mask = this.clip;
        this.view.addChild(this.background, this.content, this.clip, this.title);
    }

    /** The node parts are addressed from. */
    get root(): Container {
        return this.built?.root ?? this.built?.view ?? this.content;
    }

    /** Build the content, wait until it is complete, then apply the saved changes. */
    async build(changes: Record<string, PartChange>): Promise<void> {
        this.dispose();
        this.state = 'loading';
        this.scope = this.injector.child();
        const scope = this.scope;
        const ctx: BuildContext = {
            create: (type, settings) => scope.create(type, settings ?? {}),
            gold: this.gold(),
            injector: scope,
        };
        try {
            const built = await this.entry.build(ctx);
            // Rebuilt or disposed while a game's code was loading: this build is stale.
            if (this.scope !== scope) {
                built.dispose?.();
                return;
            }
            this.built = built;
            this.width = built.width;
            this.height = built.height;
            this.content.addChild(built.view);
            this.drawBox();
            await built.ready;
            this.state = 'ready';
            this.applyAll(changes);
        } catch (error) {
            console.error(this.entry.id, error);
            this.state = 'error';
            this.error = String((error as Error)?.message ?? error);
            this.drawBox();
        }
    }

    /** Apply every saved change (after a build). */
    applyAll(changes: Record<string, PartChange>): void {
        for (const [path, change] of Object.entries(changes)) this.apply(path, change);
    }

    /** Apply one change to its part. Returns false when the path no longer matches a part. */
    apply(path: string, change: PartChange): boolean {
        const part = partAt(path, this.root);
        if (!part) return false;
        try {
            if (change.config) part.configure(change.config as never);
            if (change.position) part.position.set(change.position.x, change.position.y);
        } catch (error) {
            console.warn(`change ${this.entry.id} ${path}`, error);
        }
        return true;
    }

    /** The game's state (game frames only). */
    gameState(): { value: unknown; tags: string[] } | undefined {
        return this.built?.state?.();
    }

    /** A scene frame (`games/belot@s1`): a picture of a paused game, no live parts. */
    get isScene(): boolean {
        return this.entry.id.includes('@');
    }

    part(path: string): Part | null {
        return partAt(path, this.root);
    }

    /** Keep the title the same size on screen at any zoom. */
    setZoom(zoom: number): void {
        this.title.scale.set(1 / zoom);
        this.title.position.set(0, -4 / zoom);
        // like Figma: no title when it would be wider than the frame on screen
        this.title.visible = this.title.width <= this.width + 1;
    }

    /** Let taps through to the parts (play mode) or not (editing). */
    setInteractive(on: boolean): void {
        this.content.interactiveChildren = on;
    }

    dispose(): void {
        this.built?.dispose?.();
        if (this.built && !this.built.view.destroyed) this.built.view.destroy({ children: true });
        this.built = null;
        this.content.removeChildren();
        this.scope?.dispose();
        this.scope = null;
        this.state = 'empty';
        this.error = null;
    }

    private drawBox(): void {
        const color = BACKGROUND[this.entry.level];
        this.background.clear().rect(0, 0, this.width, this.height).fill(color).stroke({ color: this.state === 'error' ? 0xd0453a : BORDER, width: 1 });
        this.clip.clear().rect(0, 0, this.width, this.height).fill(0xffffff);
    }
}
