import { Container } from 'pixi.js';
import { Label, Tabs } from '../../../elements';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

const CONTENT: Record<string, string> = {
    table: 'Тук е масата с картите.',
    hand: 'Тук са твоите карти.',
    chat: 'Тук е чатът с другите играчи.',
};

export const tabsStory: Story = {
    id: 'tabs',
    name: 'Tabs',
    group: 'Контроли',
    create({ create, action }) {
        const view = new Container();
        const body = create(Label, { texts: { text: CONTENT.table }, size: 17 });
        const tabs = create(Tabs, {
            id: 'main-tabs',
            width: 320,
            items: [
                { value: 'table', label: 'Маса' },
                { value: 'hand', label: 'Ръка' },
                { value: 'chat', label: 'Чат', badge: 2 },
            ],
        });
        tabs.output.on('change').subscribe((v) => {
            body.commands.emit('setText', CONTENT[v]);
            if (v === 'chat') tabs.commands.emit('setBadge', { value: 'chat', count: 0 });
        });
        const small = create(Tabs, {
            id: 'period-tabs',
            width: 240,
            height: 36,
            value: 'week',
            items: [
                { value: 'day', label: 'Ден' },
                { value: 'week', label: 'Седмица' },
                { value: 'all', label: 'Всичко', disabled: true },
            ],
        });

        const height = column(view, [caption('С badge'), tabs, 12, body, 24, caption('По-малки, с изключен таб'), small]);

        action('Ново съобщение', () => tabs.commands.emit('setBadge', { value: 'chat', count: 5 }));
        action('Отиди на „Ръка“', () => {
            tabs.commands.emit('setValue', 'hand');
            body.commands.emit('setText', CONTENT.hand);
        });

        return { view, layout: (w, h) => fit(view, w, h, 320, height) };
    },
};
