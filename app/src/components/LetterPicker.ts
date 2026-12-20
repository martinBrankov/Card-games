import { preset } from '../../../shared/glassSettings';
import { glass as frosted } from '../../../shared/gameSkin';
import { glassFace, ink } from '../elements/base/glass';
import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import { Label, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

/** How a letter key looks: not tried yet, a hit (in the word / in its place), near (in the word, elsewhere) or a miss. */
export type LetterState = 'idle' | 'hit' | 'near' | 'miss';

export interface LetterPickerConfig {
    /** Whether tried keys (hit / near / miss) can still be tapped (word games where letters repeat). */
    pickTried: boolean;
    /** The keys, one string per row. */
    rows: string[];
    /** Size of a key, px (width; height = `keyHeight`). */
    keyWidth: number;
    keyHeight: number;
    gap: number;
    assets: {
        key: number;
        keyEdge: number;
        text: number;
        hit: number;
        hitText: number;
        near: number;
        nearText: number;
        miss: number;
        missText: number;
        /** Pictures of a key (asset aliases; missing ones are drawn): not tried, a hit, a miss. The letter is written on it. */
        keyImage: string | null;
        hitImage: string | null;
        nearImage: string | null;
        missImage: string | null;
    };
}

export interface LetterPickerCommands {
    /** Letter → state; letters not given are `idle`. */
    setStates: Record<string, LetterState>;
    /** Whether letters can be picked. */
    setEnabled: boolean;
}

export interface LetterPickerOutput {
    /** An idle letter was tapped. */
    pick: string;
}

const DEFAULTS: LetterPickerConfig = {
    pickTried: false,
    rows: ['АБВГДЕЖЗ', 'ИЙКЛМНОП', 'РСТУФХЦЧ', 'ШЩЪЬЮЯ'],
    keyWidth: 42,
    keyHeight: 48,
    gap: 6,
    assets: { key: 0x173322, keyEdge: 0xc9a24b, text: 0xf3e6c4, hit: 0xe2b85a, hitText: 0x2b1a0a, near: 0x2f8f8a, nearText: 0xf3f0e4, miss: 0x2a2a24, missText: 0x6f6a5c, keyImage: null, hitImage: null, nearImage: null, missImage: null },
};

interface Key {
    letter: string;
    view: Container;
    face: Graphics;
    picture: Sprite;
    label: Label;
    x: number;
    y: number;
}

/**
 * Letter keys for word games („Бесеница“): rows of keys (the Bulgarian alphabet by default), each
 * idle, a hit (gold), near (teal) or a miss (dark, faded). Tapping an idle key gives `pick`; tried keys do
 * nothing unless `pickTried`.
 * With pictures the keys are pictures, the letters stay written. Origin = top-left; rows are centred on the widest one.
 */
export class LetterPicker extends Component<LetterPickerConfig, LetterPickerCommands, LetterPickerOutput> {
    private readonly layer = new Container({ label: 'keys' });
    private keys: Key[] = [];
    private states: Record<string, LetterState> = {};
    private enabled = true;

    constructor(settings?: Settings<LetterPickerConfig>, context?: ComponentContext) {
        super('LetterPicker', DEFAULTS, settings, context);
        this.addChild(this.layer);
        this.eventMode = 'static';
        this.on('pointertap', (e: FederatedPointerEvent) => this.onTap(e));
        this.onCommand('setStates', (states) => {
            const before = this.states;
            this.states = { ...states };
            for (const key of this.keys) this.paint(key, before[key.letter] !== this.states[key.letter]);
        });
        this.onCommand('setEnabled', (on) => {
            this.enabled = on;
            this.layer.alpha = on ? 1 : 0.6;
        });
        this.render();
    }

    get layoutWidth(): number {
        const { rows, keyWidth, gap } = this.config;
        const most = Math.max(...rows.map((r) => [...r].length));
        return most * keyWidth + (most - 1) * gap;
    }

    get layoutHeight(): number {
        const { rows, keyHeight, gap } = this.config;
        return rows.length * keyHeight + (rows.length - 1) * gap;
    }

    protected render(): void {
        for (const key of this.keys) key.view.destroy({ children: true });
        this.keys = [];
        const { rows, keyWidth, keyHeight, gap, assets } = this.config;
        const width = this.layoutWidth;
        rows.forEach((row, r) => {
            const letters = [...row];
            const rowWidth = letters.length * keyWidth + (letters.length - 1) * gap;
            letters.forEach((letter, c) => {
                const x = (width - rowWidth) / 2 + c * (keyWidth + gap);
                const y = r * (keyHeight + gap);
                const view = new Container({ label: `key-${letter}` });
                const face = new Graphics();
                const picture = new Sprite();
                const label = this.make(Label, { texts: { text: letter }, size: Math.round(keyHeight * 0.46), weight: '700', color: assets.text, font: 'serif', anchorX: 0.5, anchorY: 0.5 });
                label.position.set(keyWidth / 2, keyHeight / 2 + 1);
                view.addChild(face, picture, label);
                view.pivot.set(keyWidth / 2, keyHeight / 2);
                view.position.set(x + keyWidth / 2, y + keyHeight / 2);
                this.layer.addChild(view);
                const key = { letter, view, face, picture, label, x, y };
                this.keys.push(key);
                this.paint(key, false);
            });
        });
        this.hitArea = new Rectangle(0, 0, width, this.layoutHeight);
    }

    private paint(key: Key, changed: boolean): void {
        const { keyWidth, keyHeight, assets } = this.config;
        const state = this.states[key.letter] ?? 'idle';
        const fill = state === 'hit' ? assets.hit : state === 'near' ? assets.near : state === 'miss' ? assets.miss : assets.key;
        const text = state === 'hit' ? assets.hitText : state === 'near' ? assets.nearText : state === 'miss' ? assets.missText : assets.text;
        const r = Math.min(keyWidth, keyHeight) * 0.2;
        const picture = this.loadedTexture(state === 'hit' ? assets.hitImage : state === 'near' ? assets.nearImage : state === 'miss' ? assets.missImage : assets.keyImage);
        key.face.clear().roundRect(0, 2, keyWidth, keyHeight, r).fill({ color: 0x000000, alpha: 0.4 });
        const clear = frosted && state === 'idle';
        if (!clear && frosted) key.face.filters = null;
        key.picture.visible = !clear && Boolean(picture);
        if (clear) glassFace(key.face.clear(), 0, 0, keyWidth, keyHeight);
        else if (picture) {
            key.picture.texture = picture;
            key.picture.setSize(keyWidth, keyHeight);
        } else {
            key.face.roundRect(0, 0, keyWidth, keyHeight, r).fill(fill).stroke({ color: state === 'miss' ? 0x4a4638 : assets.keyEdge, width: 1.5 });
            if (state === 'idle') key.face.roundRect(3, 3, keyWidth - 6, keyHeight * 0.4, r * 0.7).fill({ color: 0xffffff, alpha: 0.07 });
        }
        key.label.alpha = clear ? preset.textAlpha / 100 : 1;
        this.tell(key.label, 'setColor', clear ? ink : text);
        if (changed && state !== 'idle') {
            key.view.scale.set(1.25);
            void tween(key.view.scale, { x: 1, y: 1 }, 260, ease.outBack).done;
        }
    }

    private onTap(e: FederatedPointerEvent): void {
        if (!this.enabled) return;
        const p = this.toLocal(e.global);
        const { keyWidth, keyHeight } = this.config;
        const key = this.keys.find((k) => p.x >= k.x && p.x <= k.x + keyWidth && p.y >= k.y && p.y <= k.y + keyHeight);
        if (!key || (!this.config.pickTried && (this.states[key.letter] ?? 'idle') !== 'idle')) return;
        this.notify('pick', key.letter);
    }
}
