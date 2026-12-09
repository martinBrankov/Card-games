import { Container } from 'pixi.js';
import { PowerMeter } from '../../../components';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

/** The power meter of the shooting games (billiards, mini golf): the pull of the finger as a bar. */
export const powerMeterStory: Story = {
    id: 'power-meter',
    name: 'PowerMeter',
    group: 'Игри',
    create({ create, action }) {
        const view = new Container();
        const pulled = create(PowerMeter, { id: 'power', width: 300, value: 0.64 });
        const idle = create(PowerMeter, { width: 300, texts: { label: 'СИЛА', idle: 'Дръпни назад и пусни' } });
        const height = column(view, [caption('Дърпане: 64 %'), pulled, 14, caption('Никой не дърпа (подсказка)'), idle]);

        let timer: ReturnType<typeof setInterval> | null = null;
        action('Дръпни', () => {
            if (timer) clearInterval(timer);
            let v = 0;
            timer = setInterval(() => {
                v = Math.min(1, v + 0.04);
                pulled.commands.emit('setValue', v);
                idle.commands.emit('setValue', v);
                if (v >= 1 && timer) clearInterval(timer);
            }, 40);
        });
        action('Пусни', () => {
            if (timer) clearInterval(timer);
            pulled.commands.emit('setValue', 0);
            idle.commands.emit('setValue', 0);
        });

        return {
            view,
            layout: (w, h) => fit(view, w, h, 300, height),
            destroy: () => {
                if (timer) clearInterval(timer);
            },
        };
    },
};
