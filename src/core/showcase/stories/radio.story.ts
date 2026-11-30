import { Container } from 'pixi.js';
import { RadioGroup } from '../../../components';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

export const radioStory: Story = {
    id: 'radio',
    name: 'Radio',
    group: 'Контроли',
    create({ create, action }) {
        const view = new Container();
        const difficulty = create(RadioGroup, {
            id: 'difficulty',
            value: 'normal',
            options: [
                { value: 'easy', label: 'Лесно' },
                { value: 'normal', label: 'Нормално' },
                { value: 'hard', label: 'Трудно' },
                { value: 'expert', label: 'Експерт (заключено)', disabled: true },
            ],
        });
        const players = create(RadioGroup, {
            id: 'players',
            direction: 'horizontal',
            value: '4',
            options: ['2', '3', '4'].map((v) => ({ value: v, label: v })),
        });
        const locked = create(RadioGroup, { value: 'a', disabled: true, options: [{ value: 'a', label: 'Избран' }, { value: 'b', label: 'Неизбран' }] });

        const height = column(view, [
            caption('Вертикално (с една заключена опция)'), difficulty, 16,
            caption('Хоризонтално – брой играчи'), players, 16,
            caption('Disabled група'), locked,
        ]);
        const naturalW = Math.max(260, view.width);

        let off = false;
        action('Вкл/изкл', () => {
            off = !off;
            difficulty.commands.emit('setDisabled', off);
            players.commands.emit('setDisabled', off);
        });
        action('Избери „Трудно“', () => difficulty.commands.emit('setValue', 'hard'));

        return { view, layout: (w, h) => fit(view, w, h, naturalW, height) };
    },
};
