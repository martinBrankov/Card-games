import { Container } from 'pixi.js';
import { ProgressBar, Spinner } from '../../components/Progress';
import { stack } from '../../components/layout';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

export const progressStory: Story = {
    id: 'progress',
    name: 'ProgressBar · Spinner',
    group: 'Показване',
    create({ action }) {
        const view = new Container();

        const loading = new ProgressBar({ width: 300, value: 0.35, showLabel: true });
        const xp = new ProgressBar({ width: 300, height: 16, value: 0.7, color: 0x3fb950 });
        const unknown = new ProgressBar({ width: 300, indeterminate: true });

        const spinners = new Container();
        const sp = [new Spinner({ size: 28 }), new Spinner({ size: 40 }), new Spinner({ size: 56, color: 0x6ea2f8 })];
        spinners.addChild(...sp);
        stack(sp, { direction: 'horizontal', gap: 24, align: 'center' });
        // Spinner origin is its center
        for (const s of sp) s.position.set(s.x + s.size / 2, s.y + s.size / 2);

        const height = column(view, [
            caption('С процент'),
            loading,
            14,
            caption('По-дебел, друг цвят'),
            xp,
            14,
            caption('Неопределен (не знаем колко остава)'),
            unknown,
            18,
            caption('Spinner'),
            spinners,
        ]);

        let timer: ReturnType<typeof setInterval> | null = null;
        action('Зареди', () => {
            if (timer) clearInterval(timer);
            loading.value = 0;
            timer = setInterval(() => {
                loading.value = Math.min(1, loading.value + Math.random() * 0.08);
                if (loading.value >= 1 && timer) {
                    clearInterval(timer);
                    timer = null;
                }
            }, 120);
        });
        action('XP +15%', () => {
            xp.value = xp.value >= 1 ? 0 : xp.value + 0.15;
        });
        action('Неопределен вкл/изкл', () => {
            unknown.indeterminate = !unknown.indeterminate;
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
