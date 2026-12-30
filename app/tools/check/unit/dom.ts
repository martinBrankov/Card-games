/**
 * A page made of stand-ins, so the real parts and games run in plain Node: a canvas that measures text by its length,
 * storage in memory, events that can be sent by hand. Import it before anything that draws.
 */
import { DOMAdapter, type Adapter } from 'pixi.js';

/** Every call of a 2D context does nothing; gradients and image data are empty. */
function context2d(canvas: object): unknown {
    const store: Record<string | symbol, unknown> = { canvas, font: '16px sans-serif', letterSpacing: '0px' };
    const size = () => Number(/(\d+(?:\.\d+)?)px/.exec(String(store.font))?.[1] ?? 16);
    const special: Record<string, (...args: never[]) => unknown> = {
        measureText: (text: string) => {
            const width = [...text].length * size() * 0.55;
            return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, actualBoundingBoxAscent: size() * 0.8, actualBoundingBoxDescent: size() * 0.2, fontBoundingBoxAscent: size() * 0.9, fontBoundingBoxDescent: size() * 0.25 };
        },
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        createConicGradient: () => ({ addColorStop() {} }),
        createPattern: () => ({ setTransform() {} }),
        getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(255) }),
        createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
        getContextAttributes: () => ({}),
        isPointInPath: () => false,
        getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    };
    return new Proxy(store, {
        get: (target, key) => (key in target ? target[key] : key in special ? special[key as string] : () => undefined),
        set: (target, key, value) => {
            target[key] = value;
            return true;
        },
    });
}

/** An element of the page: attributes, children and events, nothing is drawn. */
export class FakeElement extends EventTarget {
    children: FakeElement[] = [];
    parentElement: FakeElement | null = null;
    style: Record<string, unknown> = new Proxy({}, { get: (t: Record<string, unknown>, k: string) => t[k] ?? (k === 'setProperty' || k === 'removeProperty' ? () => undefined : ''), set: (t, k: string, v) => ((t[k] = v), true) });
    dataset: Record<string, string> = {};
    attributes: Record<string, string> = {};
    textContent = '';
    innerHTML = '';
    className = '';
    id = '';
    hidden = false;
    width = 300;
    height = 150;
    value = '';
    private context: unknown = null;
    readonly classList = {
        add: (...names: string[]) => void (this.className = [...new Set([...this.classes(), ...names])].join(' ')),
        remove: (...names: string[]) => void (this.className = this.classes().filter((name) => !names.includes(name)).join(' ')),
        toggle: (name: string, on = !this.classes().includes(name)) => (this.classList[on ? 'add' : 'remove'](name), on),
        contains: (name: string) => this.classes().includes(name),
    };
    constructor(readonly tagName = 'DIV') {
        super();
    }
    private classes(): string[] {
        return this.className.split(/\s+/).filter(Boolean);
    }
    getContext(kind: string): unknown {
        return kind === '2d' ? (this.context ??= context2d(this)) : null;
    }
    append(...nodes: FakeElement[]): void {
        for (const node of nodes) this.appendChild(node);
    }
    appendChild<T extends FakeElement>(node: T): T {
        this.children.push(node);
        if (node && typeof node === 'object') node.parentElement = this;
        return node;
    }
    prepend(...nodes: FakeElement[]): void {
        this.children.unshift(...nodes);
    }
    replaceChildren(...nodes: FakeElement[]): void {
        this.children = [];
        this.append(...nodes);
    }
    removeChild(node: FakeElement): FakeElement {
        this.children = this.children.filter((child) => child !== node);
        return node;
    }
    remove(): void {
        this.parentElement?.removeChild(this);
    }
    setAttribute(name: string, value: string): void {
        this.attributes[name] = String(value);
    }
    getAttribute(name: string): string | null {
        return this.attributes[name] ?? null;
    }
    removeAttribute(name: string): void {
        delete this.attributes[name];
    }
    hasAttribute(name: string): boolean {
        return name in this.attributes;
    }
    querySelector(selector = ''): FakeElement | null {
        return this.querySelectorAll(selector)[0] ?? null;
    }
    /** Knows only `tag` and `.class`; nothing is found for the rest. */
    querySelectorAll(selector = ''): FakeElement[] {
        const matches = (node: FakeElement) => (selector.startsWith('.') ? node.classes().includes(selector.slice(1)) : node.tagName === selector.toUpperCase());
        return this.children.filter((child) => child instanceof FakeElement).flatMap((child) => [...(matches(child) ? [child] : []), ...child.querySelectorAll(selector)]);
    }
    showModal(): void {}
    close(): void {
        this.dispatchEvent(new Event('close'));
    }
    getBoundingClientRect(): object {
        return { x: 0, y: 0, left: 0, top: 0, right: this.width, bottom: this.height, width: this.width, height: this.height };
    }
    attachShadow(): FakeElement {
        return new FakeElement('SHADOW');
    }
    focus(): void {}
    blur(): void {}
    click(): void {
        this.dispatchEvent(new Event('click'));
    }
    toDataURL(): string {
        return 'data:image/png;base64,';
    }
}

class FakeCanvas extends FakeElement {
    constructor() {
        super('CANVAS');
    }
}
class FakeImage extends FakeElement {
    naturalWidth = 0;
    naturalHeight = 0;
    complete = true;
    decode = async () => undefined;
    constructor() {
        super('IMG');
    }
}
const element = (tag: string): FakeElement => {
    const name = tag.toUpperCase();
    return name === 'CANVAS' ? new FakeCanvas() : name === 'IMG' ? new FakeImage() : new FakeElement(name);
};

/** `localStorage` in memory. */
export class MemoryStorage {
    private readonly values = new Map<string, string>();
    getItem = (key: string) => this.values.get(key) ?? null;
    setItem = (key: string, value: string) => void this.values.set(key, String(value));
    removeItem = (key: string) => void this.values.delete(key);
    clear = () => this.values.clear();
    get length() {
        return this.values.size;
    }
}

class FakeDocument extends FakeElement {
    hidden = false;
    visibilityState = 'visible';
    body = new FakeElement('BODY');
    head = new FakeElement('HEAD');
    documentElement = new FakeElement('HTML');
    fonts = { load: async () => [], add() {}, ready: Promise.resolve(), check: () => true };
    createElement = element;
    createElementNS = (_ns: string, tag: string) => element(tag);
    createTextNode = (text: string) => Object.assign(new FakeElement('#text'), { textContent: text });
    getElementById = () => null;
}

const define = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
export const page = { document: new FakeDocument(), window: new EventTarget(), storage: new MemoryStorage() };

/** The address of the page, for tests that read `location`. */
export function visit(url: string): void {
    define('location', new URL(url));
}

if (!('document' in globalThis)) {
    define('__DEV__', true);
    define('document', page.document);
    define('window', globalThis);
    define('self', globalThis);
    for (const name of ['addEventListener', 'removeEventListener', 'dispatchEvent'] as const) define(name, page.window[name].bind(page.window));
    define('localStorage', page.storage);
    define('sessionStorage', new MemoryStorage());
    define('devicePixelRatio', 2);
    define('innerWidth', 390);
    define('innerHeight', 844);
    define('requestAnimationFrame', (fn: (t: number) => void) => setTimeout(() => fn(performance.now()), 16));
    define('cancelAnimationFrame', (id: number) => clearTimeout(id));
    define('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
    define('HTMLElement', FakeElement);
    define('HTMLCanvasElement', FakeCanvas);
    define('HTMLImageElement', FakeImage);
    define('Image', FakeImage);
    define('Path2D', class {
        constructor() {
            return new Proxy(this, { get: (target, key) => Reflect.get(target, key) ?? (() => undefined) });
        }
    });
    define('ResizeObserver', class {
        observe() {}
        disconnect() {}
        unobserve() {}
    });
    visit('https://test.local/play.html');
}

const canvas = (width = 1, height = 1) => Object.assign(new FakeCanvas(), { width, height });
DOMAdapter.set({
    createCanvas: canvas,
    getCanvasRenderingContext2D: () => (globalThis as { CanvasRenderingContext2D?: unknown }).CanvasRenderingContext2D ?? class {},
    getWebGLRenderingContext: () => class {},
    getNavigator: () => ({ userAgent: 'node', gpu: null }),
    getBaseUrl: () => 'https://test.local/',
    getFontFaceSet: () => null,
    fetch: (url: RequestInfo, options?: RequestInit) => fetch(url, options),
    parseXML: () => page.document,
    createImage: () => new FakeImage(),
} as unknown as Adapter);

/**
 * Makes the page's time run `speed` times faster: timers, the date and the animation clock together, so a game that
 * deals for three seconds is ready in a tenth of one. Returns the way back.
 */
export function fastClock(speed: number): () => void {
    const real = { setTimeout: globalThis.setTimeout, setInterval: globalThis.setInterval, date: Date.now, now: performance.now };
    const start = { date: real.date(), now: real.now.call(performance) };
    const faster = (ms: unknown) => (Number(ms) || 0) / speed;
    const elapsed = () => (real.now.call(performance) - start.now) * speed;
    define('setTimeout', (fn: () => void, ms?: number, ...args: unknown[]) => real.setTimeout(fn, faster(ms), ...(args as [])));
    define('setInterval', (fn: () => void, ms?: number, ...args: unknown[]) => real.setInterval(fn, faster(ms), ...(args as [])));
    Date.now = () => Math.round(start.date + elapsed());
    performance.now = () => start.now + elapsed();
    return () => {
        define('setTimeout', real.setTimeout);
        define('setInterval', real.setInterval);
        Date.now = real.date;
        performance.now = real.now;
    };
}
