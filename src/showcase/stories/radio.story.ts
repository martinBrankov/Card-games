import { Container } from 'pixi.js';
import { RadioGroup } from '../../components/Radio';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

export const radioStory: Story = {
    id: 'radio',
    name: 'Radio',
    group: 'Контроли',
    create({ log, action }) {
        const view = new Container();

        const difficulty = new RadioGroup({
            options: [
                { value: 'easy', label: 'Лесно' },
                { value: 'normal', label: 'Нормално' },
                { value: 'hard', label: 'Трудно' },
                { value: 'expert', label: 'Експерт (заключено)', disabled: true },
            ],
            value: 'normal',
            onChange: (v) => log(`трудност: ${v}`),
        });

        const players = new RadioGroup<number>({
            direction: 'horizontal',
            options: [
                { value: 2, label: '2' },
                { value: 3, label: '3' },
                { value: 4, label: '4' },
            ],
            value: 4,
            onChange: (v) => log(`играчи: ${v}`),
        });

        const disabledGroup = new RadioGroup({
            options: [
                { value: 'a', label: 'Избран' },
                { value: 'b', label: 'Неизбран' },
            ],
            value: 'a',
            disabled: true,
        });

        const height = column(view, [
            caption('Вертикално (с една заключена опция)'),
            difficulty,
            16,
            caption('Хоризонтално – брой играчи'),
            players,
            16,
            caption('Disabled група'),
            disabledGroup,
        ]);

        const naturalW = Math.max(260, view.width);

        action('Вкл/изкл', () => {
            difficulty.disabled = !difficulty.disabled;
            players.disabled = !players.disabled;
        });
        action('Избери „Трудно“', () => {
            difficulty.value = 'hard';
        });

        return { view, layout: (w, h) => fit(view, w, h, naturalW, height) };
    },
};
