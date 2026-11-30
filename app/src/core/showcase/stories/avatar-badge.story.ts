import { Container } from 'pixi.js';
import { Avatar, Badge, Button, Tooltip, stack } from '../../../elements';
import { caption, fit } from '../ui';
import type { Story } from '../types';

export const avatarBadgeStory: Story = {
    id: 'avatar-badge',
    name: 'Avatar · Badge · Tooltip',
    group: 'Показване',
    create({ create, log, action }) {
        const view = new Container();
        const accent = 0xf5b642;

        const names = ['Мартин Бранков', 'Иван', 'Мария Петрова', 'Георги', 'Елена'];
        const avatars = names.map((name, i) =>
            create(Avatar, { id: `avatar-${i}`, texts: { name }, size: i === 0 ? 64 : 52, ring: i === 0 ? accent : null, status: i % 2 === 0 ? 'online' : 'offline' }),
        );
        const avatarRow = new Container();
        let x = 0;
        for (const a of avatars) {
            a.position.set(x + a.size / 2, 34);
            x += a.size + 14;
            avatarRow.addChild(a);
            create(Tooltip, { texts: { text: a.displayName }, target: a });
        }

        const chat = create(Button, { id: 'chat-button', texts: { label: 'Чат' }, variant: 'secondary', minWidth: 90 });
        const unread = create(Badge, { value: 3 });
        unread.position.set(chat.buttonWidth - 4, 2);
        chat.addChild(unread);
        const cards = create(Button, { id: 'cards-button', icon: 'plus', variant: 'secondary' });
        const many = create(Badge, { value: 120, color: accent, textColor: 0x1a1200 });
        many.position.set(cards.buttonWidth - 2, 2);
        cards.addChild(many);
        const badgeRow = new Container();
        badgeRow.addChild(chat, cards);
        stack([chat, cards], { direction: 'horizontal', gap: 28, align: 'center' });

        create(Tooltip, { texts: { text: 'Непрочетени съобщения. Задръж за подсказка на телефон.' }, target: chat });
        create(Tooltip, { texts: { text: 'Над 99 се показва „99+“' }, target: cards });
        chat.output.on('press').subscribe(() => {
            unread.commands.emit('setValue', 0);
            log('прочетено');
        });
        cards.output.on('press').subscribe(() => many.commands.emit('setValue', 0));

        const items: (Container | number)[] = [caption('Avatar – инициали, рамка, онлайн статус (задръж за име)'), avatarRow, 18, caption('Badge върху бутони (тапни за нулиране)'), badgeRow];
        items.forEach((i) => typeof i !== 'number' && view.addChild(i));
        const size = stack(items, { gap: 8 });

        action('+1 съобщение', () => unread.commands.emit('setValue', Number(unread.value) + 1));
        let turn = 0;
        action('Смени реда', () => {
            avatars[turn].commands.emit('setRing', null);
            turn = (turn + 1) % avatars.length;
            avatars[turn].commands.emit('setRing', accent);
        });
        let online = true;
        action('Онлайн/офлайн', () => {
            online = !online;
            avatars.forEach((a, i) => a.commands.emit('setStatus', (i % 2 === 0) === online ? 'online' : 'offline'));
        });

        return { view, layout: (w, h) => fit(view, w, h, Math.max(size.width, x), size.height) };
    },
};
