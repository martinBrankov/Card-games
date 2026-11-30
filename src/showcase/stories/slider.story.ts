import { Container } from 'pixi.js';
import { Slider } from '../../components/Slider';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

const W = 300;

export const sliderStory: Story = {
    id: 'slider',
    name: 'Slider',
    group: 'Контроли',
    create({ log, action }) {
        const view = new Container();

        const continuous = new Slider({
            width: W,
            value: 40,
            onChangeEnd: (v) => log(`нормален: ${v}`),
        });
        const precise = new Slider({
            width: W,
            min: 0,
            max: 1,
            value: 0.5,
            format: (v) => v.toFixed(2),
            onChangeEnd: (v) => log(`0–1: ${v.toFixed(3)}`),
        });
        const stepped = new Slider({
            width: W,
            min: 0,
            max: 10,
            step: 1,
            value: 3,
            onChange: (v) => log(`стъпков 1: ${v}`),
        });
        const bet = new Slider({
            width: W,
            min: 0,
            max: 500,
            step: 50,
            value: 100,
            format: (v) => `${v} лв`,
            onChange: (v) => log(`залог: ${v}`),
        });
        const disabled = new Slider({ width: W, value: 70, disabled: true });

        const all = [continuous, precise, stepped, bet, disabled];
        const height = column(view, [
            caption('Нормален (0–100)'),
            continuous,
            16,
            caption('Нормален с десетични (0–1)'),
            precise,
            16,
            caption('Стъпков, стъпка 1 (0–10)'),
            stepped,
            16,
            caption('Стъпков, стъпка 50 (залог)'),
            bet,
            16,
            caption('Disabled'),
            disabled,
        ]);

        action('Случайни стойности', () => {
            for (const s of all) s.value = s.min + Math.random() * (s.max - s.min);
            log(all.map((s) => s.value.toFixed(2)).join(' · '));
        });
        action('Вкл/изкл', () => {
            const off = !continuous.disabled;
            for (const s of all.slice(0, 4)) s.disabled = off;
        });

        return { view, layout: (w, h) => fit(view, w, h, W, height) };
    },
};
