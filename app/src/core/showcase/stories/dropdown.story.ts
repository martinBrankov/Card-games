import { Container } from 'pixi.js';
import { Dropdown } from '../../../elements';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

const W = 280;
const GAMES = [
    { value: 'belot', label: 'Белот' },
    { value: 'santase', label: 'Сантасе' },
    { value: 'poker', label: 'Покер' },
    { value: 'blackjack', label: 'Блекджек' },
    { value: 'solitaire', label: 'Пасианс (скоро)', disabled: true },
];
const MONTHS = ['Януари', 'Февруари', 'Март', 'Април', 'Май', 'Юни', 'Юли', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември'].map((label, i) => ({ value: String(i + 1), label }));

export const dropdownStory: Story = {
    id: 'dropdown',
    name: 'Dropdown',
    group: 'Контроли',
    create({ create, action }) {
        const view = new Container();
        const game = create(Dropdown, { id: 'game', items: GAMES, width: W, texts: { placeholder: 'Избери игра…' } });
        const month = create(Dropdown, { id: 'month', items: MONTHS, width: W, value: '11' });
        const disabled = create(Dropdown, { items: GAMES, width: W, value: 'belot', disabled: true });
        const bottom = create(Dropdown, { id: 'bottom', items: GAMES, width: W, value: 'poker' });
        const bottomCaption = caption('Близо до долния край – отваря се нагоре');

        const height = column(view, [
            caption('Обикновен (с една заключена опция)'), game, 16,
            caption('Дълъг списък – скролва'), month, 16,
            caption('Disabled'), disabled, 16,
            bottomCaption, bottom,
        ]);
        const bottomY = bottom.y;
        const captionY = bottomCaption.y;
        const live = [game, month, bottom];

        action('Отвори първия', () => game.commands.emit('open'));
        let off = false;
        action('Вкл/изкл', () => {
            off = !off;
            live.forEach((d) => d.commands.emit('setDisabled', off));
        });

        return {
            view,
            layout(w, h) {
                live.forEach((d) => d.commands.emit('close'));
                fit(view, w, h, W, height);
                const free = Math.max(0, (h - view.y) / view.scale.y - height - 24);
                bottom.y = bottomY + free;
                bottomCaption.y = captionY + free;
            },
        };
    },
};
