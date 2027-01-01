import type { Container } from 'pixi.js';
import { TextPlate, type NoticeTone } from '../../components';
import { messagePlate } from '../../game/base/messages';
import type { ContainerGameHost } from '../game/ContainerGameHost';

const TICK_MS = 200;
const GOLD = 0xffd36a;
/** The games are laid out on this width. */
const FRAME = 400;
/** A plate lower than this part of the screen is not the message under the title. */
const TOP_PART = 0.35;

interface Line { text: string; tone: NoticeTone }

/**
 * What the page tells the players of an online game (a lost connection, somebody who left). There is one place for
 * messages: the game's own plate under the title says it (`TextPlate`, `setNotice`) instead of its text. A game without
 * such a plate gets one of the same kind. Before the scene is there, and at Belot's own table, it is an element of the
 * page that looks the same (`.table-notes` in play.css).
 */
export class Notices {
    /** The online game of the page. */
    static host: ContainerGameHost | null = null;
    private static readonly lines = new Map<object, Line>();
    private static plate: TextPlate | null = null;
    private static own: TextPlate | null = null;
    private static node: HTMLElement | null = null;
    private static ticking?: ReturnType<typeof setInterval>;

    /** `key`: one line each; the newest is the one that is seen. */
    static set(key: object, line: Line | null): void {
        this.lines.delete(key);
        if (line) this.lines.set(key, line);
        clearInterval(this.ticking);
        this.show();
        // the game may put its plate away or build a new one meanwhile
        if (this.lines.size) this.ticking = setInterval(() => this.show(), TICK_MS);
    }

    private static show(): void {
        const line = [...this.lines.values()].at(-1) ?? null;
        const scene = line && this.ready();
        const plate = scene ? this.gamePlate(scene.view) ?? this.ownPlate(scene) : null;
        if (this.plate && this.plate !== plate && !this.plate.destroyed) this.plate.commands.emit('setNotice', null);
        this.plate = plate;
        plate?.commands.emit('setNotice', line);
        if (this.own && this.own !== plate) {
            if (!this.own.destroyed) this.own.destroy({ children: true });
            this.own = null;
        }
        if (!line || plate) {
            this.node?.remove();
            this.node = null;
            return;
        }
        if (!this.node) {
            this.node = document.createElement('div');
            this.node.className = 'table-notes';
            this.node.setAttribute('role', 'status');
            this.node.append(document.createElement('div'));
            document.body.append(this.node);
        }
        const text = this.node.children[0];
        text.className = line.tone;
        if (text.textContent !== line.text) text.textContent = line.text;
    }

    /** The host, once its scene is what the player sees. */
    private static ready(): ContainerGameHost | null {
        const { host } = this;
        if (!host || host.view.destroyed || document.body.classList.contains('game-loading') || !host.content.children.length) return null;
        for (let at: Container | null = host.view; at; at = at.parent) if (!seen(at)) return null;
        return host;
    }

    /** The plate under the title where the game itself speaks. */
    private static gamePlate(view: Container): TextPlate | null {
        const top = (plate: TextPlate) => plate.getGlobalPosition().y;
        const limit = (Notices.host?.sceneSize.height ?? 0) * TOP_PART + view.getGlobalPosition().y;
        return plates(view).filter((plate) => plate !== this.own && plate.speaks && top(plate) < limit).sort((a, b) => top(a) - top(b))[0] ?? null;
    }

    private static ownPlate(host: ContainerGameHost): TextPlate {
        if (!this.own || this.own.destroyed) {
            this.own = host.create(TextPlate, messagePlate(GOLD)).asHint(false);
            host.content.addChild(this.own);
        }
        const { width } = host.sceneSize;
        const scale = Math.min(width / FRAME, 1.2);
        this.own.scale.set(scale);
        this.own.position.set((width - this.own.layoutWidth * scale) / 2, 6);
        return this.own;
    }
}

const seen = (node: Container): boolean => node.visible && node.renderable && node.alpha > 0.01;

function plates(node: Container, found: TextPlate[] = []): TextPlate[] {
    if (!seen(node)) return found;
    if (node instanceof TextPlate) found.push(node);
    else for (const child of node.children) plates(child, found);
    return found;
}
