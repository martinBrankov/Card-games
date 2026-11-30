import { Container } from 'pixi.js';
import type { Signal, SignalBus } from '../../elements';
import type { Injector } from '../di/Injector';
import type { NetworkClient } from '../net/NetworkClient';
import type { Message } from '../net/protocol';
import type { Stage } from '../Stage';
import type { Story, StoryInstance } from './types';

export interface ShowcaseElements {
    toolbar: HTMLElement;
    actions: HTMLElement;
    log: HTMLElement;
}

const MAX_LOG_LINES = 200;

/**
 * Component lab: pick a component from the list and it is mounted on the Pixi stage.
 * The choice is kept in the URL (#story=<id>) so a reload or a shared link opens it again.
 */
export class Showcase {
    private readonly layer = new Container({ label: 'showcase' });
    private current: { story: Story; instance: StoryInstance; scope: Injector } | null = null;
    private offResize: (() => void) | null = null;

    private readonly select: HTMLSelectElement;
    private readonly dot: HTMLSpanElement;
    private readonly logBody: HTMLDivElement;
    private readonly logCount: HTMLSpanElement;
    private readonly buildInfo: HTMLSpanElement;
    private logLines = 0;

    constructor(
        private readonly injector: Injector,
        private readonly stage: Stage,
        network: NetworkClient,
        bus: SignalBus,
        private readonly stories: Story[],
        private readonly el: ShowcaseElements,
    ) {
        this.stage.root.addChild(this.layer);

        // ---- toolbar
        this.dot = document.createElement('span');
        this.dot.className = 'conn-dot';
        this.dot.title = 'Връзка';

        this.select = document.createElement('select');
        this.select.setAttribute('aria-label', 'Компонент');
        // Group the list into <optgroup>s, keeping the order of first appearance
        const groups = new Map<string, HTMLOptGroupElement | null>();
        for (const s of stories) {
            const key = s.group ?? '';
            if (!groups.has(key)) {
                let og: HTMLOptGroupElement | null = null;
                if (key) {
                    og = document.createElement('optgroup');
                    og.label = key;
                    this.select.append(og);
                }
                groups.set(key, og);
            }
            const opt = new Option(s.name, s.id);
            (groups.get(key) ?? this.select).append(opt);
        }
        this.select.addEventListener('change', () => this.open(this.select.value));

        const reload = document.createElement('button');
        reload.textContent = '↻';
        reload.title = 'Презареди компонента';
        reload.addEventListener('click', () => this.current && this.open(this.current.story.id, true));

        el.toolbar.append(this.dot, this.select, reload);

        // ---- log panel
        const head = document.createElement('div');
        head.className = 'log-head';
        const title = document.createElement('span');
        title.textContent = 'Лог';
        this.buildInfo = document.createElement('span');
        this.buildInfo.className = 'build-info';
        this.logCount = document.createElement('span');
        head.append(title, this.buildInfo, this.logCount);
        head.addEventListener('click', () => el.log.classList.toggle('collapsed'));
        this.logBody = document.createElement('div');
        this.logBody.className = 'log-body';
        el.log.append(head, this.logBody);
        this.updateLogCount();

        // ---- network traffic + app bus signals → log
        const ev = network.events;
        ev.on('state').subscribe((s) => {
            this.dot.dataset.state = s;
            this.log(`● ${s}`, 'sys');
        });
        ev.on('sent').subscribe((m) => this.log(`→ ${formatMessage(m)}`, 'out'));
        ev.on('message').subscribe((m) => this.log(`← ${formatMessage(m)}`, m.error ? 'err' : 'in'));
        ev.on('error').subscribe((e) => this.log(`! ${e.message}`, 'err'));
        bus.signals$.subscribe((s) => this.logSignal(s));
        this.dot.dataset.state = network.state;

        window.addEventListener('hashchange', () => {
            const id = readHashStory();
            if (id && id !== this.current?.story.id) this.open(id);
        });
    }

    /** Open the story from the URL, or the first one. */
    start(): void {
        const id = readHashStory();
        this.open(id && this.stories.some((s) => s.id === id) ? id : this.stories[0].id);
    }

    open(id: string, force = false): void {
        const story = this.stories.find((s) => s.id === id);
        if (!story) return;
        if (!force && this.current?.story.id === id) return;

        this.close();
        this.select.value = id;
        writeHashStory(id);

        const scope = this.injector.child(); // everything the story creates is disposed with it
        try {
            const instance = story.create({
                injector: scope,
                stage: this.stage,
                create: (type, settings) => scope.create(type, settings),
                log: (text) => this.log(`[${story.name}] ${text}`),
                action: (label, fn) => this.addAction(label, fn),
            });
            this.layer.addChild(instance.view);
            this.current = { story, instance, scope };

            this.offResize = this.stage.onResize((w, h) => {
                if (instance.layout) instance.layout(w, h);
                else centre(instance.view, w, h);
            });
        } catch (err) {
            this.log(`✗ ${story.name}: ${(err as Error).message}`, 'err');
            console.error(err);
            scope.dispose();
        }
    }

    private close(): void {
        this.offResize?.();
        this.offResize = null;
        this.el.actions.replaceChildren();
        if (!this.current) return;
        const { instance, scope } = this.current;
        try {
            instance.destroy?.();
        } finally {
            if (!instance.view.destroyed) instance.view.destroy({ children: true });
            scope.dispose();
            this.current = null;
        }
    }

    private addAction(label: string, fn: () => void | Promise<void>): HTMLButtonElement {
        const btn = document.createElement('button');
        btn.textContent = label;
        btn.addEventListener('click', async () => {
            try {
                await fn();
            } catch (err) {
                this.log(`✗ ${label}: ${(err as Error).message}`, 'err');
            }
        });
        this.el.actions.append(btn);
        return btn;
    }

    /** Extra button in the top toolbar (e.g. mute). */
    addToolbarButton(label: string, title: string, fn: (btn: HTMLButtonElement) => void): HTMLButtonElement {
        const btn = document.createElement('button');
        btn.textContent = label;
        btn.title = title;
        btn.addEventListener('click', () => fn(btn));
        this.el.toolbar.append(btn);
        return btn;
    }

    /** Show an app-bus signal in the log: `◆ source › type payload`. */
    private logSignal(s: Signal): void {
        if (QUIET_SIGNALS.has(s.type)) return;
        const who = s.source ?? '?';
        const to = s.target ? ` → ${s.target}` : '';
        const payload = s.payload === undefined ? '' : ` ${safeJson(s.payload)}`;
        this.log(`◆ ${who}${to} › ${s.type}${payload}`, 'bus');
    }

    /** Small text in the log header, e.g. the build version. */
    setInfo(text: string): void {
        this.buildInfo.textContent = text;
    }

    log(text: string, kind: 'in' | 'out' | 'sys' | 'err' | 'bus' | '' = ''): void {
        const line = document.createElement('div');
        line.className = `log-line ${kind}`;
        const time = new Date().toTimeString().slice(0, 8);
        line.textContent = `${time}  ${text}`;
        const atBottom = this.logBody.scrollTop + this.logBody.clientHeight >= this.logBody.scrollHeight - 4;
        this.logBody.append(line);
        while (this.logBody.childElementCount > MAX_LOG_LINES) this.logBody.firstElementChild?.remove();
        if (atBottom) this.logBody.scrollTop = this.logBody.scrollHeight;
        this.logLines++;
        this.updateLogCount();
    }

    private updateLogCount(): void {
        this.logCount.textContent = `${this.logLines} ▾`;
    }
}

function centre(view: Container, w: number, h: number): void {
    const b = view.getLocalBounds();
    view.position.set(Math.round(w / 2 - (b.x + b.width / 2)), Math.round(h / 2 - (b.y + b.height / 2)));
}

/** Bus signals that would flood the log. */
const QUIET_SIGNALS = new Set(['stateChange', 'scroll', 'tick', 'visibility']);

function formatMessage(m: Message): string {
    const parts = [m.type];
    if (m.id) parts.push(`#${m.id}`);
    if (m.replyTo) parts.push(`↩${m.replyTo}`);
    if (m.error) parts.push(`error: ${m.error}`);
    else if (m.payload !== undefined) parts.push(JSON.stringify(m.payload));
    return parts.join(' ');
}

function readHashStory(): string | null {
    return new URLSearchParams(location.hash.slice(1)).get('story');
}

function writeHashStory(id: string): void {
    const params = new URLSearchParams(location.hash.slice(1));
    params.set('story', id);
    history.replaceState(null, '', `#${params.toString()}`);
}

function safeJson(v: unknown): string {
    try {
        const s = JSON.stringify(v);
        return s.length > 120 ? s.slice(0, 117) + '…' : s;
    } catch {
        return String(v);
    }
}
