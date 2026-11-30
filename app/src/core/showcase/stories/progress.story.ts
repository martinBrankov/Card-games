import { Container } from 'pixi.js';
import { ProgressBar, Spinner, stack } from '../../../elements';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

export const progressStory: Story = {
    id: 'progress',
    name: 'ProgressBar · Spinner',
    group: 'Показване',
    create({ create, log, action }) {
        const view = new Container();
        const loading = create(ProgressBar, { id: 'loading', width: 300, value: 0.35, showLabel: true });
        const xp = create(ProgressBar, { width: 300, height: 16, value: 0.7, assets: { fill: { fill: 0x3fb950 } } });
        const unknown = create(ProgressBar, { width: 300, indeterminate: true });
        loading.output.on('complete').subscribe(() => log('заредено 100%'));

        const spinners = new Container();
        const sp = [create(Spinner, { size: 28 }), create(Spinner, { size: 40 }), create(Spinner, { size: 56, color: 0x6ea2f8 })];
        spinners.addChild(...sp);
        stack(sp, { direction: 'horizontal', gap: 24, align: 'center' });
        sp.forEach((s) => s.position.set(s.x + s.layoutWidth / 2, s.y + s.layoutHeight / 2)); // origin = center

        const height = column(view, [
            caption('С процент'), loading, 14,
            caption('По-дебел, друг цвят (asset)'), xp, 14,
            caption('Неопределен (не знаем колко остава)'), unknown, 18,
            caption('Spinner'), spinners,
        ]);

        let timer: ReturnType<typeof setInterval> | null = null;
        action('Зареди', () => {
            if (timer) clearInterval(timer);
            let v = 0;
            loading.commands.emit('setValue', 0);
            timer = setInterval(() => {
                v = Math.min(1, v + Math.random() * 0.08);
                loading.commands.emit('setValue', v);
                if (v >= 1 && timer) clearInterval(timer);
            }, 120);
        });
        action('XP +15%', () => xp.commands.emit('setValue', xp.progress >= 1 ? 0 : xp.progress + 0.15));
        let ind = true;
        action('Неопределен вкл/изкл', () => {
            ind = !ind;
            unknown.commands.emit('setIndeterminate', ind);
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
