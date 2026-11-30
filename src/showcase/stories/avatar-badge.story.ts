import { Container } from 'pixi.js';
import { Avatar } from '../../components/Avatar';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/button/Button';
import { TextButton } from '../../components/button/TextButton';
import { Tooltip } from '../../components/Tooltip';
import { theme } from '../../components/theme';
import { plusIcon } from '../../components/icons';
import { stack } from '../../components/layout';
import { caption, fit } from '../ui';
import type { Story } from '../types';

export const avatarBadgeStory: Story = {
    id: 'avatar-badge',
    name: 'Avatar · Badge · Tooltip',
    group: 'Показване',
    create({ log, action }) {
        const view = new Container();

        // Avatars
        const names = ['Мартин Бранков', 'Иван', 'Мария Петрова', 'Георги', 'Елена'];
        const avatars = names.map(
            (name, i) =>
                new Avatar({
                    name,
                    size: i === 0 ? 64 : 52,
                    ring: i === 0 ? theme.accent : null,
                    status: i % 2 === 0 ? 'online' : 'offline',
                }),
        );
        const avatarRow = new Container();
        avatarRow.addChild(...avatars);
        let x = 0;
        for (const a of avatars) {
            a.position.set(x + a.size / 2, 34);
            x += a.size + 14;
        }
        avatars.forEach((a) => Tooltip.attach(a, a.displayName));

        // Badges
        const inbox = new TextButton({ text: 'Чат', variant: 'secondary', minWidth: 90 });
        const inboxBadge = new Badge({ value: 3 });
        inboxBadge.position.set(inbox.buttonWidth - 4, 2);
        inbox.addChild(inboxBadge);

        const cards = new Button({ variant: 'secondary', content: plusIcon(20) });
        const cardsBadge = new Badge({ value: 120, color: theme.accent, textColor: theme.onAccent });
        cardsBadge.position.set(cards.buttonWidth - 2, 2);
        cards.addChild(cardsBadge);

        const badgeRow = new Container();
        badgeRow.addChild(inbox, cards);
        stack([inbox, cards], { direction: 'horizontal', gap: 28, align: 'center' });

        Tooltip.attach(inbox, 'Непрочетени съобщения. Задръж за подсказка на телефон.');
        Tooltip.attach(cards, 'Над 99 се показва „99+“');

        inbox.onPress = () => {
            inboxBadge.value = 0;
            log('прочетено');
        };
        cards.onPress = () => (cardsBadge.value = 0);

        const items: (Container | number)[] = [
            caption('Avatar – инициали, рамка, онлайн статус (задръж за име)'),
            avatarRow,
            18,
            caption('Badge върху бутони (тапни за нулиране)'),
            badgeRow,
        ];
        for (const i of items) if (typeof i !== 'number') view.addChild(i);
        const size = stack(items, { gap: 8 });

        action('+1 съобщение', () => {
            inboxBadge.value = Number(inboxBadge.value) + 1;
        });
        action('Смени реда', () => {
            const current = avatars.findIndex((a) => a.ring !== null);
            avatars[current].ring = null;
            avatars[(current + 1) % avatars.length].ring = theme.accent;
        });
        action('Онлайн/офлайн', () => {
            for (const a of avatars) a.status = a.status === 'online' ? 'offline' : 'online';
        });

        return { view, layout: (w, h) => fit(view, w, h, Math.max(size.width, x), size.height) };
    },
};
