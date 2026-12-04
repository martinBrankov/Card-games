import { Container } from 'pixi.js';
import { AssociationGrid, TextFields } from '../../../components';
import { stack } from '../../../elements';
import { caption, fit } from '../ui';
import type { Story } from '../types';

const CARDS = ['луна', 'прилив', 'стълби', 'ключ', 'фенер', 'градина'];

/** „Съзвучия“ parts: the shared table (choose 1 / 2, enlarge, reveal) and the clue fields. Without the pack the cards are plain panels. */
export const associationGridStory: Story = {
    id: 'association-grid',
    name: 'AssociationGrid · TextFields',
    group: 'Карти',
    create({ create, log, action }) {
        const view = new Container();
        const grid = create(AssociationGrid, { id: 'association-grid', cards: CARDS, cardWidth: 90 });
        const fields = create(TextFields, { id: 'clue-fields', width: 290, fields: [1, 2].map((n) => ({ label: `${n} · Подсказка`, placeholder: 'дума или фраза', maxLength: 60 })) });
        let pick: [string | null, string | null] = [null, null];
        grid.output.on('tap').subscribe((card) => {
            const at = pick.indexOf(card);
            if (at !== -1) pick[at] = null;
            else if (pick.includes(null)) pick[pick.indexOf(null)] = card;
            pick = [...pick] as [string | null, string | null];
            grid.commands.emit('setPick', pick);
            log(`избор: 1 = ${pick[0] ?? '–'}, 2 = ${pick[1] ?? '–'}`);
        });
        grid.output.on('zoom').subscribe((card) => log(card ? `уголемена: ${card}` : 'затворена'));
        fields.output.on('change').subscribe(({ index, text }) => log(`подсказка ${index + 1}: ${text}`));

        const items = [caption('Маса: докосни карта (1, после 2), лупата уголемява'), grid, caption('TextFields – двете подсказки'), fields];
        view.addChild(...items);
        const size = stack(items, { gap: 10 });
        action('Разкрий', () => grid.commands.emit('setReveal', { target: [CARDS[0], CARDS[4]], notes: { [CARDS[0]]: '1: Ива', [CARDS[2]]: '2: Бо' } }));
        action('Нов избор', () => {
            pick = [null, null];
            grid.commands.emit('setReveal', null);
            grid.commands.emit('setPick', pick);
        });
        return { view, layout: (w, h) => fit(view, w, h, size.width, size.height) };
    },
};
