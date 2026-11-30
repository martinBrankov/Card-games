import { Container } from 'pixi.js';
import { Dropdown } from '../../components/Dropdown';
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

const MONTHS = ['Януари', 'Февруари', 'Март', 'Април', 'Май', 'Юни', 'Юли', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември'].map(
    (label, i) => ({ value: i + 1, label }),
);

export const dropdownStory: Story = {
    id: 'dropdown',
    name: 'Dropdown',
    group: 'Контроли',
    create({ stage, log, action }) {
        const view = new Container();
        const overlay = stage.overlay;

        const game = new Dropdown({ items: GAMES, width: W, overlay, placeholder: 'Избери игра…', onChange: (v) => log(`игра: ${v}`) });
        const month = new Dropdown<number>({ items: MONTHS, width: W, overlay, value: 11, onChange: (v) => log(`месец: ${v}`) });
        const disabled = new Dropdown({ items: GAMES, width: W, overlay, value: 'belot', disabled: true });
        const bottom = new Dropdown({ items: GAMES, width: W, overlay, value: 'poker', onChange: (v) => log(`долен: ${v}`) });

        const bottomCaption = caption('Близо до долния край – отваря се нагоре');
        const height = column(view, [
            caption('Обикновен (с една заключена опция)'),
            game,
            16,
            caption('Дълъг списък – скролва'),
            month,
            16,
            caption('Disabled'),
            disabled,
            16,
            bottomCaption,
            bottom,
        ]);

        const bottomY = bottom.y;
        const bottomCaptionY = bottomCaption.y;

        action('Отвори първия', () => game.open());
        action('Вкл/изкл', () => {
            for (const d of [game, month, bottom]) d.disabled = !d.disabled;
        });

        return {
            view,
            layout(w, h) {
                for (const d of [game, month, bottom]) d.close();
                fit(view, w, h, W, height);
                // push the last one near the bottom edge
                const free = (h - view.y) / view.scale.y - height - 24;
                bottom.y = bottomY + Math.max(0, free);
                bottomCaption.y = bottomCaptionY + Math.max(0, free);
            },
        };
    },
};
