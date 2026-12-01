import type { DesignStore } from '../model/DesignStore';
import { toolTimeout } from '../canvas/clock';
import type { DesignComment } from '../model/types';
import type { Workspace } from '../canvas/Workspace';
import { entry } from '../library';
import { fill, h, toast, when } from './dom';

const AUTHOR_KEY = 'design.author';

export function author(): string {
    try {
        return localStorage.getItem(AUTHOR_KEY) || 'Мартин';
    } catch {
        return 'Мартин';
    }
}

export function setAuthor(name: string): void {
    try {
        localStorage.setItem(AUTHOR_KEY, name.trim() || 'Мартин');
    } catch {
        /* default name */
    }
}

/**
 * „Коментари“: the list (open / all) and one comment opened: its text (editable), status,
 * replies (the agent answers here) and delete. A new comment opens straight in the editor.
 */
export class Comments {
    readonly el = h('div', { class: 'comments' });
    private openId: string | null = null;
    private filter: 'open' | 'all' = 'open';

    constructor(
        private readonly store: DesignStore,
        private readonly workspace: Workspace,
        private readonly focus: (comment: DesignComment) => void,
    ) {}

    open(id: string | null): void {
        this.openId = id;
        this.workspace.activeComment = id;
        this.render();
    }

    render(): void {
        const comment = this.openId ? this.store.comment(this.openId) : null;
        if (comment) fill(this.el, this.detail(comment));
        else fill(this.el, this.list());
    }

    private list(): HTMLElement {
        const all = this.store.current.comments;
        const shown = all.filter((c) => this.filter === 'all' || c.status === 'open');
        const open = all.filter((c) => c.status === 'open').length;
        return h(
            'div',
            {},
            h(
                'div',
                { class: 'seg pad-x' },
                h('button', { class: this.filter === 'open' ? 'on' : '', onclick: () => this.setFilter('open') }, `Отворени (${open})`),
                h('button', { class: this.filter === 'all' ? 'on' : '', onclick: () => this.setFilter('all') }, `Всички (${all.length})`),
            ),
            all.length || Object.keys(this.store.current.changes).length
                ? h('div', { class: 'pad-x' }, h('button', { class: 'wide', onclick: () => void this.copyForAgent() }, '📋 Копирай всичко за агента (за чата)'))
                : null,
            shown.length ? null : h('p', { class: 'muted pad' }, 'Няма коментари. Включи 💬 горе и докосни място на платното.'),
            ...shown.map((c) =>
                h(
                    'button',
                    { class: `list-item comment-item ${c.status}`, onclick: () => (this.open(c.id), this.focus(c)) },
                    h('div', { class: 'small muted' }, `#${all.indexOf(c) + 1} · ${this.frameName(c.frame)}${c.targetLabel ? ` › ${c.targetLabel}` : ''} · ${when(c.updatedAt)}`),
                    h('div', { class: 'text' }, c.text),
                    c.replies.length ? h('div', { class: 'small muted' }, `↳ ${c.replies.length} отговор(а) · последен: ${c.replies[c.replies.length - 1].author}`) : null,
                    c.status === 'done' ? h('span', { class: 'tag done' }, '✓ готово') : null,
                ),
            ),
        );
    }

    private detail(c: DesignComment): HTMLElement {
        const number = this.store.current.comments.indexOf(c) + 1;
        const text = h('textarea', { rows: 4, placeholder: 'Какво да се промени…' });
        text.value = c.text;
        const save = () => {
            if (text.value.trim() && text.value !== c.text) this.store.updateComment(c.id, { text: text.value.trim() });
        };
        text.addEventListener('change', save);
        const reply = h('textarea', { rows: 2, placeholder: 'Отговор…' });
        const box = h(
            'div',
            { class: 'pad' },
            h('button', { class: 'link', onclick: () => (save(), this.open(null)) }, '‹ Всички коментари'),
            h('div', { class: 'small muted' }, `#${number} · ${this.frameName(c.frame)}${c.targetLabel ? ` › ${c.targetLabel}` : ''}`),
            c.target ? h('div', { class: 'mono small muted' }, c.target) : null,
            h('div', { class: 'small muted' }, `${c.author} · ${when(c.createdAt)}${c.updatedAt !== c.createdAt ? ` · променен ${when(c.updatedAt)}` : ''}`),
            text,
            h(
                'div',
                { class: 'row-buttons' },
                h('button', { class: 'primary', onclick: () => (text.value.trim() ? save() : this.store.deleteComment(c.id), this.open(null)) }, 'Готово'),
                c.status === 'open'
                    ? h('button', { onclick: () => (save(), this.store.updateComment(c.id, { status: 'done' }), this.render()) }, '✓ Затвори')
                    : h('button', { onclick: () => (this.store.updateComment(c.id, { status: 'open' }), this.render()) }, '↺ Отвори пак'),
                h('button', { onclick: () => this.focus(c) }, '⌖'),
                h('button', { class: 'danger', onclick: () => confirm('Да изтрия ли коментара?') && (this.store.deleteComment(c.id), this.open(null)) }, 'Изтрий'),
            ),
            h('h4', {}, 'Отговори'),
            ...c.replies.map((r) => h('div', { class: `reply${r.author === author() ? ' mine' : ''}` }, h('div', { class: 'small muted' }, `${r.author} · ${when(r.at)}`), h('div', {}, r.text))),
            c.replies.length ? null : h('p', { class: 'muted small' }, 'Агентът отговаря тук, когато направи промяната.'),
            reply,
            h('button', { onclick: () => reply.value.trim() && (this.store.reply(c.id, { author: author(), text: reply.value.trim() }), this.render()) }, 'Отговори'),
        );
        if (!c.text) toolTimeout(() => text.focus(), 50);
        return box;
    }

    /**
     * Everything unsaved or saved – comments, changes, scenes (without pictures) – as text to paste
     * in the chat with the agent: a way to hand the work over without a GitHub token.
     */
    private async copyForAgent(): Promise<void> {
        const doc = this.store.current;
        const scenes = doc.scenes.map(({ imageData: _picture, ...scene }) => scene);
        const lines = doc.comments.map((c, i) => `#${i + 1} [${c.status}] ${this.frameName(c.frame)}${c.targetLabel ? ` › ${c.targetLabel}` : ''}: ${c.text}`);
        const text = [
            'Коментари от дизайн тула:',
            ...lines,
            '',
            'design.json:',
            JSON.stringify({ version: 1, frames: doc.frames, changes: doc.changes, comments: doc.comments, scenes }),
        ].join('\n');
        try {
            await navigator.clipboard.writeText(text);
            toast('Копирано. Постави го в чата с агента.');
        } catch {
            const area = h('textarea', { rows: 8, readonly: true });
            area.value = text;
            this.el.prepend(h('p', { class: 'small pad-x' }, 'Копирай текста ръчно (задръж → Избери всичко → Копирай):'), area);
            area.select();
        }
    }

    /** „Белот“, or „Белот · сцена 1“ for a comment on a scene. */
    private frameName(id: string): string {
        const scene = id.includes('@') ? this.store.scene(id.split('@')[1]) : null;
        return scene?.name ?? entry(id)?.name ?? id;
    }

    private setFilter(filter: 'open' | 'all'): void {
        this.filter = filter;
        this.workspace.showDone = filter === 'all';
        this.render();
    }
}
