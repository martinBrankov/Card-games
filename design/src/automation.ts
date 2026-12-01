import { Rectangle, Texture } from 'pixi.js';
import type { Frame } from './canvas/Frame';
import { kindOf, pathOf, walkParts } from './canvas/parts';
import type { Workspace } from './canvas/Workspace';
import { LIBRARY, PAGES, pageOf } from './library';

/** A part as the agent sees it: where it is and every setting it has. */
export interface InspectedPart {
    path: string;
    label: string;
    kind: string;
    depth: number;
    /** Position in its parent (what `place()` / `position.set()` set). */
    position: { x: number; y: number };
    /** Box on the frame, in frame px (390 × 796 for a game). */
    bounds: { x: number; y: number; width: number; height: number };
    visible: boolean;
    config: unknown;
}

/**
 * What the MCP server (mcp/server.mjs) calls in a headless browser: `globalThis.design`.
 * - `frames()` – every frame (library entries and scenes) with its page and source file
 * - `inspect(id)` – the frame's parts tree: paths, positions, bounds and full config
 * - `capture(id)` – a PNG data URL of the frame
 * Each call opens the frame's page and waits until it is built.
 */
export function installAutomation(workspace: Workspace, goTo: (id: string) => Promise<void>): void {
    const ready = async (id: string): Promise<Frame> => {
        await goTo(id);
        const frame = workspace.frame(id);
        if (!frame) throw new Error(`No frame „${id}“`);
        for (let i = 0; i < 600 && (frame.state === 'loading' || frame.state === 'empty'); i++) await new Promise((r) => requestAnimationFrame(r));
        if (frame.state === 'error') throw new Error(`${id}: ${frame.error}`);
        return frame;
    };
    const design = {
        pages: () => PAGES,
        frames: () => [
            ...LIBRARY.map((e) => ({ id: e.id, name: e.name, level: e.level, page: pageOf(e), file: e.file })),
            ...workspace.frames.filter((f) => f.isScene).map((f) => ({ id: f.entry.id, name: f.entry.name, level: 'scene', page: pageOf(f.entry), file: f.entry.file })),
        ],
        async inspect(id: string) {
            const frame = await ready(id);
            const parts: InspectedPart[] = walkParts(frame.root).map(({ part, depth }) => {
                const b = part.getBounds();
                const a = frame.view.toLocal({ x: b.x, y: b.y });
                const z = frame.view.toLocal({ x: b.x + b.width, y: b.y + b.height });
                return {
                    path: pathOf(part, frame.root),
                    label: String(part.label),
                    kind: kindOf(part),
                    depth,
                    position: { x: round(part.x), y: round(part.y) },
                    bounds: { x: round(a.x), y: round(a.y), width: round(z.x - a.x), height: round(z.y - a.y) },
                    visible: part.visible,
                    config: plain(part.settings),
                };
            });
            return { id, name: frame.entry.name, file: frame.entry.file, size: { width: frame.width, height: frame.height }, state: frame.gameState() ?? null, parts };
        },
        async capture(id: string, part?: string) {
            const frame = await ready(id);
            await new Promise((r) => requestAnimationFrame(r));
            const target = part ? frame.part(part) : null;
            const region = target ? localBox(frame, target) : new Rectangle(0, 0, frame.width, frame.height);
            const renderer = (globalThis as { __PIXI_APP__?: { renderer: { extract: { base64(o: object): Promise<string> } } } }).__PIXI_APP__!.renderer;
            return renderer.extract.base64({ target: frame.view, frame: region, format: 'png', resolution: 2 });
        },
    };
    Object.assign(globalThis, { design });
}

function localBox(frame: Frame, part: { getBounds(): { x: number; y: number; width: number; height: number } }): Rectangle {
    const b = part.getBounds();
    const a = frame.view.toLocal({ x: b.x, y: b.y });
    const z = frame.view.toLocal({ x: b.x + b.width, y: b.y + b.height });
    return new Rectangle(Math.floor(a.x) - 4, Math.floor(a.y) - 4, Math.ceil(z.x - a.x) + 8, Math.ceil(z.y - a.y) + 8);
}

/** Config as JSON: textures by their name, functions marked, cycles cut. */
function plain(value: unknown, depth = 0): unknown {
    if (value === null || typeof value !== 'object') return typeof value === 'function' ? 'ƒ' : value;
    if (value instanceof Texture) return { texture: value.label ?? value.source?.label ?? 'Texture' };
    if (depth > 6) return '…';
    if (Array.isArray(value)) return value.map((v) => plain(v, depth + 1));
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return `[${proto?.constructor?.name ?? 'object'}]`;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v, depth + 1)]));
}

function round(v: number): number {
    return Math.round(v * 10) / 10;
}
