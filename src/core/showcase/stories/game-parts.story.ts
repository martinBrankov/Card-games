import { Container } from 'pixi.js';
import { ActionBar, Backdrop, Banner, type BannerTone } from '../../../components';
import type { Story } from '../types';

const MESSAGES: Record<BannerTone, { title: string; subtitle: string }> = {
    success: { title: 'Печелиш!', subtitle: '+100 €' },
    info: { title: 'Наравно', subtitle: '50 €' },
    danger: { title: 'Изгоря', subtitle: '−50 €' },
    warning: { title: 'Нямаш чипове', subtitle: 'Започни нова игра' },
};

/** Components made for games: table background, action buttons, result banner. */
export const gamePartsStory: Story = {
    id: 'game-parts',
    name: 'Backdrop · ActionBar · Banner',
    group: 'Игри',
    create({ create, log, action }) {
        const view = new Container();
        const backdrop = create(Backdrop, { id: 'backdrop', texts: { title: 'Блекджек плаща 3 към 2', subtitle: 'Текст, отпечатан на масата' } });
        const banner = create(Banner, { id: 'banner' });
        const bar = create(ActionBar, {
            id: 'action-bar',
            actions: [
                { id: 'hit', label: 'Още', icon: 'plus' },
                { id: 'stand', label: 'Стоп', variant: 'secondary' },
                { id: 'double', label: 'Удвои', variant: 'secondary' },
                { id: 'next', label: 'Нова ръка', icon: 'refresh' },
            ],
            visible: ['hit', 'stand', 'double'],
        });
        view.addChild(backdrop, bar, banner);

        bar.output.on('action').subscribe((id) => log(`action: ${id}`));
        banner.output.on('hidden').subscribe(() => log('банерът се скри'));

        for (const tone of Object.keys(MESSAGES) as BannerTone[]) {
            action(`Банер ${tone}`, () => banner.commands.emit('show', { ...MESSAGES[tone], tone }));
        }
        action('Скрий банера', () => banner.commands.emit('hide'));
        action('Само „Нова ръка“', () => bar.commands.emit('showOnly', ['next']));
        action('Ход', () => bar.commands.emit('showOnly', ['hit', 'stand', 'double']));
        let doubleOn = true;
        action('Удвои вкл/изкл', () => bar.commands.emit('setEnabled', { id: 'double', enabled: (doubleOn = !doubleOn) }));

        return {
            view,
            layout(w, h) {
                backdrop.commands.emit('setSize', { width: w, height: h });
                const barWidth = Math.min(380, w - 20);
                bar.commands.emit('setMaxWidth', barWidth);
                bar.position.set(Math.round((w - barWidth) / 2), h - bar.layoutHeight - 12);
                banner.position.set(Math.round(w / 2), Math.round(h * 0.3));
            },
        };
    },
};
