import { Container } from 'pixi.js';
import { Slider } from '../../../elements';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

const W = 300;

export const sliderStory: Story = {
    id: 'slider',
    name: 'Slider',
    group: 'Контроли',
    create({ create, log, action }) {
        const view = new Container();
        const continuous = create(Slider, { id: 'volume', width: W, value: 40 });
        const precise = create(Slider, { width: W, min: 0, max: 1, value: 0.5, format: (v: number) => v.toFixed(2) });
        const stepped = create(Slider, { id: 'level', width: W, min: 0, max: 10, step: 1, value: 3 });
        const bet = create(Slider, { width: W, min: 0, max: 500, step: 50, value: 100, format: (v: number) => `${v} лв` });
        const disabled = create(Slider, { width: W, value: 70, disabled: true });

        continuous.output.on('changeEnd').subscribe((v) => log(`нормален: ${v.toFixed(1)}`));
        precise.output.on('changeEnd').subscribe((v) => log(`0–1: ${v.toFixed(3)}`));
        bet.output.on('change').subscribe((v) => log(`залог: ${v}`));

        const all = [continuous, precise, stepped, bet, disabled];
        const height = column(view, [
            caption('Нормален (0–100)'), continuous, 16,
            caption('Нормален с десетични (0–1)'), precise, 16,
            caption('Стъпков, стъпка 1 (0–10)'), stepped, 16,
            caption('Стъпков, стъпка 50 (залог)'), bet, 16,
            caption('Disabled'), disabled,
        ]);

        action('Случайни стойности', () => all.forEach((s) => s.commands.emit('setValue', s.settings.min + Math.random() * (s.settings.max - s.settings.min))));
        let off = false;
        action('Вкл/изкл', () => {
            off = !off;
            all.slice(0, 4).forEach((s) => s.commands.emit('setDisabled', off));
        });

        return { view, layout: (w, h) => fit(view, w, h, W, height) };
    },
};
