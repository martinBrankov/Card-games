import type { DesignStore } from '../model/DesignStore';
import { pathOf, walkParts } from '../canvas/parts';
import type { Selection, Workspace } from '../canvas/Workspace';
import { LEVEL_NAMES, type Level } from '../library';
import { fill, h } from './dom';

/**
 * „Слоеве“: without a selection, every frame by level (tap = go there); with one, the parts
 * tree of the selected frame (tap = select). Changed parts are marked.
 */
export class Layers {
    readonly el = h('div', { class: 'layers' });

    constructor(
        private readonly store: DesignStore,
        private readonly workspace: Workspace,
        private readonly goTo: (frameId: string) => void,
    ) {}

    render(selection: Selection | null): void {
        if (!selection) {
            const levels: Level[] = ['elements', 'components', 'games'];
            fill(
                this.el,
                ...levels.flatMap((level) => [
                    h('h4', {}, LEVEL_NAMES[level]),
                    ...this.workspace.frames
                        .filter((f) => f.entry.level === level)
                        .map((f) => {
                            const changes = Object.keys(this.store.partChanges(f.entry.id)).length;
                            const open = this.store.comments(f.entry.id).filter((c) => c.status === 'open').length;
                            return h('button', { class: 'layer', onclick: () => this.goTo(f.entry.id) }, f.entry.name, changes ? h('span', { class: 'tag changed' }, `${changes} пром.`) : null, open ? h('span', { class: 'tag comment' }, `💬 ${open}`) : null);
                        }),
                ]),
            );
            return;
        }
        const { frame, part: selected } = selection;
        const changes = this.store.partChanges(frame.entry.id);
        fill(
            this.el,
            h('button', { class: 'layer frame-layer' + (selected ? '' : ' active'), onclick: () => this.workspace.select(frame, null) }, `▣ ${frame.entry.name}`),
            ...walkParts(frame.root).map(({ part, depth }) => {
                const path = pathOf(part, frame.root);
                return h(
                    'button',
                    { class: `layer${part === selected ? ' active' : ''}`, style: `padding-left:${12 + depth * 14}px`, onclick: () => this.workspace.select(frame, part) },
                    String(part.label),
                    changes[path] ? h('span', { class: 'tag changed' }, 'пром.') : null,
                );
            }),
        );
        this.el.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
    }
}
