import { Container, Text } from 'pixi.js';
import { Tabs } from '../../components/Tabs';
import { theme } from '../../components/theme';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

const CONTENT: Record<string, string> = {
    table: 'Тук е масата с картите.',
    hand: 'Тук са твоите карти.',
    chat: 'Тук е чатът с другите играчи.',
    stats: 'Тук е статистиката.',
};

export const tabsStory: Story = {
    id: 'tabs',
    name: 'Tabs',
    group: 'Контроли',
    create({ log, action }) {
        const view = new Container();
        const body = new Text({ text: CONTENT.table, style: { fontFamily: theme.font, fontSize: 17, fill: theme.text } });

        const tabs = new Tabs({
            width: 320,
            items: [
                { value: 'table', label: 'Маса' },
                { value: 'hand', label: 'Ръка' },
                { value: 'chat', label: 'Чат', badge: 2 },
            ],
            onChange: (v) => {
                body.text = CONTENT[v];
                if (v === 'chat') tabs.setBadge('chat', 0);
                log(`таб: ${v}`);
            },
        });

        const small = new Tabs({
            width: 240,
            height: 36,
            items: [
                { value: 'day', label: 'Ден' },
                { value: 'week', label: 'Седмица' },
                { value: 'all', label: 'Всичко', disabled: true },
            ],
            value: 'week',
            onChange: (v) => log(`период: ${v}`),
        });

        const height = column(view, [caption('С badge'), tabs, 12, body, 24, caption('По-малки, с изключен таб'), small]);

        action('Ново съобщение', () => tabs.setBadge('chat', 5));
        action('Отиди на „Ръка“', () => {
            tabs.value = 'hand';
            body.text = CONTENT.hand;
        });

        return { view, layout: (w, h) => fit(view, w, h, 320, height) };
    },
};
