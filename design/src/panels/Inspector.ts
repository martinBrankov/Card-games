import type { DesignStore } from '../model/DesignStore';
import type { Frame } from '../canvas/Frame';
import { partParent, pathOf, walkParts, type Part } from '../canvas/parts';
import type { Selection, Workspace } from '../canvas/Workspace';
import { LEVEL_NAMES } from '../library';
import { fill, h } from './dom';

type Key = string | number;

/** Keys whose numbers are colors (0xRRGGBB) – edited with a color picker. */
const COLOR_KEY = /(color|fill|border|glow|tint|ring|accent|felt|paper|red|black|court|background|text|value|label)$/i;
const MAX_DEPTH = 5;

/**
 * „Свойства“: what is selected and its input layer (config) – every value editable, changed
 * ones marked. Edits go to the part at once (`configure`) and into the design doc.
 */
export class Inspector {
    readonly el = h('div', { class: 'inspector' });

    constructor(
        private readonly store: DesignStore,
        private readonly workspace: Workspace,
        private readonly actions: { addComment(frame: Frame, part: Part | null): void; focus(frame: Frame): void },
    ) {}

    render(selection: Selection | null): void {
        if (!selection) {
            fill(this.el, h('p', { class: 'muted pad' }, 'Докосни рамка или част на платното, за да я избереш. Второ докосване в избраната част избира частта вътре в нея.'));
            return;
        }
        const { frame, part } = selection;
        fill(this.el, this.header(frame, part), part ? this.partBody(frame, part) : this.frameBody(frame));
    }

    private header(frame: Frame, part: Part | null): HTMLElement {
        const path = part ? pathOf(part, frame.root) : '';
        const change = part ? this.store.partChange(this.workspace.readKey(frame), path) : null;
        return h(
            'div',
            { class: 'insp-head' },
            h('div', { class: 'crumbs' }, h('span', { class: 'muted' }, `${LEVEL_NAMES[frame.entry.level]} › `), h('b', {}, frame.entry.name), part ? h('span', {}, ` › ${String(part.label)}`) : null),
            part ? h('div', { class: 'mono muted small' }, path) : h('div', { class: 'mono muted small' }, frame.entry.file),
            h(
                'div',
                { class: 'row-buttons' },
                h('button', { onclick: () => this.actions.focus(frame) }, '⌖ Покажи'),
                h('button', { onclick: () => this.actions.addComment(frame, part) }, '💬 Коментар'),
                part && partParent(part, frame.root) ? h('button', { onclick: () => this.workspace.select(frame, partParent(part, frame.root)) }, '↑ Родител') : null,
                change ? h('button', { class: 'danger', onclick: () => void this.reset(frame, path) }, '↺ Върни') : null,
            ),
        );
    }

    private frameBody(frame: Frame): HTMLElement {
        if (frame.isScene) return this.sceneBody(frame);
        const changes = Object.entries(this.store.partChanges(frame.entry.id));
        const comments = this.store.comments(frame.entry.id).filter((c) => c.status === 'open').length;
        return h(
            'div',
            { class: 'pad' },
            frame.state === 'error' ? h('p', { class: 'error' }, `Грешка: ${frame.error}`) : null,
            h('p', { class: 'muted small' }, `${Math.round(frame.width)} × ${Math.round(frame.height)} · ${walkParts(frame.root).length} части · ${comments} отворени коментара`),
            changes.length ? h('h4', {}, 'Променени части') : h('p', { class: 'muted small' }, 'Няма промени. Избери част, за да я промениш.'),
            ...changes.map(([path, change]) =>
                h('button', { class: 'list-item', onclick: () => this.workspace.select(frame, frame.part(path)) }, h('b', {}, change.label), h('div', { class: 'mono small muted' }, path), h('div', { class: 'small' }, describeChange(change))),
            ),
        );
    }

    /** A scene: which moment, what was changed and said about it, delete. */
    private sceneBody(frame: Frame): HTMLElement {
        const sceneId = frame.entry.id.split('@')[1];
        const scene = this.store.scene(sceneId);
        const changes = Object.entries(this.store.partChanges(frame.entry.id));
        const comments = this.store.comments(frame.entry.id);
        return h(
            'div',
            { class: 'pad' },
            h('p', { class: 'small' }, 'Сцена: моментът от играта, когато беше на пауза. Промените и коментарите тук са само за този момент и агентът ги прави по-късно.'),
            scene?.state ? h('p', { class: 'mono small muted' }, `състояние: ${JSON.stringify(scene.state.value)}${scene.state.tags.length ? ` · ${scene.state.tags.join(', ')}` : ''}`) : null,
            h('h4', {}, `Промени (${changes.length})`),
            ...changes.map(([path, change]) => h('div', { class: 'list-item' }, h('b', {}, change.label), h('div', { class: 'mono small muted' }, path), h('div', { class: 'small' }, describeChange(change)))),
            h('h4', {}, `Коментари (${comments.length})`),
            ...comments.map((c) => h('div', { class: 'list-item small' }, c.text || '…')),
            h('div', { class: 'row-buttons' }, h('button', { class: 'danger', onclick: () => confirm('Да изтрия ли сцената с промените и коментарите ѝ?') && this.store.deleteScene(sceneId) }, 'Изтрий сцената')),
        );
    }

    private partBody(frame: Frame, part: Part): HTMLElement {
        const path = pathOf(part, frame.root);
        const change = this.store.partChange(this.workspace.readKey(frame), path);
        const changed = (change?.config ?? {}) as Record<string, unknown>;
        const box = h('div', { class: 'pad' });
        box.append(h('h4', {}, 'Позиция'));
        box.append(
            h(
                'div',
                { class: 'fields two' },
                this.numberField('x', part.x, change?.position ? true : false, (v) => this.move(frame, part, v, part.y)),
                this.numberField('y', part.y, change?.position ? true : false, (v) => this.move(frame, part, part.x, v)),
            ),
        );
        if (change?.position) box.append(h('p', { class: 'muted small' }, `в кода: ${change.position.fromX}, ${change.position.fromY}`));
        box.append(h('h4', {}, 'Настройки (config)'));
        box.append(this.tree(part.settings as Record<string, unknown>, [], changed, (keys, value) => this.edit(frame, part, keys, value)));
        return box;
    }

    // ---------------------------------------------------------------- config tree

    private tree(value: Record<string, unknown> | unknown[], keys: Key[], changed: unknown, onEdit: (keys: Key[], value: unknown) => void): HTMLElement {
        const list = h('div', { class: 'tree' });
        const entries: [Key, unknown][] = Array.isArray(value) ? value.map((v, i) => [i, v]) : Object.entries(value);
        for (const [key, child] of entries) {
            const path = [...keys, key];
            const childChanged = changed && typeof changed === 'object' ? (changed as Record<string, unknown>)[key as string] : undefined;
            const mark = childChanged !== undefined;
            if (child && typeof child === 'object' && isPlainOrArray(child)) {
                if (keys.length >= MAX_DEPTH) continue;
                const details = h('details', { class: mark ? 'changed' : '' }, h('summary', {}, String(key), h('span', { class: 'muted small' }, Array.isArray(child) ? ` [${child.length}]` : '')));
                details.open = keys.length === 0 && (key === 'texts' || mark);
                details.addEventListener('toggle', () => {
                    if (details.open && details.children.length === 1) details.append(this.tree(child as Record<string, unknown>, path, childChanged, onEdit));
                });
                if (details.open) details.append(this.tree(child as Record<string, unknown>, path, childChanged, onEdit));
                list.append(details);
            } else {
                list.append(this.valueField(String(key), child, mark, (v) => onEdit(path, v)));
            }
        }
        return list;
    }

    private valueField(key: string, value: unknown, changed: boolean, onChange: (value: unknown) => void): HTMLElement {
        const label = h('span', { class: 'key' }, key);
        const wrap = (input: HTMLElement) => h('label', { class: `field${changed ? ' changed' : ''}` }, label, input);
        if (typeof value === 'boolean') {
            const box = h('input', { type: 'checkbox', checked: value, onchange: () => onChange(box.checked) });
            return wrap(box);
        }
        if (typeof value === 'number') {
            if (COLOR_KEY.test(key) && Number.isInteger(value) && value >= 0 && value <= 0xffffff && (value > 255 || /color|fill|tint/i.test(key))) return wrap(colorInput(value, onChange));
            return wrap(numberInput(value, onChange));
        }
        if (typeof value === 'string') {
            const input = h('input', { type: 'text', value, onchange: () => onChange(input.value) });
            return wrap(input);
        }
        if (value === null && /color|fill|tint|glow|ring/i.test(key)) {
            return wrap(h('button', { class: 'small', onclick: () => onChange(0xffffff) }, 'няма · задай цвят'));
        }
        return wrap(h('span', { class: 'muted small' }, value === null ? 'null' : typeof value === 'function' ? 'функция' : value === undefined ? '—' : 'обект (не се редактира)'));
    }

    private numberField(key: string, value: number, changed: boolean, onChange: (value: number) => void): HTMLElement {
        return h('label', { class: `field${changed ? ' changed' : ''}` }, h('span', { class: 'key' }, key), numberInput(Math.round(value * 10) / 10, (v) => onChange(v as number)));
    }

    // ---------------------------------------------------------------- edits

    private edit(frame: Frame, part: Part, keys: Key[], value: unknown): void {
        const partial = partialFor(part.settings as Record<string, unknown>, keys, value);
        const key = this.workspace.editTarget(frame, part);
        try {
            part.configure(partial as never);
        } catch (error) {
            console.warn(error);
        }
        this.store.changeConfig(key, pathOf(part, frame.root), String(part.label), partial);
        this.workspace.afterEdit(frame);
    }

    private move(frame: Frame, part: Part, x: number, y: number): void {
        const fromX = part.x;
        const fromY = part.y;
        const key = this.workspace.editTarget(frame, part);
        part.position.set(x, y);
        this.store.changePosition(key, pathOf(part, frame.root), String(part.label), { x, y, fromX, fromY });
        this.workspace.afterEdit(frame);
    }

    private async reset(frame: Frame, path: string): Promise<void> {
        this.store.resetPart(this.workspace.readKey(frame), path);
        await this.workspace.rebuild(frame);
    }
}

/**
 * The settings to pass to `configure` for one changed value: nested objects down to the value,
 * but a whole array when the path goes through one (arrays are replaced, not merged).
 */
export function partialFor(settings: Record<string, unknown>, keys: Key[], value: unknown): Record<string, unknown> {
    const [first, ...rest] = keys;
    const current = settings[first as string];
    if (!rest.length) return { [first]: value };
    if (Array.isArray(current)) return { [first]: setIn(current, rest, value) };
    return { [first]: partialFor((current ?? {}) as Record<string, unknown>, rest, value) };
}

function setIn(target: unknown, keys: Key[], value: unknown): unknown {
    if (!keys.length) return value;
    const [first, ...rest] = keys;
    const copy = (Array.isArray(target) ? [...target] : { ...(target as object) }) as Record<string | number, unknown>;
    copy[first] = setIn(copy[first], rest, value);
    return copy;
}

function isPlainOrArray(value: object): boolean {
    if (Array.isArray(value)) return true;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

function numberInput(value: number, onChange: (value: unknown) => void): HTMLInputElement {
    const input = h('input', { type: 'number', step: 'any', inputmode: 'decimal', value: String(value) });
    input.addEventListener('change', () => {
        const v = Number(input.value);
        if (Number.isFinite(v)) onChange(v);
    });
    return input;
}

function colorInput(value: number, onChange: (value: unknown) => void): HTMLElement {
    const hex = `#${value.toString(16).padStart(6, '0')}`;
    const picker = h('input', { type: 'color', value: hex });
    const text = h('input', { type: 'text', class: 'mono hex', value: hex });
    const set = (v: string) => {
        if (!/^#?[0-9a-f]{6}$/i.test(v)) return;
        const n = parseInt(v.replace('#', ''), 16);
        picker.value = text.value = `#${n.toString(16).padStart(6, '0')}`;
        onChange(n);
    };
    picker.addEventListener('change', () => set(picker.value));
    text.addEventListener('change', () => set(text.value));
    return h('span', { class: 'color' }, picker, text);
}

export function describeChange(change: { config?: Record<string, unknown>; position?: { x: number; y: number; fromX: number; fromY: number } }): string {
    const parts: string[] = [];
    if (change.position) parts.push(`позиция ${change.position.fromX},${change.position.fromY} → ${change.position.x},${change.position.y}`);
    if (change.config) parts.push(`настройки: ${JSON.stringify(change.config).slice(0, 120)}`);
    return parts.join(' · ');
}
